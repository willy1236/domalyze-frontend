import { describe, expect, it } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { channelAction, channelLeaveTarget, CHANNEL_MOD_REMOVED_URL, leaveIfUnlinked, CHANNEL_UNLINKED_URL, enableUrl, forwardAccessNotice, isChannelForbidden } from "./dashboard-channel"

describe("isChannelForbidden", () => {
  it("只認 channel_forbidden", () => {
    expect(isChannelForbidden(new DashboardApiError(403, "channel_forbidden", null, false))).toBe(true)
    expect(isChannelForbidden(new DashboardApiError(403, "no_permission", null, false))).toBe(false)
    expect(isChannelForbidden(new Error("x"))).toBe(false)
    expect(isChannelForbidden(null)).toBe(false)
  })
})

describe("channelAction", () => {
  it("未啟用與已停用是（重新）啟用，已啟用是停用", () => {
    expect(channelAction("inactive")).toEqual({ kind: "enable", label: "啟用星羽" })
    expect(channelAction("disabled")).toEqual({ kind: "enable", label: "重新啟用" })
    expect(channelAction("banned")).toEqual({ kind: "none" })
    expect(channelAction("enabled")).toEqual({ kind: "disable", label: "停用星羽" })
  })
})

describe("enableUrl", () => {
  it("帶頻道與前端 origin", () => {
    const url = new URL(enableUrl("123", "https://localhost:3001"), "https://api.example")
    expect(url.pathname).toBe("/to/dashboard-twitch-enable")
    expect(url.searchParams.get("channel")).toBe("123")
    expect(url.searchParams.get("origin")).toBe("https://localhost:3001")
  })
})

describe("channelLeaveTarget", () => {
  const forbidden = new DashboardApiError(403, "channel_forbidden", null, false)
  it("其他登入方式或其他錯誤留在原頁", () => {
    expect(channelLeaveTarget(forbidden, "twitch")).toBeNull()
    expect(channelLeaveTarget(forbidden, "discord")).toBeNull()
    expect(channelLeaveTarget(forbidden, undefined)).toBeNull()
    expect(channelLeaveTarget(new Error("x"), "domalyze")).toBeNull()
    expect(channelLeaveTarget(null, "domalyze")).toBeNull()
  })
})

describe("channelLeaveTarget 的 mod 頻道", () => {
  const forbidden = new DashboardApiError(403, "channel_forbidden", null, false)
  it("實況主的頻道照舊：只有析域登入離開", () => {
    expect(channelLeaveTarget(forbidden, "twitch", "owner")).toBeNull()
    expect(channelLeaveTarget(forbidden, "domalyze", "owner")).toBe(CHANNEL_UNLINKED_URL)
  })
  it("其他錯誤不離開", () => {
    expect(channelLeaveTarget(new DashboardApiError(403, "channel_owner_only", null, false), "twitch", "mod")).toBeNull()
  })
  it("leaveIfUnlinked 帶 role 時一併判斷", () => {
    const visited: string[] = []
    expect(leaveIfUnlinked(forbidden, "twitch", (url) => visited.push(url), "mod")).toBe(true)
    expect(visited).toEqual([CHANNEL_MOD_REMOVED_URL])
  })
})

describe("leaveIfUnlinked", () => {
  const forbidden = new DashboardApiError(403, "channel_forbidden", null, false)
  it("析域登入收到 channel_forbidden：導到頻道清單並回 true", () => {
    const visited: string[] = []
    expect(leaveIfUnlinked(forbidden, "domalyze", (url) => visited.push(url))).toBe(true)
    expect(visited).toEqual([CHANNEL_UNLINKED_URL])
  })
  it("其他情況不導頁、回 false，呼叫端照常處理錯誤", () => {
    const visited: string[] = []
    const replace = (url: string) => visited.push(url)
    expect(leaveIfUnlinked(forbidden, "twitch", replace)).toBe(false)
    expect(leaveIfUnlinked(new DashboardApiError(409, "conflict", null, false), "domalyze", replace)).toBe(false)
    expect(leaveIfUnlinked(new Error("x"), "domalyze", replace)).toBe(false)
    expect(visited).toEqual([])
  })
})

describe("forwardAccessNotice", () => {
  it("可用時與 mod 都不顯示說明", () => {
    expect(forwardAccessNotice("ok")).toBeNull()
    expect(forwardAccessNotice("mod")).toBeNull()
  })
  it("需要析域帳號或連結 Discord 時各有說明", () => {
    expect(forwardAccessNotice("need_domalyze")?.title).toBe("需要析域帳號")
    expect(forwardAccessNotice("need_discord")?.title).toBe("需要連結 Discord")
  })
})
