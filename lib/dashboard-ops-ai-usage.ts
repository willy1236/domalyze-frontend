// bot owner 營運入口 AI 分頁的用量頁：各伺服器與成員的每日用量、整把 key 的今日呼叫數、上限設定。

import { dashboardFetch } from "./dashboard-api"

export interface AiRuntimeConfig {
  daily_token_limit: number
  per_minute_limit: number
  proactive_cooldown_seconds: number
  daily_call_limit: number
}

export interface AiGuildUsage {
  id: string
  /** bot 不在該伺服器或未就緒時為 null */
  name: string | null
  calls: number
  tokens: number
  limited: number
  /** 該日 tokens 已達目前的 daily_token_limit */
  at_limit: boolean
}

export interface AiUsage {
  /** 實際查詢的台灣日期 YYYY-MM-DD */
  day: string
  /** 整把 key 今天（太平洋日期）的呼叫數，不受 day 影響 */
  key_usage: { day: string; calls: number; limit: number }
  /** 依 tokens 由多到少 */
  guilds: AiGuildUsage[]
}

export interface AiMemberUsage {
  /** "0" 是主動插話 */
  user_id: string
  name: string | null
  calls: number
  tokens: number
  limited: number
}

export const PROACTIVE_USER_ID = "0"

const API = "/dashboard/ops/ai"
const dayQuery = (day: string | null) => (day === null ? "" : `?${new URLSearchParams({ day })}`)

export function fetchAiUsage(day: string | null, signal?: AbortSignal): Promise<AiUsage> {
  return dashboardFetch(`${API}/usage${dayQuery(day)}`, {}, { signal })
}

export function fetchAiUsageMembers(
  guildId: string,
  day: string | null,
  signal?: AbortSignal,
): Promise<{ day: string; members: AiMemberUsage[] }> {
  return dashboardFetch(`${API}/usage/${encodeURIComponent(guildId)}/members${dayQuery(day)}`, {}, { signal })
}

export function fetchAiConfig(signal?: AbortSignal): Promise<AiRuntimeConfig> {
  return dashboardFetch(`${API}/config`, {}, { signal })
}

export function saveAiConfig(config: AiRuntimeConfig): Promise<AiRuntimeConfig> {
  return dashboardFetch(`${API}/config`, { method: "PUT", json: config })
}

/** 設定值的上限；與後端一致（PostgreSQL int） */
export const CONFIG_VALUE_MAX = 2_147_483_647

export const CONFIG_FIELDS: readonly { key: keyof AiRuntimeConfig; label: string }[] = [
  { key: "daily_token_limit", label: "每伺服器每日 token 上限" },
  { key: "per_minute_limit", label: "每人每分鐘次數上限" },
  { key: "proactive_cooldown_seconds", label: "主動插話冷卻（秒）" },
  { key: "daily_call_limit", label: "整把 key 每日呼叫上限" },
]

/** 表單輸入轉成設定值：1～CONFIG_VALUE_MAX 的整數，否則 null */
export function parseConfigValue(input: string): number | null {
  const text = input.trim()
  if (!/^\d+$/.test(text)) return null
  const value = Number(text)
  return value >= 1 && value <= CONFIG_VALUE_MAX ? value : null
}

export function memberLabel(member: Pick<AiMemberUsage, "user_id" | "name">): string {
  if (member.user_id === PROACTIVE_USER_ID) return "主動插話"
  return member.name ?? member.user_id
}
