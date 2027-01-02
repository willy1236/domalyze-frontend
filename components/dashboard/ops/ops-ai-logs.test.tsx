// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { AiLogEntry } from "@/lib/dashboard-ops-ai-logs"
import { OpsAiLogs } from "./ops-ai-logs"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const entry: AiLogEntry = {
  id: "12",
  at: "2026-12-10T12:00:00+08:00",
  guild_id: "940000000000000001",
  guild_name: "測試伺服器",
  channel_id: "940000000000000002",
  channel_name: "general",
  user_id: "940000000000000003",
  user_name: "小明",
  kind: "reply",
  trigger_content: "星羽在嗎",
  reply_content: "在。",
  reply_message_id: "940000000000000004",
  outcome: "replied",
  reply_deleted_at: null,
  failure_kind: null,
  sent_requests: null,
  input_tokens: null,
  output_tokens: null,
  duration_ms: null,
  config_version: null,
  base_version: null,
  tool_calls: null,
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  // jsdom 沒有實作 modal dialog
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event("close"))
  }
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent === label)

const click = (label: string) => act(async () => button(label)!.click())

/** 刪除回覆一律回 failure；失敗之後的列表是 after */
async function failDelete(failure: { status: number; error: string }, after: AiLogEntry[]) {
  let deleted = false
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method === "DELETE") {
        deleted = true
        return Response.json({ error: failure.error }, { status: failure.status })
      }
      return Response.json({ entries: deleted ? after : [entry], has_next: false })
    }),
  )
  await act(async () => root.render(<OpsAiLogs />))
  await click("刪除")
  await click("確認刪除")
  expect(container.querySelector("dialog [role=alert]")).not.toBeNull()
  await click("取消")
}

describe("tool 呼叫", () => {
  it("點「tool N」才列出名稱、參數、結果與失敗標示", async () => {
    const calls = [{ name: "query_mcserver_status", args: '{"server": "生存服"}', result: "找不到伺服器", ok: false }]
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ entries: [{ ...entry, tool_calls: calls }], has_next: false })),
    )
    await act(async () => root.render(<OpsAiLogs />))
    expect(container.textContent).not.toContain("query_mcserver_status")
    await act(async () => container.querySelector<HTMLButtonElement>("button[aria-expanded]")!.click())
    for (const part of ["query_mcserver_status", '{"server": "生存服"}', "找不到伺服器", "失敗"])
      expect(container.textContent).toContain(part)
  })
})

describe("刪除 bot 回覆失敗後關閉對話框", () => {
  it("紀錄已不存在（404）時，該列從列表消失", async () => {
    await failDelete({ status: 404, error: "log_not_found" }, [])
    expect(container.textContent).toContain("沒有對話紀錄")
  })

  it("沒有可刪的回覆（409）時，該列不再有刪除按鈕", async () => {
    await failDelete({ status: 409, error: "no_reply" }, [{ ...entry, reply_content: null, reply_message_id: null }])
    expect(container.textContent).toContain("星羽在嗎")
    expect(button("刪除")).toBeUndefined()
  })
})
