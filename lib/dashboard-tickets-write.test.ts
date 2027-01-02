import { describe, expect, it } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { parseLobbySaveProblem, parseMaxOpen, splitLobbyFieldErrors } from "./dashboard-tickets"

describe("parseMaxOpen", () => {
  it("空白是不限", () => {
    expect(parseMaxOpen("")).toBeNull()
    expect(parseMaxOpen("  ")).toBeNull()
  })

  it("1 到 10000 的整數", () => {
    expect(parseMaxOpen("3")).toBe(3)
    expect(parseMaxOpen("10000")).toBe(10000)
  })

  it.each(["0", "-1", "1.5", "abc", "10001"])("不合法：%s", (raw) => {
    expect(parseMaxOpen(raw)).toBeUndefined()
  })
})

describe("splitLobbyFieldErrors", () => {
  it("訊息欄位與一般欄位分開，管理身分組的錯誤歸在同一欄", () => {
    const e = splitLobbyFieldErrors([
      { path: "embed.description", reason: "太長" },
      { path: "content", reason: "空白" },
      { path: "manager_role_ids.1", reason: "找不到" },
      { path: "manager_role_ids.3", reason: "重複" },
      { path: "name_prefix", reason: "不合格" },
    ])
    expect(e.message.map((m) => m.path)).toEqual(["embed.description", "content"])
    expect(e.fields).toEqual({ manager_role_ids: "找不到；重複", name_prefix: "不合格" })
  })
})

describe("parseLobbySaveProblem", () => {
  const err = (status: number, code: string, body: Record<string, unknown> = {}) =>
    new DashboardApiError(status, code, { error: code, ...body }, false)

  it("衝突：帶最新內容，已刪除則 latest 為 null", () => {
    const latest = { name_prefix: "x" }
    expect(parseLobbySaveProblem(err(409, "conflict", { deleted: false, current: latest }))).toEqual({
      kind: "conflict",
      latest,
    })
    expect(parseLobbySaveProblem(err(409, "conflict", { deleted: true, current: null }))).toEqual({
      kind: "conflict",
      latest: null,
    })
  })

  it("欄位錯誤、Discord 拒絕、存檔失敗、伺服器暫時不可用", () => {
    expect(parseLobbySaveProblem(err(400, "invalid_request", { fields: [{ path: "a", reason: "b" }] }))).toEqual({
      kind: "invalid",
      fields: [{ path: "a", reason: "b" }],
    })
    expect(parseLobbySaveProblem(err(502, "discord_error", { message: "Missing Access" }))).toEqual({
      kind: "discord_error",
      text: "Missing Access",
    })
    expect(parseLobbySaveProblem(err(500, "save_failed"))).toEqual({ kind: "save_failed" })
    expect(parseLobbySaveProblem(err(503, "guild_unavailable"))).toEqual({ kind: "guild_unavailable" })
    expect(parseLobbySaveProblem(err(404, "lobby_not_found"))).toEqual({ kind: "not_found" })
  })

  it("不認得的錯誤與非 API 錯誤回 null", () => {
    expect(parseLobbySaveProblem(err(500, "other"))).toBeNull()
    expect(parseLobbySaveProblem(new Error("x"))).toBeNull()
    expect(parseLobbySaveProblem(err(400, "invalid_request"))).toBeNull()
  })
})
