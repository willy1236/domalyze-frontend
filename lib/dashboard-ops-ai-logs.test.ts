import { afterEach, describe, expect, it, vi } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { type AiLogEntry, aiLogErrorText, deleteAiLogReply, FAILURE_LABELS, fetchAiLogs, usageText } from "./dashboard-ops-ai-logs"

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

describe("ops_ai_logs 端點", () => {
  afterEach(() => vi.unstubAllGlobals())

  const stubFetch = (body: unknown = {}) => {
    const fetchMock = vi.fn(async () => Response.json(body))
    vi.stubGlobal("fetch", fetchMock)
    return () => {
      const [input, init] = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit]
      const url = new URL(input, "https://example.test")
      return {
        path: url.pathname,
        params: Object.fromEntries(url.searchParams),
        method: init.method ?? "GET",
      }
    }
  }

  it("讀對話紀錄 GET /logs，回應原樣交給呼叫端", async () => {
    const body = { entries: [entry], has_next: true }
    const last = stubFetch(body)
    await expect(fetchAiLogs({ guildId: "", userId: "", offset: 0 })).resolves.toEqual(body)
    expect(last()).toEqual({ path: "/dashboard/ops/ai/logs", params: { offset: "0" }, method: "GET" })
  })

  it("篩選伺服器與使用者時帶 guild_id、user_id，分頁帶 offset", async () => {
    const last = stubFetch({ entries: [], has_next: false })
    await fetchAiLogs({ guildId: "111", userId: "222", offset: 50 })
    expect(last().params).toEqual({ guild_id: "111", user_id: "222", offset: "50" })
  })

  it("只篩其中一項時，另一項不帶", async () => {
    const last = stubFetch({ entries: [], has_next: false })
    await fetchAiLogs({ guildId: "111", userId: "", offset: 0 })
    expect(last().params).toEqual({ guild_id: "111", offset: "0" })
    await fetchAiLogs({ guildId: "", userId: "222", offset: 0 })
    expect(last().params).toEqual({ user_id: "222", offset: "0" })
  })

  it("篩選值前後的空白去掉，只有空白時視為沒填", async () => {
    const last = stubFetch({ entries: [], has_next: false })
    await fetchAiLogs({ guildId: "  111 ", userId: "   ", offset: 0 })
    expect(last().params).toEqual({ guild_id: "111", offset: "0" })
  })

  it("篩選值經 URL 編碼，不會混入其他參數", async () => {
    const last = stubFetch({ entries: [], has_next: false })
    await fetchAiLogs({ guildId: "1&user_id=9", userId: "", offset: 0 })
    expect(last().params).toEqual({ guild_id: "1&user_id=9", offset: "0" })
  })

  it("刪除 bot 回覆 DELETE /logs/{id}/reply，成功時回該筆紀錄", async () => {
    const deleted = { ...entry, reply_deleted_at: "2026-12-10T13:00:00+08:00" }
    const last = stubFetch(deleted)
    await expect(deleteAiLogReply("12")).resolves.toEqual(deleted)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/logs/12/reply", method: "DELETE" })
  })

  it("路徑裡的紀錄 ID 要編碼", async () => {
    const last = stubFetch(entry)
    await deleteAiLogReply("1/2")
    expect(last().path).toBe("/dashboard/ops/ai/logs/1%2F2/reply")
  })

  it("刪除失敗時丟出帶錯誤碼的 DashboardApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "bot_forbidden" }, { status: 403 })),
    )
    const error = await deleteAiLogReply("12").catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DashboardApiError)
    expect(error).toMatchObject({ status: 403, code: "bot_forbidden", handled: false })
  })
})

describe("aiLogErrorText", () => {
  const err = (status: number, code: string | null, handled = false) =>
    new DashboardApiError(status, code, code === null ? null : { error: code }, handled)

  it("bot 沒有權限刪除時說明是權限問題", () => {
    expect(aiLogErrorText(err(403, "bot_forbidden"))).toContain("權限")
  })

  it("Discord 錯誤時說明刪除失敗", () => {
    expect(aiLogErrorText(err(502, "delete_failed"))).toContain("Discord")
  })

  it("紀錄不存在或已過期時說明找不到", () => {
    expect(aiLogErrorText(err(404, "log_not_found"))).toContain("找不到")
  })

  it("這筆沒有 bot 回覆時說明沒有可刪的回覆", () => {
    expect(aiLogErrorText(err(409, "no_reply"))).toContain("沒有")
  })

  it("篩選的 ID 格式錯時提示格式", () => {
    expect(aiLogErrorText(err(400, "invalid_id"))).toBe("ID 格式不正確")
  })

  it("各錯誤碼的說明互不相同，也不是通用訊息", () => {
    const texts = ["bot_forbidden", "delete_failed", "log_not_found", "no_reply", "invalid_id"].map((code) =>
      aiLogErrorText(err(400, code)),
    )
    expect(new Set(texts).size).toBe(texts.length)
    expect(texts).not.toContain("操作失敗，請稍後再試。")
  })

  it("wrapper 已提示過的（bot_unavailable）回 null", () => {
    expect(aiLogErrorText(err(503, "bot_unavailable", true))).toBeNull()
  })

  it("其他錯誤與非 API 錯誤顯示通用訊息", () => {
    expect(aiLogErrorText(err(500, null))).toBe("操作失敗，請稍後再試。")
    expect(aiLogErrorText(err(400, "unknown_code"))).toBe("操作失敗，請稍後再試。")
    expect(aiLogErrorText(new TypeError("Failed to fetch"))).toBe("操作失敗，請稍後再試。")
  })
})

describe("usageText", () => {
  it("請求次數、token、秒數、版本串成一行", () => {
    const text = usageText({
      ...entry,
      sent_requests: 2,
      input_tokens: 1200,
      output_tokens: 34,
      duration_ms: 4567,
      config_version: "aaaaaaaaaaaa",
    })
    expect(text).toBe("請求 2 次 · token 入 1,200／出 34 · 4.6 秒 · 版本 aaaaaaaaaaaa")
  })

  it("舊紀錄全為 null 時顯示 —", () => {
    expect(usageText(entry)).toBe("—")
  })

  it("超過上限的紀錄只有請求次數 0", () => {
    expect(usageText({ ...entry, outcome: "limited", sent_requests: 0 })).toBe("請求 0 次")
  })

  it("各失敗原因的中文標籤互不相同", () => {
    const labels = Object.values(FAILURE_LABELS)
    expect(new Set(labels).size).toBe(labels.length)
  })
})
