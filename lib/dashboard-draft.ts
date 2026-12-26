// 表單暫存：登入過期導向 Discord 授權前存下未送出的表單，回來後還原。
// 各表單用 registerDraft 註冊，頁面載入後在 DraftGate 裡用 consumeDraft 取回；
// layout 取得 /dashboard/me 後用 createDraftHooks 接上 fetch wrapper 的掛勾。

import { DRAFT_PREFIX, dashboardFetch, discardDrafts, type DashboardHooks } from "./dashboard-api"

export type DraftMode = "create" | "edit"

/** 使用暫存的表單，全部屬於伺服器；同一種表單在一個伺服器同時只會開一個 */
const DRAFT_FORMS = [
  "channel-notify",
  "community-notify",
  "dynamic-voice:lobby",
  "reaction-roles:form",
  "tickets:form",
  "settings:auto-timeout",
] as const

export type DraftForm = (typeof DRAFT_FORMS)[number]

interface Registration {
  mode: DraftMode
  getState: () => unknown
}

interface StoredDraft {
  userId: string
  entryKey: string
  mode: DraftMode
  state: unknown
}

const registry = new Map<string, Registration>()
let draftUserId: string | null = null
// 別的分頁可能已經換了帳號，所以 draftUserId 只在剛核實過的那次 render 可信
let restorable = false

const VERIFY_TIMEOUT_MS = 5000

const entryKeyOf = (guildId: string, form: DraftForm) => `${form}:${guildId}`
const storageKey = (entryKey: string) => `${DRAFT_PREFIX}:${entryKey}`

/**
 * 表單打開時註冊，回傳取消註冊的函式（表單關閉時呼叫）。
 * 暫存只會還原到同一個伺服器的同一種表單；getState 回傳還原表單需要的全部狀態，內容由各表單決定。
 */
export function registerDraft(
  guildId: string,
  form: DraftForm,
  mode: DraftMode,
  getState: () => unknown,
): () => void {
  const entryKey = entryKeyOf(guildId, form)
  const registration: Registration = { mode, getState }
  registry.set(entryKey, registration)
  return () => {
    // 同一個 entryKey 被重新註冊後，舊的取消註冊不能把新的移掉
    if (registry.get(entryKey) === registration) registry.delete(entryKey)
  }
}

/**
 * 取回並刪除該伺服器這個表單的暫存，別的伺服器的暫存不受影響；沒有、屬於別的帳號或內容損壞時回 null。
 * 還沒核實登入帳號時也回 null，暫存留著。
 */
export function consumeDraft<T = unknown>(
  guildId: string,
  form: DraftForm,
): { mode: DraftMode; state: T } | null {
  if (!restorable) return null
  const entryKey = entryKeyOf(guildId, form)
  try {
    const raw = sessionStorage.getItem(storageKey(entryKey))
    if (raw === null) return null
    sessionStorage.removeItem(storageKey(entryKey))
    const draft = JSON.parse(raw) as StoredDraft
    if (!draftUserId || draft.userId !== draftUserId) return null
    return { mode: draft.mode, state: draft.state as T }
  } catch {
    return null
  }
}

/** 這個伺服器是否留有任何表單的暫存。 */
export function hasDrafts(guildId: string): boolean {
  try {
    return DRAFT_FORMS.some((form) => sessionStorage.getItem(storageKey(entryKeyOf(guildId, form))) !== null)
  } catch {
    return false
  }
}

/**
 * 向後端核實目前登入的帳號，相同才開放 consumeDraft，直到呼叫 endDraftRestore。
 * 帳號不同時清掉所有暫存並整頁回到個人區，不會 resolve；查不到時不開放，暫存留著。
 */
export async function verifyDraftUser(signal: AbortSignal): Promise<void> {
  let id: string
  try {
    id = (await dashboardFetch<{ id: string }>("/dashboard/me", {}, { signal, timeoutMs: VERIFY_TIMEOUT_MS })).id
  } catch (e) {
    if (!signal.aborted) console.error("verify draft user failed", e)
    return
  }
  if (signal.aborted) return
  if (id === draftUserId) {
    restorable = true
    return
  }
  draftUserId = null
  discardDrafts()
  // 整頁重新載入，清掉前一個帳號留在記憶體的狀態
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/dashboard"
  return new Promise<never>(() => {})
}

/** 核實後的那次 render 結束時呼叫，之後要還原得重新核實。 */
export function endDraftRestore(): void {
  restorable = false
}

function saveRegistered(): void {
  if (!draftUserId) return
  for (const [entryKey, { mode, getState }] of registry) {
    try {
      const draft: StoredDraft = { userId: draftUserId, entryKey, mode, state: getState() }
      sessionStorage.setItem(storageKey(entryKey), JSON.stringify(draft))
    } catch {
      // 單一表單存不下（序列化失敗或 sessionStorage 不可用）不影響導向
    }
  }
}

function discardGuildDrafts(guildId: string): void {
  try {
    for (const form of DRAFT_FORMS) sessionStorage.removeItem(storageKey(entryKeyOf(guildId, form)))
  } catch {
    // sessionStorage 不可用時略過
  }
}

/**
 * 給 setDashboardHooks 的掛勾：導向登入前存下已註冊的表單；沒有權限時清掉該伺服器的暫存，不屬於伺服器的請求則全部清掉。
 * userId 要是剛從 /dashboard/me 取得的，呼叫後即開放 consumeDraft。
 */
export function createDraftHooks(userId: string): DashboardHooks {
  draftUserId = userId
  restorable = true
  return {
    beforeLoginRedirect: saveRegistered,
    onNoPermission: (guildId) => (guildId === null ? discardDrafts() : discardGuildDrafts(guildId)),
  }
}
