// 後台的登入身分與表單草稿：取得登入帳號、登入過期前存下未送出的表單、回來後還原、換帳號與登出時清除。
// 草稿存在 sessionStorage，只還原給同一個帳號、同一個伺服器的同一種表單。

import type { DashboardFetchOptions } from "./dashboard-api"
import type { DashboardUser } from "./dashboard-user"

/** 使用草稿的表單，全部屬於伺服器；同一種表單在一個伺服器同時只會開一個 */
const DRAFT_FORMS = [
  "channel-notify",
  "community-notify",
  "dynamic-voice:lobby",
  "reaction-roles:form",
  "tickets:form",
  "settings:auto-timeout",
] as const

export type DraftForm = (typeof DRAFT_FORMS)[number]
export type DraftMode = "create" | "edit"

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

const DRAFT_PREFIX = "dashboard:draft"
/** 導向登入或登出前記下的帳號，回來時用來判斷是不是換了帳號 */
const LAST_USER_KEY = "dashboard:last-user-id"

const registry = new Map<string, Registration>()
let userId: string | null = null

const entryKeyOf = (guildId: string, form: DraftForm) => `${form}:${guildId}`
const storageKey = (entryKey: string) => `${DRAFT_PREFIX}:${entryKey}`

/** 目前登入的主身分 key（/dashboard/me 的 id）；尚未取得為 null */
export function sessionUserId(): string | null {
  return userId
}

export interface SessionHandlers {
  /** 取得登入帳號；switched 表示和離開前不是同一個帳號，前一個帳號的草稿已清掉 */
  onUser: (user: DashboardUser, switched: boolean) => void
  onFailed: (error: unknown) => void
}

/** 後台打開時呼叫，用 fetchMe 向後端取得登入帳號；回傳停止的函式。 */
export function watchSession(
  fetchMe: (options: DashboardFetchOptions) => Promise<DashboardUser>,
  { onUser, onFailed }: SessionHandlers,
): () => void {
  const controller = new AbortController()
  fetchMe({ signal: controller.signal, silentSessionExpired: true })
    .then((user) => {
      userId = user.id
      const last = takeLastUser()
      const switched = last !== null && last !== user.id
      if (switched) discardDrafts(null)
      onUser(user, switched)
    })
    .catch((error: unknown) => {
      if (!controller.signal.aborted) onFailed(error)
    })
  return () => controller.abort()
}

function takeLastUser(): string | null {
  try {
    const last = sessionStorage.getItem(LAST_USER_KEY)
    sessionStorage.removeItem(LAST_USER_KEY)
    return last || null
  } catch {
    // sessionStorage 不可用時略過換帳號偵測
    return null
  }
}

function rememberUser(): void {
  try {
    if (userId) sessionStorage.setItem(LAST_USER_KEY, userId)
  } catch {
    // 同上
  }
}

/** 導向登入頁前呼叫：存下已註冊的表單，並記下目前帳號。 */
export function beforeLogin(): void {
  saveDrafts()
  rememberUser()
}

/** 登出成功後呼叫：之後可能換帳號登入，所以清掉所有草稿並記下目前帳號。 */
export function afterLogout(): void {
  discardDrafts(null)
  rememberUser()
}

/**
 * 表單打開時註冊，回傳取消註冊的函式（表單關閉時呼叫）。
 * 草稿只會還原到同一個伺服器的同一種表單；getState 回傳還原表單需要的全部狀態，內容由各表單決定。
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

/** 取回並刪除該伺服器這個表單的草稿，別的伺服器的草稿不受影響；沒有、屬於別的帳號或內容損壞時回 null。 */
export function consumeDraft<T = unknown>(
  guildId: string,
  form: DraftForm,
): { mode: DraftMode; state: T } | null {
  const key = storageKey(entryKeyOf(guildId, form))
  try {
    const raw = sessionStorage.getItem(key)
    if (raw === null) return null
    sessionStorage.removeItem(key)
    const draft = JSON.parse(raw) as StoredDraft
    if (!userId || draft.userId !== userId) return null
    return { mode: draft.mode, state: draft.state as T }
  } catch {
    return null
  }
}

/** 清掉這個伺服器的草稿；null 表示全部清掉。 */
export function discardDrafts(guildId: string | null): void {
  try {
    const keys =
      guildId === null
        ? Object.keys(sessionStorage).filter((key) => key.startsWith(DRAFT_PREFIX))
        : DRAFT_FORMS.map((form) => storageKey(entryKeyOf(guildId, form)))
    keys.forEach((key) => sessionStorage.removeItem(key))
  } catch {
    // sessionStorage 不可用時略過
  }
}

function saveDrafts(): void {
  if (!userId) return
  for (const [entryKey, { mode, getState }] of registry) {
    try {
      const draft: StoredDraft = { userId, entryKey, mode, state: getState() }
      sessionStorage.setItem(storageKey(entryKey), JSON.stringify(draft))
    } catch {
      // 單一表單存不下（序列化失敗或 sessionStorage 不可用）不影響導向
    }
  }
}
