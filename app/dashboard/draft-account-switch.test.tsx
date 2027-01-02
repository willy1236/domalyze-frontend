// @vitest-environment jsdom
import { act, type ComponentType } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { MessageContent } from "@/lib/dashboard-message"
import type { ReactionRoleFormDraft } from "@/lib/dashboard-reaction-roles"
import { afterLogout, consumeDraft, type DraftForm } from "@/lib/dashboard-session"
import type { LobbyFormDraft as TicketFormDraft } from "@/lib/dashboard-tickets"
import type { AutoTimeoutFormDraft } from "@/components/dashboard/auto-timeout-form"
import type { ChannelFormDraft } from "@/components/dashboard/channel-notify-form"
import { newCommunityDraft } from "@/components/dashboard/community-notify-form"
import type { LobbyFormDraft as VoiceFormDraft } from "@/components/dashboard/lobby-form"
import { loadMe } from "@/components/header-account"

const route = vi.hoisted(() => ({ id: "", path: "" }))
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }))
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: route.id }),
  usePathname: () => route.path,
  useRouter: () => router,
}))

import GuildLayout from "./guilds/[id]/layout"
import NotifyPage from "./guilds/[id]/page"
import ReactionRolesPage from "./guilds/[id]/reaction-roles/page"
import SettingsPage from "./guilds/[id]/settings/page"
import TicketsPage from "./guilds/[id]/tickets/page"
import VoicePage from "./guilds/[id]/voice/page"
import DashboardLayout from "./layout"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const DRAFT_PREFIX = "dashboard:draft"
const MARKER_KEY = "dashboard:user-id"
const GUILD_A = "111"
const GUILD_B = "222"
const TEXT = "owner-one-only"
const IMAGE = "https://img.example/owner-one.png"

const PAGES: Record<string, ComponentType> = {
  "": NotifyPage,
  "/voice": VoicePage,
  "/reaction-roles": ReactionRolesPage,
  "/tickets": TicketsPage,
  "/settings": SettingsPage,
}

const message: MessageContent = {
  content: TEXT,
  embed: {
    title: null,
    url: null,
    description: TEXT,
    color: null,
    author: null,
    fields: [],
    image_url: IMAGE,
    thumbnail_url: null,
    footer: null,
    extra: {},
  },
}

interface Case {
  form: DraftForm
  path: string
  state: unknown
  /** 還原後畫面上會出現的內容 */
  shows: string[]
}

const REACTION_ROLE: Case = {
  form: "reaction-roles:form",
  path: "/reaction-roles",
  state: {
    messageId: null,
    channelId: null,
    original: null,
    message,
    contentLocked: null,
    buttons: [],
  } satisfies ReactionRoleFormDraft,
  shows: [TEXT, IMAGE],
}

const CHANNEL_NOTIFY: Case = {
  form: "channel-notify",
  path: "",
  state: { typeKey: "channel:7", original: null, channelId: null, roleId: null, message: TEXT } satisfies ChannelFormDraft,
  shows: [TEXT],
}

const VOICE: Case = {
  form: "dynamic-voice:lobby",
  path: "/voice",
  state: { original: null, channelId: null, template: TEXT } satisfies VoiceFormDraft,
  shows: [TEXT],
}

const CASES: Case[] = [
  CHANNEL_NOTIFY,
  { form: "community-notify", path: "", state: { ...newCommunityDraft(), input: TEXT }, shows: [TEXT] },
  VOICE,
  REACTION_ROLE,
  {
    form: "tickets:form",
    path: "/tickets",
    state: {
      lobbyId: null,
      original: null,
      channelKind: "existing",
      channelId: null,
      newName: "",
      newCategoryId: null,
      ticketCategoryId: null,
      managerRoleIds: [],
      namePrefix: "ticket",
      onePerUser: true,
      maxOpen: "",
      message,
      buttonLabel: "",
      buttonEmoji: null,
    } satisfies TicketFormDraft,
    shows: [TEXT, IMAGE],
  },
  {
    form: "settings:auto-timeout",
    path: "/settings",
    state: {
      original: { auto_timeout_enabled: true, auto_timeout_times: 2, auto_timeout_seconds: 3600 },
      enabled: true,
      times: "7654",
      amount: "1",
      unit: "h",
    } satisfies AutoTimeoutFormDraft,
    shows: ["7654"],
  },
]

