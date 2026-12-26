// bot owner 營運入口 AI 分頁的成員記憶頁：任一成員的記憶與相處方式。

import { DashboardApiError, dashboardFetch, featureNotConfiguredText } from "./dashboard-api"

export interface AiMemory {
  id: string
  content: string
  source_guild_id: string
  /** bot 查不到或未就緒時為 null */
  source_guild_name: string | null
  created_at: string
}

export type AiStyleKind = "address" | "tone" | "joke"

/** 一項相處方式。`ref` 指認它，梗改過內容後會變 */
export interface AiStyle {
  ref: string
  guild_id: string
  /** bot 查不到或未就緒時為 null */
  guild_name: string | null
  kind: AiStyleKind
  /** 稱呼或梗的原文；語氣是 `AI_TONES` 之一 */
  text: string
  source: "member" | "owner"
}

export interface AiStyleGroup {
  guildId: string
  guildName: string | null
  items: AiStyle[]
}

export const AI_TONES = ["嗆", "溫柔", "正經"] as const

/** 字數上限；與後端 `member_style.py` 一致 */
export const AI_STYLE_MAX = { address: 12, joke: 60 } as const

/** 後端以 code point 計算去掉前後空白後的字數 */
export const aiStyleLength = (text: string) => [...text.trim()].length

export const AI_STYLE_LABELS: Record<AiStyleKind, string> = { address: "稱呼", tone: "語氣", joke: "梗" }

export interface AiMemberMemories {
  styles: AiStyle[]
  /** 成員是否已關閉記憶 */
  disabled: boolean
  /** 新到舊 */
  memories: AiMemory[]
}

const API = "/dashboard/ops/ai/memories"
const memberUrl = (userId: string) => `${API}/${encodeURIComponent(userId)}`

/** 寫入請求連回應本文的期限；逾時丟出 `TimeoutError`，後端可能已經寫入 */
const WRITE_TIMEOUT_MS = 30_000

async function write<T>(path: string, init: { method: string; json?: unknown }): Promise<T> {
  // 用 signal 而不是 `timeoutMs`：後者收到標頭就停止計時
  const signal = AbortSignal.timeout(WRITE_TIMEOUT_MS)
  try {
    return await dashboardFetch<T>(path, init, { signal })
  } catch (error) {
    // 期限在讀本文時到，瀏覽器丟的不一定是 `TimeoutError`，以 signal 為準
    throw signal.aborted ? signal.reason : error
  }
}

export function fetchAiMemories(userId: string, signal?: AbortSignal): Promise<AiMemberMemories> {
  const params = new URLSearchParams({ user_id: userId.trim() })
  return dashboardFetch(`${API}?${params}`, {}, { signal })
}

export function deleteAiMemory(userId: string, memoryId: string): Promise<unknown> {
  return write(`${memberUrl(userId)}/${encodeURIComponent(memoryId)}`, { method: "DELETE" })
}

export function deleteAllAiMemories(userId: string): Promise<unknown> {
  return write(memberUrl(userId), { method: "DELETE" })
}

const styleUrl = (userId: string) => `${memberUrl(userId)}/style`
const styleItemUrl = (userId: string, ref: string) => `${styleUrl(userId)}/${encodeURIComponent(ref)}`

/** 稱呼與語氣是覆寫，梗是新增 */
export function addAiStyle(
  userId: string,
  style: { guild_id: string; kind: AiStyleKind; text: string },
): Promise<AiStyle> {
  return write(styleUrl(userId), { method: "POST", json: style })
}

export function editAiStyle(userId: string, ref: string, text: string): Promise<AiStyle> {
  return write(styleItemUrl(userId, ref), { method: "PUT", json: { text } })
}

export function deleteAiStyle(userId: string, ref: string): Promise<unknown> {
  return write(styleItemUrl(userId, ref), { method: "DELETE" })
}

const KIND_ORDER = Object.keys(AI_STYLE_LABELS)

/** 依伺服器分組（照首次出現的順序），組內稱呼、語氣、梗 */
export function groupAiStyles(styles: AiStyle[]): AiStyleGroup[] {
  const groups = new Map<string, AiStyleGroup>()
  for (const style of styles) {
    let group = groups.get(style.guild_id)
    if (!group) {
      group = { guildId: style.guild_id, guildName: style.guild_name, items: [] }
      groups.set(style.guild_id, group)
    }
    group.items.push(style)
  }
  for (const group of groups.values()) {
    group.items.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
  }
  return [...groups.values()]
}

/** 把寫入回傳的項目放進清單：取代 `replacedRef`（預設同 ref）那一項，沒有就接在最後 */
export function upsertAiStyle(styles: AiStyle[], saved: AiStyle, replacedRef: string = saved.ref): AiStyle[] {
  if (!styles.some((s) => s.ref === replacedRef)) return [...styles, saved]
  return styles.map((s) => (s.ref === replacedRef ? saved : s))
}

/** 寫入相處方式被拒絕時，要顯示在該欄位的原因；其他錯誤回 null */
export function aiStyleFieldError(error: unknown): string | null {
  if (!(error instanceof DashboardApiError) || error.code !== "invalid_field") return null
  return typeof error.body?.reason === "string" ? error.body.reason : null
}

/**
 * 讀取與寫入失敗的提示；wrapper 已提示過的（例如 bot_unavailable）回 null。
 * 讀取時的 not_bot_owner 由頁面整體換成 OpsForbidden。
 */
export function aiMemoryErrorText(error: unknown): string | null {
  if (error instanceof DashboardApiError) {
    if (error.handled) return null
    switch (error.code) {
      case "memory_not_found":
        return "找不到這個項目，可能已被刪除或改過"
      case "memory_disabled":
        return "成員已關閉記憶，無法新增或修改"
      case "not_bot_owner":
        return "只有 bot 擁有者能操作"
      case "invalid_id":
        return "ID 格式不正確"
    }
  }
  return featureNotConfiguredText(error) ?? "操作失敗，請稍後再試。"
}
