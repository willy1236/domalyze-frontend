// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { type AiRuntimeConfig, fetchAiConfig, fetchAiUsage, fetchAiUsageMembers, saveAiConfig } from "./dashboard-ops-ai-usage"

describe("ops_ai_usage 端點", () => {
  afterEach(() => vi.unstubAllGlobals())

  const stubFetch = (body: unknown = {}) => {
    const fetchMock = vi.fn(async () => Response.json(body))
    vi.stubGlobal("fetch", fetchMock)
    return () => {
      const [input, init] = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit]
      const url = new URL(input, "https://example.test")
      return {
        path: url.pathname,
        search: url.search,
        method: init.method ?? "GET",
        json: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      }
    }
  }

  it("指定日期讀各伺服器用量 GET /usage?day=YYYY-MM-DD", async () => {
    const body = {
      day: "2026-12-01",
      key_usage: { day: "2026-12-09", calls: 37, limit: 490 },
      guilds: [{ id: "940000000000000001", name: "伺服器 A", calls: 4, tokens: 400, limited: 3, at_limit: true }],
    }
    const last = stubFetch(body)
    await expect(fetchAiUsage("2026-12-01")).resolves.toEqual(body)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/usage", search: "?day=2026-12-01", method: "GET" })
  })

  it("不指定日期時不帶 day，交給後端用今天", async () => {
    const last = stubFetch({ day: "2026-12-10", key_usage: { day: "2026-12-09", calls: 0, limit: 490 }, guilds: [] })
    await fetchAiUsage(null)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/usage", search: "" })
  })

  it("展開伺服器讀各成員用量 GET /usage/{guild_id}/members?day=", async () => {
    const last = stubFetch({ members: [] })
    await fetchAiUsageMembers("950000000000000111", "2026-12-01")
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/usage/950000000000000111/members", search: "?day=2026-12-01", method: "GET" })
    await fetchAiUsageMembers("1/2", null)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/usage/1%2F2/members", search: "" })
  })

  it("讀設定 GET /config，回應原樣交給呼叫端", async () => {
    const config: AiRuntimeConfig = {
      daily_token_limit: 200000,
      per_minute_limit: 6,
      proactive_cooldown_seconds: 600,
      daily_call_limit: 490,
    }
    const last = stubFetch(config)
    await expect(fetchAiConfig()).resolves.toEqual(config)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/config", method: "GET" })
  })

  it("存設定 PUT /config，四個欄位都送出", async () => {
    const config: AiRuntimeConfig = {
      daily_token_limit: 50000,
      per_minute_limit: 3,
      proactive_cooldown_seconds: 120,
      daily_call_limit: 300,
    }
    const last = stubFetch(config)
    await saveAiConfig(config)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/config", method: "PUT", json: config })
  })
})