const RESPONSES: Record<string, unknown> = {
  sections: {
    sections: ["notify", "dynamic_voice", "reaction_roles", "tickets", "settings"].map((key) => ({ key, actions: ["view"] })),
  },
  notifies: { channel_notifies: [], community_notifies: [] },
  options: { channels: [], roles: [] },
  preview: { content: null, embeds: [], mention_role_id: null, mention_role_name: null },
  "dynamic-voice": { lobby: null },
  "dynamic-voice/options": { channels: [], username: null },
  "dynamic-voice/rooms": { rooms: [] },
  "reaction-roles": { messages: [] },
  "reaction-roles/options": { channels: [], roles: [], emojis: [] },
  tickets: { lobbies: [], unassigned: [] },
  "tickets/options": { channels: [], categories: [], roles: [], emojis: [] },
  settings: {
    voice_time_counter: false,
    auto_timeout_enabled: true,
    auto_timeout_times: 2,
    auto_timeout_seconds: 3600,
    permission_issues: [],
    leaderboard: [],
  },
}

type Me = () => Response | Promise<Response>
const loggedIn = (id: unknown): Me => () =>
  Response.json({
    id,
    name: `使用者${id}`,
    avatar_url: null,
    discord: { id },
    twitch: null,
    account: null,
    login_method: "discord",
    has_channels: false,
    is_bot_owner: false,
  })
const expired: Me = () => Response.json({ error: "session_expired" }, { status: 401 })
const offline: Me = () => {
  throw new TypeError("network error")
}

let container: HTMLDivElement
let root: Root | null = null
/** 後端對 /dashboard/me 的回應：瀏覽器目前登入的帳號 */
let me: Me = loggedIn("1")
/** 會收到登入過期的請求 */
let expiredPaths: string[] = []
let requests: string[] = []
let hidden = false

const meCount = () => requests.filter((path) => path === "/dashboard/me").length
const draftKeys = () => Object.keys(sessionStorage).filter((key) => key.startsWith(DRAFT_PREFIX))
const drafts = () => draftKeys().map((key) => JSON.parse(sessionStorage.getItem(key)!) as { userId: string; state: unknown })
const buttons = () => [...container.querySelectorAll("button")]
/** 畫面上所有看得到的內容：文字、屬性（含圖片網址）與欄位的值 */
const screen = () =>
  container.innerHTML +
  [...container.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")].map((f) => f.value).join("\n")

async function flush() {
  for (let i = 0; i < 20; i++)
    await act(async () => {
      await Promise.resolve()
    })
}

/** 用站內連結換頁：後台 layout 保持掛載，伺服器或區塊改變的部分重新掛載 */
async function go(guildId: string, path: string) {
  route.id = guildId
  route.path = `/dashboard/guilds/${guildId}${path}`
  const Page = PAGES[path]
  root ??= createRoot(container)
  await act(async () =>
    root!.render(
      <DashboardLayout>
        <GuildLayout key={guildId}>
          <Page key={path} />
        </GuildLayout>
      </DashboardLayout>,
    ),
  )
  await flush()
}

/** 整頁離開：只有瀏覽器的儲存空間留著 */
function closePage() {
  act(() => root?.unmount())
  root = null
}

function setHidden(value: boolean) {
  hidden = value
  document.dispatchEvent(new Event("visibilitychange"))
}

async function leaveTab() {
  await act(async () => {
    setHidden(true)
  })
}

async function returnToTab() {
  await act(async () => {
    setHidden(false)
    window.dispatchEvent(new Event("focus"))
  })
  await flush()
}

/** 在別的分頁換了登入狀態後回到這個分頁 */
async function switchElsewhere(next: Me) {
  await leaveTab()
  me = next
  await returnToTab()
}

/** 別的分頁寫入帳號標記，null 是登出；storage 事件還沒送到這個分頁 */
function markElsewhere(id: string | null) {
  if (id === null) localStorage.removeItem(MARKER_KEY)
  else localStorage.setItem(MARKER_KEY, id)
}

async function notifyStorage() {
  await act(async () => window.dispatchEvent(new StorageEvent("storage", { key: MARKER_KEY })))
  await flush()
}

/** 儲存空間裡有某個帳號在伺服器 A 留下的草稿 */
function storeDraft({ form, state }: Case, userId = "1") {
  const entryKey = `${form}:${GUILD_A}`
  sessionStorage.setItem(`${DRAFT_PREFIX}:${entryKey}`, JSON.stringify({ userId, entryKey, mode: "create", state }))
}

async function click(text: string) {
  await act(async () => buttons().find((b) => b.textContent?.trim() === text)!.click())
  await flush()
}

const contentField = () => container.querySelector<HTMLTextAreaElement>("form textarea, section textarea, textarea")!

async function type(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(contentField(), value)
    contentField().dispatchEvent(new Event("input", { bubbles: true }))
  })
}

