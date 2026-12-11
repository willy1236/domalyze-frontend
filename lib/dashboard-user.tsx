"use client"

import { createContext, useContext } from "react"
import { CHANNEL_LIST_PATH } from "./dashboard-channel"
import { OPS_PATH } from "./dashboard-ops"
import { VOICE_RANKING_PATH } from "./dashboard-voice-ranking"

/** /dashboard/me 的回應：session 的登入身分 */
export interface DashboardUser {
  /** 主身分 key：有 Discord 時是 Discord ID，Twitch 登入是 `twitch:<id>` */
  id: string
  name: string
  /** 沒有頭像時為 null（沒有 Discord 的析域登入） */
  avatar_url: string | null
  /** Discord 身分；只用 Twitch 登入時為 null */
  discord: { id: string } | null
  /** Twitch 身分；沒有時為 null */
  twitch: { id: string; login: string } | null
  /** 這個 session 帶的析域帳號；username 為 null 表示代號暫時無法載入 */
  account: { username: string | null } | null
  login_method: "discord" | "domalyze" | "twitch"
  /** 這個 session 有可以管理的 Twitch 頻道 */
  has_channels: boolean
  /** 是 bot owner：頁首才有「營運」 */
  is_bot_owner: boolean
}

export interface DashboardNavItem {
  href: string
  label: string
  active: (path: string) => boolean
  /** 不為 null 時顯示但不能點，值是解鎖方式的提示：讓用 Discord／Twitch 直接登入的人知道還有這項功能 */
  lockedHint: string | null
}

type Availability = "enabled" | "hidden" | { lockedHint: string }

/**
 * 沒權限的平台項目：用其他平台直接登入時灰掉並提示改用該平台登入；
 * 析域帳號登入、或已經用該平台登入仍沒權限時，提示幫不上忙，不顯示
 */
function locked(user: DashboardUser, platform: "discord" | "twitch"): Availability {
  if (user.login_method === "domalyze" || user.login_method === platform) return "hidden"
  const name = platform === "discord" ? "Discord" : "Twitch"
  return { lockedHint: `綁定析域帳號或使用 ${name} 登入即可使用` }
}

const NAV: (Omit<DashboardNavItem, "lockedHint"> & { availability: (user: DashboardUser) => Availability })[] = [
  {
    href: "/dashboard",
    label: "我的",
    active: (path) => path === "/dashboard" || path.startsWith(VOICE_RANKING_PATH),
    availability: () => "enabled",
  },
  {
    href: "/dashboard/guilds",
    label: "Discord 伺服器",
    active: (path) => path.startsWith("/dashboard/guilds"),
    availability: (user) => (user.discord !== null ? "enabled" : locked(user, "discord")),
  },
  {
    href: CHANNEL_LIST_PATH,
    label: "Twitch 頻道",
    active: (path) => path.startsWith(CHANNEL_LIST_PATH),
    availability: (user) => (user.has_channels ? "enabled" : locked(user, "twitch")),
  },
  {
    href: OPS_PATH,
    label: "營運",
    active: (path) => path.startsWith(OPS_PATH),
    availability: (user) => (user.is_bot_owner ? "enabled" : "hidden"),
  },
]

/** 後台頂端導覽；伺服器項目要有 Discord 身分、頻道項目要有可管理的頻道才能點，營運項目只給 bot owner */
export function dashboardNav(user: DashboardUser): DashboardNavItem[] {
  return NAV.flatMap(({ availability, ...item }) => {
    const state = availability(user)
    if (state === "hidden") return []
    return [{ ...item, lockedHint: state === "enabled" ? null : state.lockedHint }]
  })
}

export const DashboardUserContext = createContext<DashboardUser | null>(null)

/** 目前登入的身分；在 DashboardUserContext 之外為 null */
export function useDashboardUser(): DashboardUser | null {
  return useContext(DashboardUserContext)
}
