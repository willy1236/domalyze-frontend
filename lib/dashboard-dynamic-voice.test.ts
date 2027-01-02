import { describe, expect, it } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { normalizeTemplate, parseLobbyProblem } from "./dashboard-dynamic-voice"

describe("normalizeTemplate", () => {
  it("去頭尾空白，空字串回 null", () => {
    expect(normalizeTemplate("  a ")).toBe("a")
    expect(normalizeTemplate("   ")).toBeNull()
  })
})

describe("parseLobbyProblem", () => {
  const err = (code: string, body: Record<string, unknown>) => new DashboardApiError(409, code, { error: code, ...body }, false)

  it("conflict", () => {
    expect(parseLobbyProblem(err("conflict", { deleted: false, current: { channel_id: "1", template: "a" } }))).toEqual({
      kind: "conflict",
      deleted: false,
      current: { channel_id: "1", template: "a" },
    })
    expect(parseLobbyProblem(err("conflict", { deleted: true, current: null }))).toEqual({
      kind: "conflict",
      deleted: true,
      current: null,
    })
  })

  it("already_exists 與 invalid_request", () => {
    expect(parseLobbyProblem(err("already_exists", { current: { channel_id: "1", template: null } }))?.kind).toBe("already_exists")
    expect(parseLobbyProblem(err("invalid_request", { field: "template" }))).toEqual({ kind: "invalid_field", field: "template" })
  })

  it("其他錯誤回 null", () => {
    expect(parseLobbyProblem(new Error("x"))).toBeNull()
    expect(parseLobbyProblem(err("invalid_request", {}))).toBeNull()
  })
})
