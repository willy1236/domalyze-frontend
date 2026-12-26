import { act, type ComponentType } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DRAFT_PREFIX, setDashboardHooks, setDashboardUserId } from "@/lib/dashboard-api"
import { createDraftHooks, registerDraft, type DraftForm } from "@/lib/dashboard-draft"
import type { MessageContent } from "@/lib/dashboard-message"
import type { ReactionRoleFormDraft } from "@/lib/dashboard-reaction-roles"
import type { LobbyFormDraft as TicketFormDraft } from "@/lib/dashboard-tickets"
import type { AutoTimeoutFormDraft } from "@/components/dashboard/auto-timeout-form"
import type { ChannelFormDraft } from "@/components/dashboard/channel-notify-form"
import { newCommunityDraft } from "@/components/dashboard/community-notify-form"
import type { LobbyFormDraft as VoiceFormDraft } from "@/components/dashboard/lobby-form"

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

let container: HTMLDivElement
let root: Root
/** 瀏覽器目前的登入帳號；在別的分頁登入會改變它，這個分頁不會知道 */
let account = "1"
let failing: string[] = []
let requests: string[] = []

const meCount = () => requests.filter((path) => path === "/dashboard/me").length
const draftKeys = () => Object.keys(sessionStorage).filter((key) => key.startsWith(DRAFT_PREFIX))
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
  await act(async () =>
    root.render(
      <DashboardLayout>
        <GuildLayout key={guildId}>
          <Page key={path} />
        </GuildLayout>
      </DashboardLayout>,
    ),
  )
  await flush()
}

/** 帳號 1 在伺服器 A 留下草稿 */
function leaveDraft({ form, state }: Case) {
  const hooks = createDraftHooks("1")
  const off = registerDraft(GUILD_A, form, "create", () => state)
  hooks.beforeLoginRedirect?.()
  off()
}

beforeEach(() => {
  sessionStorage.clear()
  account = "1"
  failing = []
  requests = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const path = url.replace(/^https?:\/\/[^/]+/, "").replace(/\?.*$/, "")
      requests.push(path)
      if (failing.some((suffix) => path.endsWith(suffix))) throw new TypeError("network error")
      if (path === "/dashboard/me")
        return Response.json({
          id: account,
          name: `使用者${account}`,
          avatar_url: null,
          discord: { id: account },
          twitch: null,
          account: null,
          login_method: "discord",
          has_channels: false,
          is_bot_owner: false,
        })
      const body = RESPONSES[path.replace(/^\/dashboard\/guilds\/\d+\//, "")]
      return body ? Response.json(body) : Response.json({ error: "not_found" }, { status: 404 })
    }),
  )
  vi.stubGlobal("alert", vi.fn())
  // jsdom 不支援導向，會對 console.error 報 not implemented
  vi.spyOn(console, "error").mockImplementation(() => {})
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  setDashboardHooks({})
  setDashboardUserId(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe.each(CASES)("$form 的草稿只還原給同一個登入帳號", (item) => {
  it("後台開著時換了帳號，換到留有草稿的伺服器看不到前一個帳號的內容", async () => {
    leaveDraft(item)
    await go(GUILD_B, item.path)
    account = "2"

    await go(GUILD_A, item.path)

    for (const text of item.shows) expect(screen()).not.toContain(text)
    expect(draftKeys()).toEqual([])
  })

  it("帳號沒變時照常還原，只多查一次登入帳號", async () => {
    leaveDraft(item)
    await go(GUILD_B, item.path)
    expect(meCount()).toBe(1)

    await go(GUILD_A, item.path)

    for (const text of item.shows) expect(screen()).toContain(text)
    expect(meCount()).toBe(2)
  })
})

it("同一個伺服器內切換區塊前換了帳號，看不到前一個帳號的內容", async () => {
  leaveDraft(REACTION_ROLE)
  await go(GUILD_A, "/voice")
  account = "2"

  await go(GUILD_A, REACTION_ROLE.path)

  for (const text of REACTION_ROLE.shows) expect(screen()).not.toContain(text)
  expect(draftKeys()).toEqual([])
})

it("表單因為資料載入失敗而晚出現，重試前換了帳號，看不到前一個帳號的內容", async () => {
  leaveDraft(CHANNEL_NOTIFY)
  failing = ["/notifies"]
  await go(GUILD_A, CHANNEL_NOTIFY.path)
  failing = []
  account = "2"

  await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === "重試")!.click())
  await flush()

  expect(screen()).not.toContain(TEXT)
  expect(draftKeys()).toEqual([])
})

it("沒有草稿的伺服器換頁不會多查登入帳號", async () => {
  leaveDraft(REACTION_ROLE)
  await go(GUILD_B, "/voice")
  await go(GUILD_B, "/reaction-roles")
  await go(GUILD_B, "")

  expect(meCount()).toBe(1)
})

it("查不到登入帳號時不還原也不刪草稿，頁面照常可用；之後查得到再還原", async () => {
  leaveDraft(REACTION_ROLE)
  await go(GUILD_B, REACTION_ROLE.path)
  failing = ["/dashboard/me"]

  await go(GUILD_A, REACTION_ROLE.path)

  expect(screen()).not.toContain(TEXT)
  expect([...container.querySelectorAll("button")].map((b) => b.textContent)).toContain("新增")
  expect(draftKeys()).toHaveLength(1)

  failing = []
  await go(GUILD_B, REACTION_ROLE.path)
  await go(GUILD_A, REACTION_ROLE.path)
  expect(screen()).toContain(TEXT)
})

it("前一頁核實過、這一頁查不到登入帳號時，不沿用前一頁的結果", async () => {
  leaveDraft(VOICE)
  leaveDraft(REACTION_ROLE)
  await go(GUILD_A, VOICE.path)
  expect(screen()).toContain(TEXT)
  account = "2"
  failing = ["/dashboard/me"]

  await go(GUILD_A, REACTION_ROLE.path)

  for (const text of REACTION_ROLE.shows) expect(screen()).not.toContain(text)
})
