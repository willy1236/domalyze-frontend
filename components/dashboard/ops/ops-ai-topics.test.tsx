// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fixture from "@/lib/dashboard-ops-ai-contract.fixture.json"
import { OpsAiTopics } from "./ops-ai-topics"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

/** 列表只有一筆話題，展開後回 detail */
async function openTopic(detail: object) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const { pathname } = new URL(input, "https://example.test")
      if (pathname.endsWith("/versions")) return Response.json([])
      if (pathname.endsWith("/stats")) return Response.json(fixture.AiTopicStats[0])
      if (pathname.endsWith("/topics/1")) return Response.json(detail)
      return Response.json({ entries: [fixture.AiTopic[0]], has_next: false })
    }),
  )
  await act(async () => root.render(<OpsAiTopics />))
  await act(async () => container.querySelector<HTMLButtonElement>("tbody button[aria-expanded]")!.click())
}

const GROUPS = fixture.AiVersionGroup
const BASE = GROUPS[0].base_version
const FULL = GROUPS[0].versions[0].version

/** 回傳所有請求過的 URL；兩個版本的統計用不同的分析器版本 */
async function renderPage() {
  const requests: URL[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input, "https://example.test")
      requests.push(url)
      if (url.pathname.endsWith("/versions")) return Response.json(GROUPS)
      if (url.pathname.endsWith("/stats"))
        return Response.json({ ...fixture.AiTopicStats[0], analyzer_versions: [url.searchParams.get("version") ?? ""] })
      return Response.json({ entries: fixture.AiTopic, has_next: false })
    }),
  )
  await act(async () => root.render(<OpsAiTopics />))
  const params = (suffix: string) =>
    requests.filter((url) => url.pathname.endsWith(suffix)).map((url) => Object.fromEntries(url.searchParams))
  return { stats: () => params("/stats"), lists: () => params("/topics") }
}

const select = (label: string) =>
  [...container.querySelectorAll("label")].find((l) => l.firstElementChild?.textContent === label)!.querySelector("select")!

async function change(element: HTMLInputElement | HTMLSelectElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(element, value)
    element.dispatchEvent(new Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true }))
  })
}

async function compareVersions() {
  await change(container.querySelector("input")!, "111")
  await change(select("設定版本"), BASE)
  await change(select("比較版本"), FULL)
  await act(async () => container.querySelector<HTMLButtonElement>("button[type=submit]")!.click())
}

describe("篩選與版本比較", () => {
  it("兩版統計都帶伺服器與 compare=true，列表只用設定版本", async () => {
    const page = await renderPage()
    await compareVersions()
    expect(page.stats().slice(-2)).toEqual([
      { guild_id: "111", version: BASE, compare: "true" },
      { guild_id: "111", version: FULL, compare: "true" },
    ])
    expect(page.lists().at(-1)).toEqual({ guild_id: "111", version: BASE, offset: "0" })
  })

  it("表頭分得出全域版本與完整版本，分析器版本不同時提示", async () => {
    await renderPage()
    await compareVersions()
    const headers = [...container.querySelectorAll("table[aria-label=統計] thead th")].map((th) => th.textContent)
    expect(headers).toEqual([`全域 ${BASE}`, FULL])
    expect(container.textContent).toContain("分析器版本不同")
  })

  it("比較版本選不到目前的設定版本", async () => {
    await renderPage()
    await change(select("設定版本"), BASE)
    expect([...select("比較版本").options].map((o) => o.value)).toEqual(["", FULL])
  })

  it("問題類別只篩列表，不重抓統計", async () => {
    const page = await renderPage()
    const statsBefore = page.stats().length
    await change(select("問題類別"), "tool")
    expect(page.lists().at(-1)).toEqual({ category: "tool", offset: "0" })
    expect(page.stats()).toHaveLength(statsBefore)
  })
})

describe("話題的原始對話", () => {
  it("顯示紀錄與過期則數，沒有刪除按鈕", async () => {
    await openTopic(fixture.AiTopicDetail[0])
    expect(container.textContent).toContain("較早的 1 則已超過 30 天")
    expect(container.textContent).toContain("星羽在嗎")
    expect(container.textContent).toContain("達到請求上限")
    expect([...container.querySelectorAll("button")].map((b) => b.textContent)).not.toContain("刪除")
  })

  it("全部過期時只剩分析結果與過期則數", async () => {
    await openTopic({ ...fixture.AiTopicDetail[0], entries: [], expired_count: 3 })
    expect(container.textContent).toContain("查詢伺服器狀態失敗")
    expect(container.textContent).toContain("較早的 3 則已超過 30 天")
    expect(container.textContent).not.toContain("觸發內容")
  })
})
