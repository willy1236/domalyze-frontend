// bot owner 營運入口 AI 分頁的對話紀錄頁：最近 30 天的 AI 對話，與刪除 bot 的回覆。

import { DashboardApiError, dashboardFetch } from "./dashboard-api"

export interface AiLogEntry {
  id: string
  at: string
  guild_id: string
  /** bot 查不到或未就緒時為 null */
  guild_name: string | null
  channel_id: string
  channel_name: string | null
  user_id: string
  user_name: string | null
  kind: "reply" | "proactive"
  trigger_content: string
  reply_content: string | null
  reply_message_id: string | null
  outcome: "replied" | "limited" | "error" | "safety_blocked"
  reply_deleted_at: string | null
}

const API = "/dashboard/ops/ai/logs"

/** 依時間新到舊；guildId、userId 空白表示不篩選 */
export function fetchAiLogs(
  query: { guildId: string; userId: string; offset: number },
  signal?: AbortSignal,
): Promise<{ entries: AiLogEntry[]; has_next: boolean }> {
  const params = new URLSearchParams()
  const guildId = query.guildId.trim()
  const userId = query.userId.trim()
  if (guildId !== "") params.set("guild_id", guildId)
  if (userId !== "") params.set("user_id", userId)
  params.set("offset", String(query.offset))
  return dashboardFetch(`${API}?${params}`, {}, { signal })
}

/** 刪除 Discord 上的 bot 回覆；成功時回傳標示已刪除的紀錄 */
export function deleteAiLogReply(logId: string): Promise<AiLogEntry> {
  return dashboardFetch(`${API}/${encodeURIComponent(logId)}/reply`, { method: "DELETE" })
}

export const OUTCOME_LABELS: Record<AiLogEntry["outcome"], string> = {
  replied: "已回覆",
  limited: "超過上限",
  error: "錯誤",
  safety_blocked: "被安全機制擋下",
}

/**
 * 讀取與刪除失敗的提示；wrapper 已提示過的（例如 bot_unavailable）回 null。
 * not_bot_owner 由頁面整體換成 OpsForbidden，不走這裡。
 */
export function aiLogErrorText(error: unknown): string | null {
  if (error instanceof DashboardApiError) {
    if (error.handled) return null
    switch (error.code) {
      case "bot_forbidden":
        return "bot 沒有權限刪除這則訊息"
      case "delete_failed":
        return "Discord 刪除失敗，請稍後再試"
      case "log_not_found":
        return "找不到這筆紀錄，可能已超過 30 天"
      case "no_reply":
        return "這筆紀錄沒有 bot 回覆"
      case "invalid_id":
        return "ID 格式不正確"
    }
  }
  return "操作失敗，請稍後再試。"
}
