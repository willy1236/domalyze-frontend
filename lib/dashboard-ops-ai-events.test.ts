// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import {
  type AiSafetyEvent,
  type AiSafetyEventDetail,
  aiEventErrorText,
  fetchAiEvent,
  fetchAiEvents,
} from "./dashboard-ops-ai-events"

const event: AiSafetyEvent = {
  id: "5",
  at: "2026-12-10T12:00:00+08:00",
  kind: "reply",
  guild_id: "940000000000000001",
  guild_name: "測試伺服器",
  channel_id: "940000000000000002",
  channel_name: "general",
  user_id: "940000000000000003",
  user_name: "小明",
  trigger_message_id: "940000000000000004",
  message_url: "https://discord.com/channels/940000000000000001/940000000000000002/940000000000000004",
  reason: "SAFETY",
}

describe("ops_ai_events 端點", () => {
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

  it("讀可疑事件列表 GET /events?offset=，回應原樣交給呼叫端", async () => {
    const proactive: AiSafetyEvent = { ...event, id: "4", kind: "proactive", user_id: null, user_name: null, reason: null }
    const body = { entries: [event, proactive], has_next: true }
    const last = stubFetch(body)
    await expect(fetchAiEvents(0)).resolves.toEqual(body)
    expect(last()).toEqual({ path: "/dashboard/ops/ai/events", params: { offset: "0" }, method: "GET" })
  })

  it("分頁帶 offset", async () => {
    const last = stubFetch({ entries: [], has_next: false })
    await fetchAiEvents(50)
    expect(last().params).toEqual({ offset: "50" })
  })

  it("展開單筆 GET /events/{id}，含完整對話與擋下原因", async () => {
    const detail: AiSafetyEventDetail = {
      ...event,
      context: "小明：說點不該說的\n星羽：",
      detail: "Content filter triggered. Finish reason: 'SAFETY'",
    }
    const last = stubFetch(detail)
    await expect(fetchAiEvent("5")).resolves.toEqual(detail)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/events/5", params: {}, method: "GET" })
  })

  it("路徑裡的事件 ID 要編碼", async () => {
    const last = stubFetch(event)
    await fetchAiEvent("1/2")
    expect(last().path).toBe("/dashboard/ops/ai/events/1%2F2")
  })

  it("事件不存在或過期時丟出帶錯誤碼的 DashboardApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "event_not_found" }, { status: 404 })),
    )
    const error = await fetchAiEvent("5").catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DashboardApiError)
    expect(error).toMatchObject({ status: 404, code: "event_not_found", handled: false })
  })
})

describe("aiEventErrorText", () => {
  const err = (status: number, code: string | null, handled = false) =>
    new DashboardApiError(status, code, code === null ? null : { error: code }, handled)

  it("事件不存在或超過 30 天時說明找不到", () => {
    expect(aiEventErrorText(err(404, "event_not_found"))).toContain("找不到")
  })

  it("ID 格式錯時提示格式", () => {
    expect(aiEventErrorText(err(400, "invalid_id"))).toBe("ID 格式不正確")
  })

  it("wrapper 已提示過的回 null", () => {
    expect(aiEventErrorText(err(503, "bot_unavailable", true))).toBeNull()
  })

  it("其他錯誤與非 API 錯誤顯示通用訊息", () => {
    expect(aiEventErrorText(err(500, null))).toBe("操作失敗，請稍後再試。")
    expect(aiEventErrorText(new TypeError("Failed to fetch"))).toBe("操作失敗，請稍後再試。")
  })
})
