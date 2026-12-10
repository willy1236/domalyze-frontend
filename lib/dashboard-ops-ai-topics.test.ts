import { afterEach, describe, expect, it, vi } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import {
  type AiTopicStats,
  aiTopicErrorText,
  analyzersDiffer,
  fetchAiTopic,
  fetchAiTopics,
  fetchAiTopicStats,
  fetchAiVersion,
  fetchAiVersions,
  ratioText,
  topicCountText,
  versionLabel,
} from "./dashboard-ops-ai-topics"

describe("ops_ai_topics 端點", () => {
  afterEach(() => vi.unstubAllGlobals())

  const stubFetch = () => {
    const fetchMock = vi.fn(async () => Response.json({}))
    vi.stubGlobal("fetch", fetchMock)
    return () => {
      const [input] = fetchMock.mock.calls.at(-1) as unknown as [string]
      const url = new URL(input, "https://example.test")
      return { path: url.pathname, params: Object.fromEntries(url.searchParams) }
    }
  }

  it("沒有篩選時只帶 offset", async () => {
    const last = stubFetch()
    await fetchAiTopics({ guildId: "  ", category: "", version: "" }, 0)
    expect(last()).toEqual({ path: "/dashboard/ops/ai/topics", params: { offset: "0" } })
  })

  it("列表帶伺服器、類別、版本篩選", async () => {
    const last = stubFetch()
    await fetchAiTopics({ guildId: " 111 ", category: "tool", version: "abc" }, 50)
    expect(last().params).toEqual({ guild_id: "111", category: "tool", version: "abc", offset: "50" })
  })

  it("統計只在比較兩版時帶 compare=true", async () => {
    const last = stubFetch()
    await fetchAiTopicStats({ guildId: "", version: "", compare: false })
    expect(last()).toEqual({ path: "/dashboard/ops/ai/topics/stats", params: {} })
    await fetchAiTopicStats({ guildId: "111", version: "abc", compare: true })
    expect(last().params).toEqual({ guild_id: "111", version: "abc", compare: "true" })
  })

  it("單一話題、版本清單、版本內容的路徑；ID 要編碼", async () => {
    const last = stubFetch()
    await fetchAiTopic("1/2")
    expect(last().path).toBe("/dashboard/ops/ai/topics/1%2F2")
    await fetchAiVersions()
    expect(last().path).toBe("/dashboard/ops/ai/versions")
    await fetchAiVersion("a/b")
    expect(last().path).toBe("/dashboard/ops/ai/versions/a%2Fb")
  })
})

describe("ratioText", () => {
  it("比例附分子與分母", () => {
    expect(ratioText(1, 3)).toBe("33%（1／3）")
    expect(ratioText(0, 3)).toBe("0%（0／3）")
  })

  it("沒有話題時顯示 —", () => {
    expect(ratioText(0, 0)).toBe("—")
  })
})

describe("versionLabel", () => {
  const groups = [{ base_version: "aaa", first_seen_at: "", topic_count: 0, versions: [] }]

  it("全域版本加前綴，完整版本原樣", () => {
    expect(versionLabel("aaa", groups)).toBe("全域 aaa")
    expect(versionLabel("bbb", groups)).toBe("bbb")
  })
})

describe("topicCountText", () => {
  it("送分析則數相同或未知時只列紀錄則數", () => {
    expect(topicCountText({ row_count: 3, exchange_count: 3 })).toBe("3")
    expect(topicCountText({ row_count: 3, exchange_count: null })).toBe("3")
  })

  it("不同時一併標出", () => {
    expect(topicCountText({ row_count: 3, exchange_count: 0 })).toBe("3（分析 0）")
  })
})

describe("analyzersDiffer", () => {
  const stats = (analyzer_versions: string[], total = 1) => ({ total, analyzer_versions }) as AiTopicStats

  it("組合相同時不提示，順序無關", () => {
    expect(analyzersDiffer(stats(["a", "b"]), stats(["b", "a"]))).toBe(false)
  })

  it("組合不同時提示", () => {
    expect(analyzersDiffer(stats(["a"]), stats(["a", "b"]))).toBe(true)
  })

  it("某一邊沒有分析完成的話題時不提示", () => {
    expect(analyzersDiffer(stats(["a"]), stats([], 0))).toBe(false)
  })
})

describe("aiTopicErrorText", () => {
  const err = (code: string, handled = false) => new DashboardApiError(404, code, { error: code }, handled)

  it("話題與版本不存在各有說明", () => {
    expect(aiTopicErrorText(err("topic_not_found"))).toContain("180 天")
    expect(aiTopicErrorText(err("version_not_found"))).toContain("版本")
  })

  it("wrapper 已提示過的回 null，其他顯示通用訊息", () => {
    expect(aiTopicErrorText(err("bot_unavailable", true))).toBeNull()
    expect(aiTopicErrorText(new TypeError("x"))).toBe("操作失敗，請稍後再試。")
  })
})
