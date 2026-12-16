// bot owner 營運入口的 AI 部分：各子分頁的路徑，與伺服器、頻道開關及封鎖成員的 API。

import { DashboardApiError, dashboardFetch, featureNotConfiguredText } from "./dashboard-api"

export const OPS_AI_PATH = "/dashboard/ops/ai"
export const OPS_AI_USAGE_PATH = `${OPS_AI_PATH}/usage`
export const OPS_AI_LOGS_PATH = `${OPS_AI_PATH}/logs`
export const OPS_AI_TOPICS_PATH = `${OPS_AI_PATH}/topics`
export const OPS_AI_EVENTS_PATH = `${OPS_AI_PATH}/events`
export const OPS_AI_MEMORIES_PATH = `${OPS_AI_PATH}/memories`

/** 封鎖備註的字數上限；與後端 `ai_blocked_user.note` 一致 */
export const AI_BLOCK_NOTE_MAX = 200

export interface AiGuild {
  id: string
  name: string
  icon_url: string | null
  enabled: boolean
  disabled_channels: { id: string; name: string }[]
}

export interface AiChannel {
  id: string
  name: string
  /** text、voice、stage、forum */
  type: string
  enabled: boolean
}

export interface AiBlock {
  user_id: string
  /** bot 查不到這位使用者時為 null */
  name: string | null
  note: string | null
  blocked_at: string
}

const API = "/dashboard/ops/ai"
const guildUrl = (guildId: string) => `${API}/guilds/${encodeURIComponent(guildId)}`
const blockUrl = (userId: string) => `${API}/blocks/${encodeURIComponent(userId)}`

export function fetchAiGuilds(signal?: AbortSignal): Promise<{ guilds: AiGuild[] }> {
  return dashboardFetch(`${API}/guilds`, {}, { signal })
}

export function setAiGuildEnabled(guildId: string, enabled: boolean): Promise<unknown> {
  return dashboardFetch(guildUrl(guildId), { method: "PUT", json: { enabled } })
}

export function fetchAiChannels(guildId: string, signal?: AbortSignal): Promise<{ channels: AiChannel[] }> {
  return dashboardFetch(`${guildUrl(guildId)}/channels`, {}, { signal })
}

export function setAiChannelEnabled(guildId: string, channelId: string, enabled: boolean): Promise<unknown> {
  return dashboardFetch(`${guildUrl(guildId)}/channels/${encodeURIComponent(channelId)}`, {
    method: "PUT",
    json: { enabled },
  })
}

export function fetchAiBlocks(signal?: AbortSignal): Promise<{ blocks: AiBlock[] }> {
  return dashboardFetch(`${API}/blocks`, {}, { signal })
}

export function blockAiUser(userId: string, note: string | null): Promise<unknown> {
  return dashboardFetch(blockUrl(userId), { method: "PUT", json: { note } })
}

export function unblockAiUser(userId: string): Promise<unknown> {
  return dashboardFetch(blockUrl(userId), { method: "DELETE" })
}

const CHANNEL_TYPE_LABELS: Record<string, string> = {
  text: "文字",
  voice: "語音",
  stage: "舞台",
  forum: "論壇",
}

export function channelTypeLabel(type: string): string {
  return CHANNEL_TYPE_LABELS[type] ?? type
}

/**
 * 開關與封鎖操作失敗的提示；wrapper 已提示過的（例如 bot_unavailable）回 null。
 * not_bot_owner 由頁面整體換成 OpsForbidden，不走這裡。
 */
export function aiActionErrorText(error: unknown): string | null {
  if (error instanceof DashboardApiError) {
    if (error.handled) return null
    switch (error.code) {
      case "invalid_id":
        return "ID 格式不正確"
      case "channel_not_found":
        return "找不到這個頻道，可能已被刪除"
      case "invalid_field":
        return `備註不能超過 ${AI_BLOCK_NOTE_MAX} 字`
    }
  }
  return featureNotConfiguredText(error) ?? "操作失敗，請稍後再試。"
}
