// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { DashboardApiError, dashboardFetch } from "./dashboard-api"
import { exportErrorText } from "./dashboard-poll-export"

describe("exportErrorText", () => {
  it("results_hidden", () => {
    expect(exportErrorText(new DashboardApiError(403, "results_hidden", null, false))).toContain("無法匯出")
  })
  it("404 poll_not_found 顯示找不到", () => {
    expect(exportErrorText(new DashboardApiError(404, "poll_not_found", null, false))).toBe("找不到這個投票。")
  })
  it("其他錯誤用通用文字", () => {
    expect(exportErrorText(new TypeError("x"))).toBe("匯出失敗，請稍後再試。")
    expect(exportErrorText(new DashboardApiError(500, null, null, false))).toBe("匯出失敗，請稍後再試。")
  })
})

describe("dashboardFetch as blob", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("成功時回傳 Blob", async () => {
    const blob = new Blob(["a,b"], { type: "text/csv" })
    const res = { ok: true, status: 200, blob: async () => blob, json: async () => ({}) }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res))
    const result = await dashboardFetch("/x", {}, { as: "blob" })
    expect(result).toBe(blob)
  })

  it("錯誤仍走 JSON 錯誤處理（403 results_hidden）", async () => {
    const res = { ok: false, status: 403, json: async () => ({ error: "results_hidden" }) }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res))
    await expect(dashboardFetch("/x", {}, { as: "blob" })).rejects.toMatchObject({
      constructor: DashboardApiError,
      status: 403,
      code: "results_hidden",
      handled: false,
    })
  })
})
