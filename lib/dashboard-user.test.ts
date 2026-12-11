import { describe, expect, it } from "vitest"
import { discordRequiredTarget } from "./dashboard-api"
import { type DashboardUser, dashboardNav } from "./dashboard-user"

const discordUser: DashboardUser = {
  id: "111",
  name: "Some One",
  avatar_url: "https://cdn.discordapp.com/embed/avatars/0.png",
  discord: { id: "111" },
  twitch: null,
  account: null,
  login_method: "discord",
  has_channels: false,
  is_bot_owner: false,
}

const twitchUser: DashboardUser = {
  id: "twitch:777",
  name: "Streamer",
  avatar_url: "https://static-cdn.jtvnw.net/777.png",
  discord: null,
  twitch: { id: "777", login: "streamer" },
  account: null,
  login_method: "twitch",
  has_channels: true,
  is_bot_owner: false,
}

const domalyzeUser: DashboardUser = { ...discordUser, account: { username: "someone" }, login_method: "domalyze" }

const enabledLabels = (user: DashboardUser) => dashboardNav(user).filter((i) => i.lockedHint === null).map((i) => i.label)
const disabledLabels = (user: DashboardUser) => dashboardNav(user).filter((i) => i.lockedHint !== null).map((i) => i.label)

describe("dashboardNav", () => {
  it("Discord 登入沒有頻道時，「頻道」灰掉顯示", () => {
    expect(enabledLabels(discordUser)).toEqual(["我的", "Discord 伺服器"])
    expect(disabledLabels(discordUser)).toEqual(["Twitch 頻道"])
    expect(dashboardNav(discordUser).find((i) => i.label === "Twitch 頻道")?.lockedHint).toBe("綁定析域帳號或使用 Twitch 登入即可使用")
  })
  it("Twitch 登入沒有 Discord 身分時，「伺服器」灰掉顯示", () => {
    expect(enabledLabels(twitchUser)).toEqual(["我的", "Twitch 頻道"])
    expect(disabledLabels(twitchUser)).toEqual(["Discord 伺服器"])
    expect(dashboardNav(twitchUser).find((i) => i.label === "Discord 伺服器")?.lockedHint).toBe("綁定析域帳號或使用 Discord 登入即可使用")
  })
  it("Twitch 登入但沒有可管理的頻道時，「頻道」不顯示", () => {
    expect(dashboardNav({ ...twitchUser, has_channels: false }).map((i) => i.label)).toEqual(["我的", "Discord 伺服器"])
  })
  it("析域帳號登入時，沒權限的項目不顯示", () => {
    expect(dashboardNav(domalyzeUser).map((i) => i.label)).toEqual(["我的", "Discord 伺服器"])
    expect(dashboardNav({ ...domalyzeUser, discord: null, has_channels: true }).map((i) => i.label)).toEqual(["我的", "Twitch 頻道"])
  })
  it("Discord 與 Twitch 並存且有頻道時都能點", () => {
    expect(enabledLabels({ ...discordUser, twitch: twitchUser.twitch, has_channels: true })).toEqual(["我的", "Discord 伺服器", "Twitch 頻道"])
  })
  it("只有 bot owner 看得到「營運」", () => {
    expect(dashboardNav(discordUser).map((i) => i.label)).not.toContain("營運")
    const owner = dashboardNav({ ...discordUser, is_bot_owner: true, has_channels: true })
    expect(owner.map((i) => i.label)).toEqual(["我的", "Discord 伺服器", "Twitch 頻道", "營運"])
    expect(owner[3].active("/dashboard/ops/channels/777")).toBe(true)
    expect(owner[3].active("/dashboard/twitch")).toBe(false)
  })
  it("active 依路徑判斷", () => {
    const [mine, guilds] = dashboardNav(discordUser)
    expect(mine.active("/dashboard")).toBe(true)
    expect(mine.active("/dashboard/guilds")).toBe(false)
    expect(mine.active("/dashboard/voice-ranking/123")).toBe(true)
    expect(guilds.active("/dashboard/guilds/1")).toBe(true)
    const channels = dashboardNav(twitchUser).find((i) => i.label === "Twitch 頻道")!
    expect(channels.active("/dashboard/twitch/777/commands")).toBe(true)
    expect(channels.active("/dashboard/guilds")).toBe(false)
  })
})

describe("discordRequiredTarget", () => {
  it("在別的頁面導回 /dashboard", () => {
    expect(discordRequiredTarget("/dashboard/guilds/1")).toBe("/dashboard")
  })
  it("已經在 /dashboard 不再導，避免無限重新整理", () => {
    expect(discordRequiredTarget("/dashboard")).toBeNull()
  })
})
