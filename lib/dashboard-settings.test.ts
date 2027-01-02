import { describe, expect, it } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { autoTimeoutValues, parseSettingsProblem, splitSeconds, toSeconds, voiceTimeValues, type SettingsResponse } from "./dashboard-settings"

const settings: SettingsResponse = {
  voice_time_counter: true,
  auto_timeout_enabled: true,
  auto_timeout_times: 3,
  auto_timeout_seconds: 600,
  permission_issues: [],
  leaderboard: [],
}

describe("表單欄位", () => {
  it("語音時數表單只取自己的欄位", () => {
    expect(voiceTimeValues(settings)).toEqual({ voice_time_counter: true })
  })
  it("自動禁言表單只取自己的欄位", () => {
    expect(autoTimeoutValues(settings)).toEqual({ auto_timeout_enabled: true, auto_timeout_times: 3, auto_timeout_seconds: 600 })
  })
})

describe("禁言時長單位", () => {
  it("取能整除的最大單位", () => {
    expect(splitSeconds(600)).toEqual({ amount: 10, unit: "m" })
    expect(splitSeconds(5400)).toEqual({ amount: 90, unit: "m" })
    expect(splitSeconds(7200)).toEqual({ amount: 2, unit: "h" })
    expect(splitSeconds(604800)).toEqual({ amount: 7, unit: "d" })
  })
  it("不是整分鐘時退回分鐘（無條件捨去）", () => {
    expect(splitSeconds(90)).toEqual({ amount: 1, unit: "m" })
  })
  it("換回秒", () => {
    expect(toSeconds(2, "h")).toBe(7200)
    expect(toSeconds(7, "d")).toBe(604800)
    expect(toSeconds(10, "m")).toBe(600)
  })
})

describe("parseSettingsProblem", () => {
  it("conflict 帶最新值", () => {
    const e = new DashboardApiError(409, "conflict", { deleted: false, current: { auto_timeout_times: 7 } }, false)
    expect(parseSettingsProblem(e)).toEqual({ kind: "conflict", current: { auto_timeout_times: 7 } })
  })
  it("其他錯誤與非 API 錯誤回 null", () => {
    expect(parseSettingsProblem(new DashboardApiError(500, null, null, false))).toBeNull()
    expect(parseSettingsProblem(new Error("x"))).toBeNull()
  })
})