/** 按清單的重新整理，後端回登入過期 */
async function expireOnRefresh() {
  expiredPaths = ["/reaction-roles"]
  await click("重新整理")
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  me = loggedIn("1")
  expiredPaths = []
  requests = []
  router.replace.mockClear()
  hidden = false
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => (hidden ? "hidden" : "visible"))
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = url.replace(/^https?:\/\/[^/]+/, "").replace(/\?.*$/, "")
      requests.push(path)
      if (path === "/dashboard/me") {
        const response = await me()
        init?.signal?.throwIfAborted()
        return response
      }
      if (expiredPaths.some((suffix) => path.endsWith(suffix))) return expired()
      const body = RESPONSES[path.replace(/^\/dashboard\/guilds\/\d+\//, "")]
      return body ? Response.json(body) : Response.json({ error: "not_found" }, { status: 404 })
    }),
  )
  vi.stubGlobal("alert", vi.fn())
  // jsdom 不支援導向，會對 console.error 報 not implemented
  vi.spyOn(console, "error").mockImplementation(() => {})
  container = document.createElement("div")
  document.body.appendChild(container)
})

afterEach(() => {
  closePage()
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe.each(CASES)("$form 的草稿只還原給同一個登入帳號", (item) => {
  it("在別的分頁換了帳號，換到留有草稿的伺服器看不到前一個帳號的內容", async () => {
    storeDraft(item)
    await go(GUILD_B, item.path)
    await switchElsewhere(loggedIn("2"))

    await go(GUILD_A, item.path)

    for (const text of item.shows) expect(screen()).not.toContain(text)
    expect(draftKeys()).toEqual([])
  })

  it("離開分頁再回來，帳號沒變時照常還原", async () => {
    storeDraft(item)
    await go(GUILD_B, item.path)
    await switchElsewhere(loggedIn("1"))

    await go(GUILD_A, item.path)

    for (const text of item.shows) expect(screen()).toContain(text)
  })
})

describe("在別的分頁換了帳號", () => {
  it("同一個伺服器內切換區塊，看不到前一個帳號的內容", async () => {
    storeDraft(REACTION_ROLE)
    await go(GUILD_A, "/voice")
    await switchElsewhere(loggedIn("2"))

    await go(GUILD_A, REACTION_ROLE.path)

    for (const text of REACTION_ROLE.shows) expect(screen()).not.toContain(text)
    expect(draftKeys()).toEqual([])
  })

  it("新帳號的輸入不會存成舊帳號的草稿", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    await switchElsewhere(loggedIn("2"))
    await click("新增")
    await type("only-two")

    await expireOnRefresh()

    expect(drafts()).toEqual([])
  })

  it("登入在背景完成，這個分頁沒有再離開，別的分頁取得新帳號後清掉草稿", async () => {
    storeDraft(REACTION_ROLE)
    await go(GUILD_B, REACTION_ROLE.path)
    await switchElsewhere(loggedIn("1"))
    me = loggedIn("2")

    markElsewhere("2")
    await notifyStorage()
    await go(GUILD_A, REACTION_ROLE.path)

    for (const text of REACTION_ROLE.shows) expect(screen()).not.toContain(text)
    expect(draftKeys()).toEqual([])
  })

  it("重新打開後台時已換成新帳號，清掉所有草稿", async () => {
    await go(GUILD_B, REACTION_ROLE.path)
    closePage()
    storeDraft(VOICE)
    storeDraft(REACTION_ROLE)
    me = loggedIn("2")

    await go(GUILD_B, REACTION_ROLE.path)

    expect(draftKeys()).toEqual([])
  })
})

describe("切回分頁時查不到登入帳號", () => {
  const stalledBody: Me = () => {
    const signal = (vi.mocked(fetch).mock.lastCall![1] as RequestInit).signal!
    const response = Response.json({})
    response.json = () => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)))
    return response
  }

  it.each<[string, Me]>([
    ["網路錯誤", offline],
    ["回應沒有帳號 ID", () => Response.json({})],
    ["帳號 ID 是空字串", loggedIn("")],
    ["本文停滯超過期限", stalledBody],
  ])("%s：什麼都不做，草稿照常還原；下次切回再查", async (_, broken) => {
    const limit = new AbortController()
    vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(limit.signal)
    storeDraft(REACTION_ROLE)
    await go(GUILD_B, REACTION_ROLE.path)
    await switchElsewhere(broken)
    limit.abort(new DOMException("timeout", "TimeoutError"))
    await flush()

    await go(GUILD_A, REACTION_ROLE.path)
    expect(screen()).toContain(TEXT)

    storeDraft(VOICE)
    await switchElsewhere(loggedIn("2"))
    expect(draftKeys()).toEqual([])
  })
})

