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
/** 這個分頁上次打開後台時的帳號（sessionStorage），用來判斷是不是換了帳號 */
const LAST_USER_KEY = "dashboard:last-user-id"
/** 各分頁共用的帳號標記（localStorage）：最近一次向後端取得的帳號 ID */
const MARKER_KEY = "dashboard:user-id"
const VERIFY_TIMEOUT_MS = 5000

const registry = new Map<string, Registration>()
let userId: string | null = null
/** 已確定換了帳號，正在整頁重新載入 */
let leaving = false
/** 標記寫不進去時會停在舊帳號，照它比對會不斷重新載入，所以整個不用 */
let markerWorks = true

const entryKeyOf = (guildId: string, form: DraftForm) => `${form}:${guildId}`
const storageKey = (entryKey: string) => `${DRAFT_PREFIX}:${entryKey}`

/** 目前登入的主身分 key（/dashboard/me 的 id）；尚未取得為 null */
export function sessionUserId(): string | null {
  return userId
}

/** 向後端取得登入帳號後呼叫，讓其他分頁知道現在是誰登入。 */
export function markUser(id: string): void {
  try {
    localStorage.setItem(MARKER_KEY, id)
  } catch {
    markerWorks = false
  }
}

function markedUser(): string | null {
  try {
    return markerWorks ? localStorage.getItem(MARKER_KEY) : null
  } catch {
    return null
  }
}

/**
 * 讀寫草稿或送出後台請求前呼叫。別的分頁已換成另一個帳號時，清掉所有草稿、整頁重新載入並回傳 true，
 * 呼叫端不能再繼續。沒有標記（登出或 localStorage 不可用）當成沒換。
 */
export function leaveIfSwitched(): boolean {
  const marked = markedUser()
  if (!leaving && userId !== null && marked !== null && marked !== userId) leave()
  return leaving
}

function leave(): void {
  leaving = true
  discardDrafts(null)
  // 用 replace，按上一頁才不會回到這個已停用的頁面
  window.location.replace("/dashboard")
}

export interface SessionHandlers {
  /** 取得登入帳號；switched 表示這個分頁換了帳號，前一個帳號的草稿已清掉 */
  onUser: (user: DashboardUser, switched: boolean) => void
  onFailed: (error: unknown) => void
}

/**
 * 後台打開時呼叫，用 fetchMe 向後端取得登入帳號；回傳停止的函式。
 * 之後別的分頁換了帳號，或切回分頁時查到不同帳號，就整頁重新載入成新帳號。
 */
export function watchSession(
  fetchMe: (options: DashboardFetchOptions) => Promise<DashboardUser>,
  { onUser, onFailed }: SessionHandlers,
): () => void {
  const controller = new AbortController()
  const { signal } = controller
  fetchMe({ signal, silentSessionExpired: true })
    .then((user) => {
      if (signal.aborted) return
      const id = idOf(user)
      if (id === null) throw new Error("/dashboard/me 沒有帳號 ID")
      userId = id
      markUser(id)
      const switched = replaceLastUser(id)
      if (switched) discardDrafts(null)
      onUser(user, switched)
    })
    .catch((error: unknown) => {
      if (!signal.aborted) onFailed(error)
    })

  let checking = false
  const verify = async () => {
    // 切回分頁時 visibilitychange 與 focus 會接連發生，只查一次
    if (checking || userId === null || document.visibilityState === "hidden" || leaveIfSwitched()) return
    checking = true
    try {
      const id = idOf(await fetchMe({ signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS), sessionExpiredIsOk: true }))
      if (signal.aborted || id === null || id === userId) return
      markUser(id)
      if (!leaving) leave()
    } catch (error) {
      console.error("verify session failed", error)
    } finally {
      checking = false
    }
  }
  // storage 事件只由別的分頁的寫入觸發
  window.addEventListener("storage", leaveIfSwitched, { signal })
  window.addEventListener("focus", verify, { signal })
  document.addEventListener("visibilitychange", verify, { signal })

  return () => {
    controller.abort()
    // 離開後台後不再認定是誰登入，其他頁面的請求不受標記影響
    userId = null
    leaving = false
  }
}

/** 登入已過期時 fetchMe 回傳 undefined */
function idOf(user: DashboardUser | undefined): string | null {
  return typeof user?.id === "string" && user.id !== "" ? user.id : null
}

/** 記下這個分頁目前的帳號，回傳是不是和上次不同 */
function replaceLastUser(id: string): boolean {
  try {
    const last = sessionStorage.getItem(LAST_USER_KEY)
    sessionStorage.setItem(LAST_USER_KEY, id)
    return last !== null && last !== id
  } catch {
    // sessionStorage 不可用時略過換帳號偵測
    return false
  }
}

/** 導向登入頁前呼叫：存下已註冊的表單。回傳 false 表示已換帳號、正在重新載入，不能再導向。 */
export function beforeLogin(): boolean {
  if (leaveIfSwitched()) return false
  saveDrafts()
  return true
}

/** 登出成功後呼叫：之後可能換帳號登入，所以清掉所有草稿與帳號標記。 */
export function afterLogout(): void {
  discardDrafts(null)
  try {
    localStorage.removeItem(MARKER_KEY)
  } catch {
    // localStorage 不可用時沒有標記可清
  }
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
  if (leaveIfSwitched()) return null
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
