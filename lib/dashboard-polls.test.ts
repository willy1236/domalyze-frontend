import { describe, expect, it } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { isNotFound } from "./dashboard-polls"

describe("isNotFound", () => {
  it("只有 404 的 DashboardApiError 算找不到", () => {
    expect(isNotFound(new DashboardApiError(404, "poll_not_found", null, false))).toBe(true)
    expect(isNotFound(new DashboardApiError(500, null, null, false))).toBe(false)
    expect(isNotFound(new Error("x"))).toBe(false)
    expect(isNotFound(null)).toBe(false)
  })
})