describe("同一個帳號切回分頁", () => {
  it("不重新載入、不閃載入畫面，打開的表單與輸入都留著，只核實一次", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    await click("新增")
    await type("寫到一半")
    const field = contentField()
    let answer: (response: Response) => void = () => {}

    await switchElsewhere(() => new Promise((resolve) => (answer = resolve)))
    expect(contentField()).toBe(field)
    expect(screen()).not.toContain("載入中")
    answer(await loggedIn("1")())
    await flush()

    expect(contentField()).toBe(field)
    expect(field.value).toBe("寫到一半")
    expect(screen()).not.toContain("載入中")
    expect(meCount()).toBe(2)
    expect(router.replace).not.toHaveBeenCalled()
  })

  it("回來後繼續輸入，登入過期時存下全部內容", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    await click("新增")
    await type("離開前")
    await switchElsewhere(loggedIn("1"))
    await type("離開前加回來後")

    await expireOnRefresh()

    expect(JSON.stringify(drafts())).toContain("離開前加回來後")
  })

  it("回來時登入已過期，不提示也不導走，之後操作時照常存下全部內容", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    await click("新增")
    await type("離開前")
    await switchElsewhere(expired)
    expect(window.alert).not.toHaveBeenCalled()
    await type("離開前加回來後")

    await expireOnRefresh()

    expect(window.alert).toHaveBeenCalledTimes(1)
    expect(drafts()).toEqual([expect.objectContaining({ userId: "1" })])
    expect(JSON.stringify(drafts())).toContain("離開前加回來後")
  })
})

