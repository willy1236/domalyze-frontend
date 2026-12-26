// 後台所有 API 呼叫的共用 fetch wrapper。
// 依回應的 `error` 碼分派，不依 HTTP 狀態碼；其他錯誤碼交給呼叫端處理。

import { loginPageUrl } from "./dashboard-login"

export const API_BASE = process.env.NEXT_PUBLIC_BASE_API_URL ?? ""

/** 換帳號偵測用：導向登入前存下目前的主身分 key（/dashboard/me 的 id） */
export const LAST_USER_KEY = "dashboard:last-user-id"

/** T-04 的暫存介面與換帳號偵測共用的 sessionStorage 前綴 */
export const DRAFT_PREFIX = "dashboard:draft"

/** 丟棄所有表單暫存（換帳號、登出時用） */
export function discardDrafts(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i)
      if (k && k.startsWith(DRAFT_PREFIX)) keys.push(k)
    }
    keys.forEach((k) => sessionStorage.removeItem(k))
  } catch {
    // sessionStorage 不可用時略過
  }
}

export interface DashboardHooks {
  beforeLoginRedirect?: () => void
  /** guildId 是被拒絕的請求所屬的伺服器；不屬於任何伺服器時為 null */
  onNoPermission?: (guildId: string | null) => void
}

export interface DashboardFetchOptions {
  timeoutMs?: number
  signal?: AbortSignal
  /** 收到 session_expired 時不顯示提示、直接導向登入（layout 載入時用） */
  silentSessionExpired?: boolean
  /** 收到 session_expired 視同成功（登出用）：不提示、不導向，回傳 undefined */
  sessionExpiredIsOk?: boolean
  /** 操作沒有原處錯誤區時，由 client 提示功能未設定 */
  alertFeatureNotConfigured?: boolean
  /** 成功時的回應解析方式；預設 JSON，"blob" 用於檔案下載 */
  as?: "json" | "blob"
}

export class DashboardApiError extends Error {
  readonly status: number
  /** 回應 JSON 的 `error` 欄位；沒有就是 null */
  readonly code: string | null
  readonly body: Record<string, unknown> | null
  /** wrapper 是否已處理（提示或導向），呼叫端不必再顯示 */
  readonly handled: boolean

  constructor(
    status: number,
    code: string | null,
    body: Record<string, unknown> | null,
    handled: boolean,
  ) {
    super(code ?? `HTTP ${status}`)
    this.name = "DashboardApiError"
    this.status = status
    this.code = code
    this.body = body
    this.handled = handled
  }
}

/** 後端缺可選憑證時的錯誤碼（HTTP 503；整頁跳轉入口則用 `?notice=` 帶回） */
export const FEATURE_NOT_CONFIGURED = "feature_not_configured"
export const FEATURE_NOT_CONFIGURED_TEXT = "此功能未設定，目前無法使用。"

export function isFeatureNotConfigured(error: unknown): boolean {
  return error instanceof DashboardApiError && error.code === FEATURE_NOT_CONFIGURED
}

export function featureNotConfiguredText(error: unknown): string | null {
  return isFeatureNotConfigured(error) ? FEATURE_NOT_CONFIGURED_TEXT : null
}

let hooks: DashboardHooks = {}
let currentUserId: string | null = null

export function setDashboardHooks(next: DashboardHooks): void {
  hooks = { ...next }
}

/** 目前登入的主身分 key（/dashboard/me 的 id）；尚未取得為 null */
export function getDashboardUserId(): string | null {
  return currentUserId
}

/** layout 取得 /dashboard/me 後呼叫，讓導向登入前能記下目前帳號 */
export function setDashboardUserId(id: string | null): void {
  currentUserId = id
}

/** 整頁導向登入頁。回傳永不 resolve 的 Promise，避免呼叫端在導向期間繼續執行。 */
export function redirectToLogin(): Promise<never> {
  try {
    hooks.beforeLoginRedirect?.()
  } catch (e) {
    console.error("beforeLoginRedirect failed", e)
  }
  try {
    if (currentUserId) sessionStorage.setItem(LAST_USER_KEY, currentUserId)
  } catch {
    // sessionStorage 不可用時略過，只是少了換帳號偵測
  }
  const next = window.location.pathname + window.location.search
  window.location.href = loginPageUrl(next)
  return new Promise<never>(() => {})
}

