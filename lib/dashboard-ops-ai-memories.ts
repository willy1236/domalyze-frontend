// bot owner 營運入口 AI 分頁的成員記憶頁：查詢與刪除任一成員的記憶。

import { DashboardApiError, dashboardFetch, featureNotConfiguredText } from "./dashboard-api"

export interface AiMemory {
  id: string
  content: string
  source_guild_id: string
  /** bot 查不到或未就緒時為 null */
  source_guild_name: string | null
  created_at: string
}

export interface AiMemberMemories {
  /** 成員是否已關閉記憶 */
  disabled: boolean
  /** 新到舊 */
  memories: AiMemory[]
}

const API = "/dashboard/ops/ai/memories"
const memberUrl = (userId: string) => `${API}/${encodeURIComponent(userId)}`

export function fetchAiMemories(userId: string, signal?: AbortSignal): Promise<AiMemberMemories> {
  const params = new URLSearchParams({ user_id: userId.trim() })
  return dashboardFetch(`${API}?${params}`, {}, { signal })
}

export function deleteAiMemory(userId: string, memoryId: string): Promise<unknown> {
  return dashboardFetch(`${memberUrl(userId)}/${encodeURIComponent(memoryId)}`, { method: "DELETE" })
}

export function deleteAllAiMemories(userId: string): Promise<unknown> {
  return dashboardFetch(memberUrl(userId), { method: "DELETE" })
}

/**
 * 讀取與刪除失敗的提示；wrapper 已提示過的（例如 bot_unavailable）回 null。
 * not_bot_owner 由頁面整體換成 OpsForbidden，不走這裡。
 */
export function aiMemoryErrorText(error: unknown): string | null {
  if (error instanceof DashboardApiError) {
    if (error.handled) return null
    switch (error.code) {
      case "memory_not_found":
        return "找不到這條記憶，可能已被刪除"
      case "invalid_id":
        return "ID 格式不正確"
    }
  }
  return featureNotConfiguredText(error) ?? "操作失敗，請稍後再試。"
}
