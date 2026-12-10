// bot owner 營運入口 AI 分頁的可疑事件頁：最近 30 天被 safety 擋下的對話。

import { DashboardApiError, dashboardFetch } from "./dashboard-api"

export interface AiSafetyEvent {
  id: string
  at: string
  kind: "reply" | "proactive"
  guild_id: string
  /** bot 查不到或未就緒時為 null */
  guild_name: string | null
  channel_id: string
  channel_name: string | null
  /** 主動插話時為 null */
  user_id: string | null
  user_name: string | null
  trigger_message_id: string
  message_url: string
  /** 從 detail 解析出的擋下原因，例如 SAFETY；解析不到時為 null */
  reason: string | null
}

export interface AiSafetyEventDetail extends AiSafetyEvent {
  /** 當下送給模型的對話內容 */
  context: string
  detail: string
}

const API = "/dashboard/ops/ai/events"

export function fetchAiEvents(
  offset: number,
  signal?: AbortSignal,
): Promise<{ entries: AiSafetyEvent[]; has_next: boolean }> {
  return dashboardFetch(`${API}?${new URLSearchParams({ offset: String(offset) })}`, {}, { signal })
}

export function fetchAiEvent(eventId: string, signal?: AbortSignal): Promise<AiSafetyEventDetail> {
  return dashboardFetch(`${API}/${encodeURIComponent(eventId)}`, {}, { signal })
}

/** wrapper 已提示過的（例如 bot_unavailable）回 null */
export function aiEventErrorText(error: unknown): string | null {
  if (error instanceof DashboardApiError) {
    if (error.handled) return null
    switch (error.code) {
      case "event_not_found":
        return "找不到這筆事件，可能已超過 30 天"
      case "invalid_id":
        return "ID 格式不正確"
    }
  }
  return "操作失敗，請稍後再試。"
}