/**
 * 只有 Twitch 身分的 session 打了需要 Discord 的端點時要回去的頁面。
 * 已經在個人區就不再導，免得每次載入都重新整理；呼叫端會收到一般錯誤。
 */
export function discordRequiredTarget(pathname: string): string | null {
  return pathname === "/dashboard" ? null : "/dashboard"
}

function redirectToDashboard(): Promise<never> {
  // 在 component 之外沒有 router 可用，且要整頁重新載入丟掉目前伺服器的狀態
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/dashboard/guilds"
  return new Promise<never>(() => {})
}

function mergeSignals(
  signal: AbortSignal | undefined,
  timeoutMs: number | undefined,
): { signal: AbortSignal | undefined; cleanup: () => void } {
  if (timeoutMs === undefined) return { signal, cleanup: () => {} }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener("abort", onAbort, { once: true })
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", onAbort)
    },
  }
}

/** API 路徑所屬的伺服器 */
function guildIdOf(path: string): string | null {
  return /^\/dashboard\/(?:guilds|personal\/voice-ranking)\/(\d+)(?=[/?]|$)/.exec(path)?.[1] ?? null
}

type DashboardInit = Omit<RequestInit, "signal" | "credentials" | "body"> & { json?: unknown }

export async function dashboardFetch(
  path: string,
  init: DashboardInit,
  options: DashboardFetchOptions & { as: "blob" },
): Promise<Blob>
export async function dashboardFetch<T = unknown>(
  path: string,
  init?: DashboardInit,
  options?: DashboardFetchOptions,
): Promise<T>
export async function dashboardFetch<T = unknown>(
  path: string,
  init: DashboardInit = {},
  options: DashboardFetchOptions = {},
): Promise<T> {
  const { json, headers, ...rest } = init
  const finalHeaders = new Headers(headers)
  let body: string | undefined
  if (json !== undefined) {
    body = JSON.stringify(json)
    finalHeaders.set("Content-Type", "application/json")
  }

  const { signal, cleanup } = mergeSignals(options.signal, options.timeoutMs)
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: finalHeaders,
      body,
      credentials: "include",
      signal,
    })
  } finally {
    cleanup()
  }

  if (res.ok) {
    if (res.status === 204) return undefined as T
    if (options.as === "blob") return (await res.blob()) as T
    return (await res.json()) as T
  }

  let data: Record<string, unknown> | null = null
  try {
    const parsed: unknown = await res.json()
    if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>
  } catch {
    // 非 JSON 回應（例如路由不存在）
  }
  const code = typeof data?.error === "string" ? data.error : null

  switch (code) {
    case "session_expired":
      if (options.sessionExpiredIsOk) return undefined as T
      if (!options.silentSessionExpired) window.alert("登入已過期，請重新登入。")
      return redirectToLogin()
    case "no_permission":
      try {
        hooks.onNoPermission?.(guildIdOf(path))
      } catch (e) {
        console.error("onNoPermission failed", e)
      }
      window.alert("你沒有這個伺服器的管理權限。")
      return redirectToDashboard()
    case "discord_required": {
      const target = discordRequiredTarget(window.location.pathname)
      if (target === null) throw new DashboardApiError(res.status, code, data, false)
      window.location.href = target
      return new Promise<never>(() => {})
    }
    case "bot_not_in_guild":
      window.alert("星羽已不在這個伺服器。")
      return redirectToDashboard()
    case "bot_unavailable":
      window.alert("服務暫時無法使用，請稍後再試。")
      throw new DashboardApiError(res.status, code, data, true)
    case FEATURE_NOT_CONFIGURED: {
      const alertUser = options.alertFeatureNotConfigured === true
      if (alertUser) window.alert(FEATURE_NOT_CONFIGURED_TEXT)
      throw new DashboardApiError(res.status, code, data, alertUser)
    }
    default:
      // 其他錯誤碼，或沒有 error 欄位：交給呼叫端當一般錯誤處理，不導向
      throw new DashboardApiError(res.status, code, data, false)
  }
}
