// @vitest-environment jsdom
import { act, type ReactElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { dashboardFetch } from "@/lib/dashboard-api"
import { watchSession } from "@/lib/dashboard-session"
import type { SettingsResponse } from "@/lib/dashboard-settings"
import type { DashboardUser } from "@/lib/dashboard-user"
import { AutoTimeoutForm } from "./auto-timeout-form"
import { ChannelNotifySection } from "./channel-notify-section"
import { CommunityNotifySection } from "./community-notify-section"
import { LobbySection } from "./lobby-section"
import { ReactionRoleManager } from "./reaction-role-manager"
import { TicketLobbyManager } from "./ticket-lobby-manager"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const GUILD_A = "111"
const GUILD_B = "222"
const USER = "1"

const SETTINGS: SettingsResponse = {
  voice_time_counter: false,
  auto_timeout_enabled: true,
  auto_timeout_times: 2,
  auto_timeout_seconds: 3600,
  permission_issues: [],
  leaderboard: [],
}

/** 每個伺服器的後端回應：都還沒有任何設定，所以畫面上的輸入內容只可能來自草稿 */
const RESPONSES: Record<string, unknown> = {
  options: { channels: [], roles: [], categories: [], emojis: [], username: null },
  "dynamic-voice": { lobby: null },
  "dynamic-voice/options": { channels: [], username: null },
  "reaction-roles": { messages: [] },
  "reaction-roles/options": { channels: [], roles: [], emojis: [] },
  tickets: { lobbies: [], unassigned: [] },
  "tickets/options": { channels: [], categories: [], roles: [], emojis: [] },
}

let container: HTMLDivElement
let root: Root | null = null
let stopSession = () => {}
let sessionExpired = false

async function flush() {
  for (let i = 0; i < 5; i++)
    await act(async () => {
      await Promise.resolve()
    })
}

function closePage() {
  act(() => root?.unmount())
  root = null
}

/** 整頁載入某個伺服器的區塊：網址、登入身分與元件都重新開始，只有瀏覽器的儲存空間留著 */
async function openPage(form: DraftForm, guildId: string) {
  closePage()
  window.history.replaceState(null, "", `/dashboard/guilds/${guildId}${form.path}`)
  stopSession()
  stopSession = watchSession(async () => ({ id: USER }) as DashboardUser, { onUser: () => {}, onFailed: () => {} })
  await flush()
  root = createRoot(container)
  await act(async () => root?.render(form.section(guildId)))
  await flush()
}

/** 登入過期時送出請求，被導向登入頁；之後重新登入成同一個帳號 */
async function expireAndLogInAgain() {
  sessionExpired = true
  void dashboardFetch("/dashboard/me")
  await flush()
  closePage()
  sessionExpired = false
}

type Field = HTMLInputElement | HTMLTextAreaElement

const fields = () => [...container.querySelectorAll<Field>("input, textarea")]
const inputs = () => fields().map((field) => field.value)

async function type(label: string, value: string) {
  const field = fields().find((f) => [...(f.labels ?? [])].some((l) => l.textContent?.trim().startsWith(label)))
  if (!field) throw new Error(`找不到欄位「${label}」`)
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await flush()
}

async function clickButton(text: string) {
  const button = [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === text)
  if (!button) throw new Error(`找不到按鈕「${text}」`)
  await act(async () => button.click())
  await flush()
}

async function chooseMemberJoinNotify() {
  const select = container.querySelector<HTMLSelectElement>("#add-channel-notify")!
  await act(async () => {
    select.value = "channel:7"
    select.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await flush()
}

interface DraftForm {
  name: string
  /** 伺服器頁底下的路徑 */
  path: string
  section: (guildId: string) => ReactElement
  /** 打開空白表單；表單一直開著的不需要 */
  open?: () => Promise<void>
  field: string
  draft: string
}

const CHANNEL_NOTIFY: DraftForm = {
  name: "頻道通知",
  path: "",
  section: (guildId) => <ChannelNotifySection guildId={guildId} items={[]} onChanged={() => {}} />,
  open: chooseMemberJoinNotify,
  field: "自訂文字",
  draft: "draft-a",
}

const FORMS: DraftForm[] = [
  CHANNEL_NOTIFY,
  {
    name: "社群推播",
    path: "",
    section: (guildId) => <CommunityNotifySection guildId={guildId} items={[]} onChanged={() => {}} />,
    open: () => clickButton("＋ 新增推播"),
    field: "帳號名稱或網址",
    draft: "draft-a",
  },
  {
    name: "動態語音大廳",
    path: "/voice",
    section: (guildId) => <LobbySection guildId={guildId} />,
    open: () => clickButton("設定大廳"),
    field: "房間名稱模板",
    draft: "draft-a",
  },
  {
    name: "反應身分組",
    path: "/reaction-roles",
    section: (guildId) => <ReactionRoleManager guildId={guildId} />,
    open: () => clickButton("新增"),
    field: "標題",
    draft: "draft-a",
  },
  {
    name: "私人頻道大廳",
    path: "/tickets",
    section: (guildId) => <TicketLobbyManager guildId={guildId} />,
    open: () => clickButton("新增大廳"),
    field: "頻道名稱前綴",
    draft: "draft-a",
  },
  {
    name: "自動禁言",
    path: "/settings",
    section: (guildId) => <AutoTimeoutForm guildId={guildId} settings={SETTINGS} onSaved={() => {}} />,
    field: "警告次數",
    draft: "7",
  },
]

/** 在某個伺服器打開表單、輸入內容，還沒儲存登入就過期 */
async function leaveDraft(form: DraftForm, guildId: string, text = form.draft) {
  await openPage(form, guildId)
  await form.open?.()
  await type(form.field, text)
  await expireAndLogInAgain()
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  sessionExpired = false
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (sessionExpired) return Response.json({ error: "session_expired" }, { status: 401 })
      const body = RESPONSES[url.replace(/^.*\/dashboard\/guilds\/\d+\//, "").replace(/\?.*$/, "")]
      return body ? Response.json(body) : Response.json({ error: "not_found" }, { status: 404 })
    }),
  )
  vi.stubGlobal("alert", vi.fn())
  // jsdom 不支援導向，導向登入頁時會對 console.error 報 not implemented
  vi.spyOn(console, "error").mockImplementation(() => {})
  container = document.createElement("div")
  document.body.appendChild(container)
})

afterEach(() => {
  closePage()
  container.remove()
  stopSession()
  window.history.replaceState(null, "", "/")
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe.each(FORMS)("$name 的草稿只屬於原本的伺服器", (form) => {
  it("在 A 留下草稿，重新登入後打開 B，B 不會出現 A 的草稿", async () => {
    await leaveDraft(form, GUILD_A)

    await openPage(form, GUILD_B)

    expect(inputs()).not.toContain(form.draft)
  })

  it("在 A 留下草稿，重新登入後先打開 B 再回到 A，草稿會還原", async () => {
    await leaveDraft(form, GUILD_A)
    await openPage(form, GUILD_B)

    await openPage(form, GUILD_A)

    expect(inputs()).toContain(form.draft)
  })
})

it("A 與 B 的同一個表單都留下草稿，各自回去時還原自己的那份", async () => {
  await leaveDraft(CHANNEL_NOTIFY, GUILD_A, "draft-a")
  await openPage(CHANNEL_NOTIFY, GUILD_B)
  // B 錯誤還原了 A 的草稿時表單已經打開，換成新表單要先確認
  vi.stubGlobal("confirm", () => true)
  await chooseMemberJoinNotify()
  await type(CHANNEL_NOTIFY.field, "draft-b")
  await expireAndLogInAgain()

  await openPage(CHANNEL_NOTIFY, GUILD_A)
  expect(inputs()).toContain("draft-a")
  await openPage(CHANNEL_NOTIFY, GUILD_B)
  expect(inputs()).toContain("draft-b")
})
