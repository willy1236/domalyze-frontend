// bot owner 營運入口 AI 分頁的話題分析頁：話題列表與原始對話、統計、設定版本。

import { DashboardApiError, dashboardFetch } from "./dashboard-api"
import type { AiLogEntry } from "./dashboard-ops-ai-logs"
import { queryString } from "./query-string"

export type AiTopicCategory = "none" | "tool" | "persona" | "knowledge" | "other"

export interface AiTopic {
  id: string
  guild_id: string
  /** bot 查不到或未就緒時為 null */
  guild_name: string | null
  channel_id: string
  channel_name: string | null
  started_at: string
  ended_at: string
  /** 話題內全部紀錄數 */
  row_count: number
  /** 送進分析的則數；分析前為 null */
  exchange_count: number | null
  config_version: string | null
  mixed_version: boolean
  analyzer_version: string | null
  status: "pending" | "done" | "skipped" | "failed"
  /** 以下分析欄位在 status 不是 done 時為 null */
  resolved: "yes" | "no" | "unclear" | null
  corrected: boolean | null
  dissatisfied: boolean | null
  category: AiTopicCategory | null
  summary: string | null
  analyzed_at: string | null
}

export interface AiTopicDetail extends AiTopic {
  /** 還沒過期的原始對話，舊的在前 */
  entries: AiLogEntry[]
  /** 已超過 30 天而刪除的則數 */
  expired_count: number
}

export interface AiTopicStats {
  /** 分析完成的話題數，各比例的分母 */
  total: number
  categories: Record<AiTopicCategory, number>
  unresolved: number
  corrected: number
  dissatisfied: number
  skipped: number
  failed: number
  analyzer_versions: string[]
}

export interface AiVersionGroup {
  base_version: string
  first_seen_at: string
  topic_count: number
  versions: { version: string; first_seen_at: string; topic_count: number }[]
}

export interface AiVersionContent {
  version: string
  base_version: string
  first_seen_at: string
  snapshot: Record<string, unknown>
}

export interface AiTopicFilter {
  guildId: string
  category: AiTopicCategory | ""
  /** 全域版本或完整版本 */
  version: string
}

const API = "/dashboard/ops/ai"

/** 依時間新到舊；篩選欄位空白表示不篩選 */
export function fetchAiTopics(
  filter: AiTopicFilter,
  offset: number,
  signal?: AbortSignal,
): Promise<{ entries: AiTopic[]; has_next: boolean }> {
  const { guildId, category, version } = filter
  const params = queryString({ guild_id: guildId.trim(), category, version, offset: String(offset) })
  return dashboardFetch(`${API}/topics${params}`, {}, { signal })
}

/** 統計不分類別；compare 用於兩版並排，不計中途換版本的話題 */
export function fetchAiTopicStats(
  { guildId, version, compare }: { guildId: string; version: string; compare: boolean },
  signal?: AbortSignal,
): Promise<AiTopicStats> {
  const params = queryString({ guild_id: guildId.trim(), version, compare: compare ? "true" : "" })
  return dashboardFetch(`${API}/topics/stats${params}`, {}, { signal })
}

export function fetchAiTopic(topicId: string, signal?: AbortSignal): Promise<AiTopicDetail> {
  return dashboardFetch(`${API}/topics/${encodeURIComponent(topicId)}`, {}, { signal })
}

/** 全域版本新到舊，底下是各完整版本 */
export function fetchAiVersions(signal?: AbortSignal): Promise<AiVersionGroup[]> {
  return dashboardFetch(`${API}/versions`, {}, { signal })
}

export function fetchAiVersion(version: string, signal?: AbortSignal): Promise<AiVersionContent> {
  return dashboardFetch(`${API}/versions/${encodeURIComponent(version)}`, {}, { signal })
}

export const CATEGORY_LABELS: Record<AiTopicCategory, string> = {
  none: "無",
  tool: "tool",
  persona: "人格",
  knowledge: "知識",
  other: "其他",
}

export const RESOLVED_LABELS: Record<NonNullable<AiTopic["resolved"]>, string> = {
  yes: "已解決",
  no: "沒解決",
  unclear: "不明",
}

export const STATUS_LABELS: Record<Exclude<AiTopic["status"], "done">, string> = {
  pending: "待分析",
  skipped: "略過",
  failed: "分析失敗",
}

/** 全域版本與完整版本都是同樣長度的雜湊，全域版本加前綴區分 */
export function versionLabel(version: string, groups: AiVersionGroup[]): string {
  return groups.some((group) => group.base_version === version) ? `全域 ${version}` : version
}

/** 話題的紀錄則數；送進分析的則數不同時一併標出 */
export function topicCountText({ row_count, exchange_count }: Pick<AiTopic, "row_count" | "exchange_count">): string {
  return exchange_count === null || exchange_count === row_count ? String(row_count) : `${row_count}（分析 ${exchange_count}）`
}

/** 比例一律附分子與分母；沒有分母時為「—」 */
export function ratioText(count: number, total: number): string {
  if (total === 0) return "—"
  return `${Math.round((count / total) * 100)}%（${count}／${total}）`
}

/** 兩邊都有分析完成的話題、但用的分析器版本組合不同 */
export function analyzersDiffer(a: AiTopicStats, b: AiTopicStats): boolean {
  if (a.total === 0 || b.total === 0) return false
  return [...a.analyzer_versions].sort().join() !== [...b.analyzer_versions].sort().join()
}

/** wrapper 已提示過的回 null */
export function aiTopicErrorText(error: unknown): string | null {
  if (error instanceof DashboardApiError) {
    if (error.handled) return null
    switch (error.code) {
      case "topic_not_found":
        return "找不到這個話題，可能已超過 180 天"
      case "version_not_found":
        return "找不到這個版本"
      case "invalid_id":
        return "ID 格式不正確"
    }
  }
  return "操作失敗，請稍後再試。"
}
