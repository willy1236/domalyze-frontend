// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { buildPollBody, createPoll, emptyPollForm, fetchPollOptions, mapServerFieldErrors, parseCreateProblem, taipeiLocalToEpoch, taipeiLocalToIso, type PollFormValues } from "./dashboard-poll-create"

const valid = (over: Partial<PollFormValues> = {}): PollFormValues => ({
  ...emptyPollForm(),
  channelId: "100",
  title: "午餐吃什麼",
  options: ["拉麵", "咖哩"],
  ...over,
})

describe("buildPollBody", () => {
  it("略過空白列並轉成數字，ID 維持字串", () => {
    const body = buildPollBody(
      valid({
        options: [" 拉麵 ", "", "咖哩"],
        showName: true,
        numberOfUserVotes: "2",
        onlyRoles: ["7"],
        roleWeights: [
          { roleId: "", weight: "5" },
          { roleId: "7", weight: "3" },
        ],
      }),
    )
    expect(body).toEqual({
      channel_id: "100",
      title: "午餐吃什麼",
      options: ["拉麵", "咖哩"],
      show_name: true,
      check_results_in_advance: true,
      results_only_initiator: false,
      number_of_user_votes: 2,
      only_roles: ["7"],
      role_weights: [{ role_id: "7", weight: 3 }],
    })
  })
})

describe("mapServerFieldErrors", () => {
  it("把後端的陣列索引換回表單列號，認不得的 path 放進 rest", () => {
    const values = valid({
      options: ["a", "", "b"],
      roleWeights: [
        { roleId: "", weight: "" },
        { roleId: "7", weight: "3" },
      ],
    })
    const { errors, rest } = mapServerFieldErrors(values, [
      { path: "options.1", reason: "重複" },
      { path: "role_weights.0.weight", reason: "權重不對" },
      { path: "channel_id", reason: "不能發言" },
      { path: "only_roles", reason: "身分組已刪除" },
    ])
    expect(errors).toEqual({ "options.2": "重複", "role_weights.1.weight": "權重不對", channel_id: "不能發言" })
    expect(rest).toEqual([{ path: "only_roles", reason: "身分組已刪除" }])
  })
})

describe("parseCreateProblem", () => {
  const err = (code: string | null, body: Record<string, unknown>) => new DashboardApiError(400, code, body, false)
  it("invalid_request 帶 fields", () => {
    const fields = [{ path: "title", reason: "太長" }]
    expect(parseCreateProblem(err("invalid_request", { error: "invalid_request", fields }))).toEqual({ kind: "invalid", fields })
  })
  it("invalid_request 沒有 fields 視為未知", () => {
    expect(parseCreateProblem(err("invalid_request", {}))).toBeNull()
  })
  it("bot_missing_permission 用 fields 的原因，沒有就用預設", () => {
    expect(parseCreateProblem(err("bot_missing_permission", { fields: [{ path: "channel_id", reason: "缺 Send Messages" }] }))).toEqual({
      kind: "message",
      text: "缺 Send Messages",
    })
    expect(parseCreateProblem(err("bot_missing_permission", {}))).toMatchObject({ kind: "message" })
  })
  it("poll_send_failed 優先用中文原因，其次依代碼", () => {
    expect(parseCreateProblem(err("poll_send_failed", { message_failure: "failed", message_failure_text: "Discord 拒絕" }))).toEqual({
      kind: "message",
      text: "Discord 拒絕",
    })
    expect(parseCreateProblem(err("poll_send_failed", { message_failure: "channel_missing" }))).toEqual({
      kind: "message",
      text: "頻道已不存在。",
    })
  })
  it("其他錯誤回 null", () => {
    expect(parseCreateProblem(err("whatever", {}))).toBeNull()
    expect(parseCreateProblem(new Error("x"))).toBeNull()
  })
})

describe("API", () => {
  afterEach(() => vi.unstubAllGlobals())
  const stub = (data: unknown) => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => data })
    vi.stubGlobal("fetch", fetchMock)
    return fetchMock
  }
  it("fetchPollOptions 取 /polls/options", async () => {
    const f = stub({ channels: [], roles: [] })
    await fetchPollOptions("123")
    expect(f.mock.calls[0][0]).toBe("/dashboard/guilds/123/polls/options")
  })
  it("createPoll 以 POST 送 JSON", async () => {
    const f = stub({ poll_id: 5, message_url: "u" })
    const body = buildPollBody(valid())
    await expect(createPoll("123", body)).resolves.toEqual({ poll_id: 5, message_url: "u" })
    const [url, init] = f.mock.calls[0]
    expect(url).toBe("/dashboard/guilds/123/polls")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body as string)).toEqual(body)
  })
})

describe("截止時間", () => {

  it("datetime-local 視為台灣時間，轉成帶 +08:00 的 ISO 字串", () => {
    expect(taipeiLocalToIso("2026-11-20T09:30")).toBe("2026-11-20T09:30:00+08:00")
    expect(taipeiLocalToEpoch("2026-11-20T09:30")).toBe(Date.UTC(2026, 10, 20, 1, 30))
    expect(new Date(taipeiLocalToIso("2026-11-20T00:00")!).toISOString()).toBe("2026-11-19T16:00:00.000Z")
  })

  it("格式不符或不存在的日期回 null", () => {
    expect(taipeiLocalToIso("")).toBeNull()
    expect(taipeiLocalToIso("2026-02-31T10:00")).toBeNull()
    expect(taipeiLocalToIso("2026-11-20T24:00")).toBeNull()
    expect(taipeiLocalToIso("2026-11-20")).toBeNull()
  })

  it("沒填不送、有填送 ISO", () => {
    expect(buildPollBody(valid())).not.toHaveProperty("deadline")
    expect(buildPollBody(valid({ deadline: "2026-11-20T09:30" })).deadline).toBe("2026-11-20T09:30:00+08:00")
  })

  it("後端 fields 的 deadline 對應到欄位", () => {
    const r = mapServerFieldErrors(valid(), [{ path: "deadline", reason: "截止時間必須晚於現在" }])
    expect(r.errors.deadline).toBe("截止時間必須晚於現在")
    expect(r.rest).toEqual([])
  })
})
