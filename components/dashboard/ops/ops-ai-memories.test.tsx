// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { OpsAiMemories } from "./ops-ai-memories"

const USER = "950000000000000301"
const GUILD = "950000000000000001"

const style = (kind: string, text: string) => ({
  ref: `s:${GUILD}:${kind}`,
  guild_id: GUILD,
  guild_name: "測試伺服器",
  kind,
  text,
  source: "member",
})

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
/** 寫入請求先停著，呼叫裡面的函式才回應 */
let pending: (() => void)[]
let writes: string[]

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  // jsdom 沒有實作 dialog 的開關
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  pending = []
  writes = []
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET"
    if (method !== "GET") {
      const body = init.body ? JSON.parse(String(init.body)) : {}
      const kind = body.kind ?? decodeURIComponent(input).split(":").at(-1)
      writes.push(method === "DELETE" ? method : `${method} ${kind} ${body.text}`)
      await new Promise<void>((resolve) => pending.push(resolve))
      if (method === "DELETE") return new Response(null, { status: 204 })
      return Response.json(style(kind, body.text))
    }
    if (input.includes("/guilds")) return Response.json({ guilds: [{ id: GUILD, name: "測試伺服器" }] })
    return Response.json({ disabled: false, memories: [], styles: [style("address", "阿明"), style("joke", "梗一")] })
  })
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(<OpsAiMemories />))
  await type(userIdInput(), USER)
  await submit(userIdInput())
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

const userIdInput = () => container.querySelector<HTMLInputElement>('input[inputmode="numeric"]')!
const buttons = (text: string) => [...container.querySelectorAll("button")].filter((b) => b.textContent === text)
const field = (label: string) =>
  [...container.querySelectorAll("label")]
    .find((l) => l.textContent?.startsWith(label))!
    .querySelector<HTMLInputElement | HTMLSelectElement>("input, select")!

async function type(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }))
  })
}

async function submit(element: Element) {
  await act(async () => {
    element.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  })
}

const click = (button: HTMLButtonElement) => act(async () => button.click())
const respond = () => act(async () => pending.shift()!())
const disabled = (elements: Element[]) => elements.map((e) => e.matches(":disabled"))

it("整批儲存或刪除還沒完成時，其他寫入與換查詢都停用；離開頁面後不再送出剩餘欄位", async () => {
  await type(field("伺服器"), GUILD)
  await type(field("稱呼"), "阿明哥")
  await type(field("語氣"), "嗆")
  await submit(field("稱呼"))

  const others = () => [userIdInput(), ...buttons("查詢"), ...buttons("刪除全部"), ...buttons("修改"), ...buttons("刪除")]
  expect(disabled(others())).not.toContain(false)
  await respond()
  expect(disabled(others())).not.toContain(false)
  await respond()
  expect(disabled(others())).not.toContain(true)
  expect(writes).toEqual(["POST address 阿明哥", "POST tone 嗆"])

  await type(field("梗"), "梗二")
  await click(buttons("刪除全部")[0])
  await click(buttons("確認刪除")[0])
  expect(disabled([field("伺服器"), field("梗"), field("梗").closest("form")!.querySelector('[type="submit"]')!])).toEqual([
    true,
    true,
    true,
  ])
  await respond()
  expect(field("梗").matches(":disabled")).toBe(false)

  writes = []
  await type(field("稱呼"), "大王")
  await type(field("語氣"), "溫柔")
  await submit(field("稱呼"))
  await act(async () => root.unmount())
  await respond()
  expect(writes).toEqual(["POST address 大王"])
})

it("輸入框的 ID 和已查詢的不同時，舊結果的操作全部停用，查詢後開放", async () => {
  const actions = () => [field("伺服器"), ...buttons("刪除全部"), ...buttons("修改"), ...buttons("刪除")]

  await type(userIdInput(), "950000000000000302")
  expect(disabled(actions())).not.toContain(false)
  expect(buttons("查詢")[0].disabled).toBe(false)

  await submit(userIdInput())
  expect(disabled(actions())).not.toContain(true)
})

it("改回原值的欄位在清單變動後跟著清單，不會送出舊值", async () => {
  await type(field("伺服器"), GUILD)
  await type(field("稱呼"), "暫時")
  await type(field("稱呼"), "阿明")

  await click(buttons("修改")[0])
  const rowInput = container.querySelector<HTMLInputElement>("li li input")!
  await type(rowInput, "阿明哥")
  await submit(rowInput)
  await respond()
  expect(field("稱呼").value).toBe("阿明哥")

  await type(field("梗"), "梗二")
  await submit(field("梗"))
  await respond()
  expect(writes).toEqual(["PUT address 阿明哥", "POST joke 梗二"])
})
