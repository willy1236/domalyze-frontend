import { describe, expect, it } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { chunkButtons, emptyEmbed, hasTimestamp, moveItem, originalTimestamp, parseFieldErrors, setTimestamp } from "./dashboard-message"

describe("時間戳", () => {
  it("勾選：沒有原值帶 now，有原值保留；取消移除", () => {
    const e = emptyEmbed()
    expect(setTimestamp(e, true, null).extra).toEqual({ timestamp: "now" })
    expect(setTimestamp(e, true, "2026-01-01T00:00:00+00:00").extra).toEqual({ timestamp: "2026-01-01T00:00:00+00:00" })
    const on = setTimestamp(e, true, null)
    expect(hasTimestamp(on)).toBe(true)
    expect(hasTimestamp(setTimestamp(on, false, null))).toBe(false)
  })

  it("originalTimestamp 不把 now 當原值", () => {
    expect(originalTimestamp({ ...emptyEmbed(), extra: { timestamp: "now" } })).toBeNull()
    expect(originalTimestamp({ ...emptyEmbed(), extra: { timestamp: "2026-01-01T00:00:00+00:00" } })).toBe(
      "2026-01-01T00:00:00+00:00",
    )
    expect(originalTimestamp(null)).toBeNull()
  })
})

describe("其他", () => {
  it("chunkButtons 每 5 顆換列", () => {
    expect(chunkButtons([])).toEqual([])
    expect(chunkButtons([1, 2, 3, 4, 5]).map((r) => r.length)).toEqual([5])
    expect(chunkButtons([1, 2, 3, 4, 5, 6]).map((r) => r.length)).toEqual([5, 1])
    expect(chunkButtons(Array.from({ length: 25 }, (_, i) => i)).length).toBe(5)
  })

  it("moveItem", () => {
    expect(moveItem([1, 2, 3], 1, -1)).toEqual([2, 1, 3])
    expect(moveItem([1, 2, 3], 1, 1)).toEqual([1, 3, 2])
    const a = [1, 2]
    expect(moveItem(a, 0, -1)).toBe(a)
    expect(moveItem(a, 1, 1)).toBe(a)
  })

  it("parseFieldErrors 讀 invalid_request 的 fields", () => {
    const fields = [{ path: "embed.fields.2.value", reason: "太長" }]
    expect(parseFieldErrors(new DashboardApiError(400, "invalid_request", { error: "invalid_request", fields }, false))).toEqual(fields)
    expect(parseFieldErrors(new DashboardApiError(400, "invalid_request", { error: "invalid_request" }, false))).toBeNull()
    expect(parseFieldErrors(new DashboardApiError(400, "conflict", { fields }, false))).toBeNull()
    expect(parseFieldErrors(new Error("x"))).toBeNull()
  })
})
