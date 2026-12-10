import { afterEach, describe, expect, it, vi } from "vitest"
import {
  OPS_AI_EVENTS_PATH,
  OPS_AI_LOGS_PATH,
  OPS_AI_MEMORIES_PATH,
  OPS_AI_PATH,
  OPS_AI_USAGE_PATH,
  blockAiUser,
  fetchAiBlocks,
  fetchAiChannels,
  fetchAiGuilds,
  setAiChannelEnabled,
  setAiGuildEnabled,
  unblockAiUser,
} from "./dashboard-ops-ai"

describe("AI 子分頁的路徑", () => {
  it("伺服器與封鎖是 AI 分頁的首頁，其餘四頁對應各卡的 app 路徑", () => {
    expect(OPS_AI_PATH).toBe("/dashboard/ops/ai")
    expect(OPS_AI_USAGE_PATH).toBe("/dashboard/ops/ai/usage")
    expect(OPS_AI_LOGS_PATH).toBe("/dashboard/ops/ai/logs")
    expect(OPS_AI_EVENTS_PATH).toBe("/dashboard/ops/ai/events")
    expect(OPS_AI_MEMORIES_PATH).toBe("/dashboard/ops/ai/memories")
  })
})

describe("ops_ai 端點", () => {
  afterEach(() => vi.unstubAllGlobals())

  const stubFetch = (body: unknown = {}) => {
    const fetchMock = vi.fn(async () =>
      body === null ? new Response(null, { status: 204 }) : Response.json(body),
    )
    vi.stubGlobal("fetch", fetchMock)
    return () => {
      const [input, init] = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit]
      const url = new URL(input, "https://example.test")
      return {
        path: url.pathname,
        method: init.method ?? "GET",
        json: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
      }
    }
  }

  it("讀伺服器清單 GET /guilds，回應原樣交給呼叫端", async () => {
    const body = { guilds: [{ id: "1", name: "g", icon_url: null, enabled: true, disabled_channels: [] }] }
    const last = stubFetch(body)
    await expect(fetchAiGuilds()).resolves.toEqual(body)
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/guilds", method: "GET" })
  })

  it("開關伺服器 PUT /guilds/{guild_id}，body 帶 enabled", async () => {
    const last = stubFetch()
    await setAiGuildEnabled("123", true)
    expect(last()).toEqual({ path: "/dashboard/ops/ai/guilds/123", method: "PUT", json: { enabled: true } })
    await setAiGuildEnabled("123", false)
    expect(last().json).toEqual({ enabled: false })
  })

  it("讀可選頻道 GET /guilds/{guild_id}/channels", async () => {
    const last = stubFetch({ channels: [] })
    await fetchAiChannels("123")
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/guilds/123/channels", method: "GET" })
  })

  it("開關頻道 PUT /guilds/{guild_id}/channels/{channel_id}，body 帶 enabled", async () => {
    const last = stubFetch()
    await setAiChannelEnabled("123", "456", false)
    expect(last()).toEqual({
      path: "/dashboard/ops/ai/guilds/123/channels/456",
      method: "PUT",
      json: { enabled: false },
    })
  })

  it("封鎖清單 GET /blocks", async () => {
    const last = stubFetch({ blocks: [] })
    await fetchAiBlocks()
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/blocks", method: "GET" })
  })

  it("封鎖 PUT /blocks/{user_id}，body 帶 note（沒有備註時為 null）", async () => {
    const last = stubFetch()
    await blockAiUser("789", "洗版")
    expect(last()).toEqual({ path: "/dashboard/ops/ai/blocks/789", method: "PUT", json: { note: "洗版" } })
    await blockAiUser("789", null)
    expect(last().json).toEqual({ note: null })
  })

  it("解除封鎖 DELETE /blocks/{user_id}", async () => {
    const last = stubFetch(null)
    await unblockAiUser("789")
    expect(last()).toMatchObject({ path: "/dashboard/ops/ai/blocks/789", method: "DELETE" })
  })

  it("路徑裡的 ID 要編碼", async () => {
    const last = stubFetch()
    await setAiChannelEnabled("1/2", "3?4", true)
    expect(last().path).toBe("/dashboard/ops/ai/guilds/1%2F2/channels/3%3F4")
    await unblockAiUser("5/6")
    expect(last().path).toBe("/dashboard/ops/ai/blocks/5%2F6")
  })
})