describe("各分頁共用的帳號標記", () => {
  /** 整頁導向的目的地；jsdom 不支援導向 */
  let navigations: string[]
  beforeEach(() => {
    navigations = []
    vi.stubGlobal("location", {
      pathname: "/",
      search: "",
      replace: (url: string) => navigations.push(url),
      set href(url: string) {
        navigations.push(url)
      },
    })
  })
  /** 標記已換成別的帳號、storage 事件還沒送到 */
  async function openThenMark(id: string) {
    await go(GUILD_A, REACTION_ROLE.path)
    await click("新增")
    await type("only-one")
    markElsewhere(id)
    requests = []
  }

  it("取得帳號時只寫入 ID，登出成功後清掉", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    expect({ ...localStorage }).toEqual({ [MARKER_KEY]: "1" })

    afterLogout()

    expect({ ...localStorage }).toEqual({})
  })

  it("官網標頭取得帳號時也寫入", async () => {
    me = loggedIn("2")
    await loadMe(new AbortController().signal)

    expect(localStorage.getItem(MARKER_KEY)).toBe("2")
  })

  it("送出請求前發現換了帳號：不送出、不提示、不存草稿，只重新載入一次", async () => {
    storeDraft(VOICE)
    await openThenMark("2")

    await expireOnRefresh()
    await click("重新整理")
    await notifyStorage()

    expect(requests).toEqual([])
    expect(window.alert).not.toHaveBeenCalled()
    expect(draftKeys()).toEqual([])
    expect(navigations).toEqual(["/dashboard"])
  })

  it("等待回應時換了帳號，收到登入過期也不存草稿、不提示", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    await click("新增")
    await type("only-one")
    const send = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (...args) => {
      markElsewhere("2")
      return send(...args)
    })

    await expireOnRefresh()

    expect(window.alert).not.toHaveBeenCalled()
    expect(draftKeys()).toEqual([])
    expect(navigations).toEqual(["/dashboard"])
  })

  it("提示登入過期的期間換了帳號，不存草稿", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    await click("新增")
    vi.mocked(window.alert).mockImplementation(() => markElsewhere("2"))

    await expireOnRefresh()

    expect(draftKeys()).toEqual([])
    expect(navigations).toEqual(["/dashboard"])
  })

  it("讀草稿前發現換了帳號，不還原並清掉", async () => {
    await go(GUILD_A, REACTION_ROLE.path)
    storeDraft(REACTION_ROLE)
    markElsewhere("2")

    expect(consumeDraft(GUILD_A, REACTION_ROLE.form)).toBeNull()
    expect(draftKeys()).toEqual([])
  })

  it.each<[string, string | null]>([
    ["別的分頁登出", null],
    ["同一個帳號重新登入", "1"],
  ])("%s：不重新載入，輸入留著，請求照常送出，也不改標記", async (_, marked) => {
    await go(GUILD_A, REACTION_ROLE.path)
    await click("新增")
    await type("寫到一半")
    markElsewhere(null)
    await notifyStorage()
    markElsewhere(marked)
    await notifyStorage()
    requests = []

    await click("重新整理")

    expect(navigations).toEqual([])
    expect(requests).not.toEqual([])
    expect(meCount()).toBe(0)
    expect(contentField().value).toBe("寫到一半")
    expect(localStorage.getItem(MARKER_KEY)).toBe(marked)
  })

  it("重新載入後以新帳號打開，不再重新載入；舊標記改成目前帳號", async () => {
    await openThenMark("2")
    await notifyStorage()
    closePage()
    me = loggedIn("2")
    await go(GUILD_A, REACTION_ROLE.path)
    await notifyStorage()
    closePage()
    me = loggedIn("3")
    await go(GUILD_A, REACTION_ROLE.path)
    await notifyStorage()

    expect(navigations).toEqual(["/dashboard"])
    expect(localStorage.getItem(MARKER_KEY)).toBe("3")
  })

  it.each<[string, () => void]>([
    [
      "完全不能用",
      () =>
        vi.stubGlobal("localStorage", {
          getItem: () => {
            throw new DOMException("denied", "SecurityError")
          },
          setItem: () => {
            throw new DOMException("denied", "SecurityError")
          },
        }),
    ],
    [
      "寫不進去、留著別的帳號的舊標記",
      () =>
        vi.stubGlobal("localStorage", {
          getItem: () => "9",
          setItem: () => {
            throw new DOMException("full", "QuotaExceededError")
          },
        }),
    ],
  ])("localStorage %s：頁面照常可用、不重新載入，仍靠回到分頁核實", async (_, breakStorage) => {
    breakStorage()
    storeDraft(REACTION_ROLE)
    await go(GUILD_B, REACTION_ROLE.path)
    await click("重新整理")
    await notifyStorage()
    expect(navigations).toEqual([])
    expect(buttons().map((b) => b.textContent)).toContain("新增")

    await switchElsewhere(loggedIn("2"))

    expect(draftKeys()).toEqual([])
    expect(navigations).toEqual(["/dashboard"])
  })
})
