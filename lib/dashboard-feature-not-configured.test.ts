// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { FEATURE_NOT_CONFIGURED_TEXT, dashboardFetch } from "./dashboard-api"
import { CHANNEL_NOTICES, parseChannelListNotice, parseChannelNotices } from "./dashboard-channel"
import { failureText as driveFailureText } from "./dashboard-drive"
import { failureText as playlistFailureText } from "./dashboard-playlists"
import { LOGIN_NOTICES, isLoginNotice } from "./dashboard-login"
import { exportErrorText } from "./dashboard-poll-export"
import { fetchPreview } from "./dashboard-preview"
import { saveSettings } from "./dashboard-settings"

const respond = () =>
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "feature_not_configured" }), { status: 503 })),
  )
const caught = (method?: string): Promise<unknown> => dashboardFetch("/x", { method }).catch((e: unknown) => e)

afterEach(() => vi.unstubAllGlobals())

describe("feature_not_configured", () => {
  it("沒有原處錯誤區的設定操作由 client 提示一次", async () => {
    respond()
    const alert = vi.fn()
    vi.stubGlobal("window", { alert })
    await expect(
      saveSettings("1", { voice_time_counter: true }, { voice_time_counter: false }, { alertFeatureNotConfigured: true }),
    ).rejects.toMatchObject({ code: "feature_not_configured", handled: true })
    expect(alert).toHaveBeenCalledTimes(1)
    expect(alert).toHaveBeenCalledWith(FEATURE_NOT_CONFIGURED_TEXT)
  })

  it("預設不跳 alert，錯誤交給呼叫端顯示", async () => {
    respond()
    const alert = vi.fn()
    vi.stubGlobal("window", { alert })
    const error = await caught()
    expect(error).toMatchObject({ handled: false })
    expect(alert).not.toHaveBeenCalled()
    expect(exportErrorText(error)).toBe(FEATURE_NOT_CONFIGURED_TEXT)
  })

  it.each([
    ["Drive", driveFailureText],
    ["歌單", playlistFailureText],
  ] as const)("%s 寫入失敗交給原有錯誤區顯示", async (_feature, failureText) => {
    respond()
    const alert = vi.fn()
    vi.stubGlobal("window", { alert })
    const error = await caught("PUT")
    expect(error).toMatchObject({ handled: false })
    expect(failureText(error)).toBe(FEATURE_NOT_CONFIGURED_TEXT)
    expect(alert).not.toHaveBeenCalled()
  })

  it("背景通知預覽的 POST 保留錯誤給表單顯示", async () => {
    respond()
    const alert = vi.fn()
    vi.stubGlobal("window", { alert })
    await expect(fetchPreview("1", "twitch", {})).rejects.toMatchObject({
      status: 503,
      code: "feature_not_configured",
      handled: false,
    })
    expect(alert).not.toHaveBeenCalled()
  })

  it("整頁跳轉帶回的 notice 只在登入和頻道詳情顯示未設定", () => {
    expect(isLoginNotice("feature_not_configured")).toBe(true)
    expect(parseChannelNotices("feature_not_configured")).toEqual(["feature_not_configured"])
    expect(parseChannelListNotice("feature_not_configured")).toBeNull()
    expect(LOGIN_NOTICES.feature_not_configured).toContain("未設定")
    expect(CHANNEL_NOTICES.feature_not_configured).toContain("未設定")
  })
})
