import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DRAFT_PREFIX, dashboardFetch, redirectToLogin, setDashboardHooks, setDashboardUserId } from "./dashboard-api"
import { consumeDraft, createDraftHooks, registerDraft, type DraftForm } from "./dashboard-draft"

const GUILD = "111"
const OTHER_GUILD = "222"

let unregister: Array<() => void> = []

function register(form: DraftForm, mode: "create" | "edit", state: unknown) {
  unregister.push(registerDraft(GUILD, form, mode, () => state))
}

beforeEach(() => {
  sessionStorage.clear()
})

afterEach(() => {
  unregister.forEach((fn) => fn())
  unregister = []
  setDashboardHooks({})
  setDashboardUserId(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("表單暫存", () => {
  it("導向登入前存下已註冊的表單，同一個帳號回來時取得並刪除", async () => {
    const hooks = createDraftHooks("u1")
    register("channel-notify", "edit", { channel: "5", message: "hi" })
    register("community-notify", "create", { step: 2 })

    hooks.beforeLoginRedirect?.()

    expect(consumeDraft(GUILD, "channel-notify")).toEqual({ mode: "edit", state: { channel: "5", message: "hi" } })
    expect(consumeDraft(GUILD, "community-notify")).toEqual({ mode: "create", state: { step: 2 } })
    // 取出後即刪除
    expect(consumeDraft(GUILD, "channel-notify")).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })

  it("wrapper 的 redirectToLogin 會先存下暫存", () => {
    setDashboardHooks(createDraftHooks("u1"))
    setDashboardUserId("u1")
    register("channel-notify", "edit", { a: 1 })
    // jsdom 不支援導向，會對 console.error 報 not implemented
    vi.spyOn(console, "error").mockImplementation(() => {})

    void redirectToLogin()

    expect(consumeDraft(GUILD, "channel-notify")).toEqual({ mode: "edit", state: { a: 1 } })
  })

  it("別的伺服器取不到同一個表單的暫存，原伺服器的那份還在", () => {
    const hooks = createDraftHooks("u1")
    register("channel-notify", "edit", { a: 1 })
    hooks.beforeLoginRedirect?.()

    expect(consumeDraft(OTHER_GUILD, "channel-notify")).toBeNull()
    expect(consumeDraft(GUILD, "channel-notify")?.state).toEqual({ a: 1 })
  })

  it("沒有伺服器資訊的舊格式暫存不還原，清除時一併刪掉", () => {
    const hooks = createDraftHooks("u1")
    const old = { userId: "u1", entryKey: "channel-notify", mode: "edit", state: { a: 1 } }
    sessionStorage.setItem(`${DRAFT_PREFIX}:channel-notify`, JSON.stringify(old))

    expect(consumeDraft(GUILD, "channel-notify")).toBeNull()
    hooks.onNoPermission?.(null)
    expect(sessionStorage.length).toBe(0)
  })

  it("不同帳號回來時取不到", () => {
    createDraftHooks("u1").beforeLoginRedirect?.()
    register("channel-notify", "edit", { a: 1 })
    createDraftHooks("u1").beforeLoginRedirect?.()

    createDraftHooks("u2")
    expect(consumeDraft(GUILD, "channel-notify")).toBeNull()
    // 不同帳號時也一併清掉，不會留給之後的帳號
    expect(sessionStorage.length).toBe(0)
  })

  it("收到 no_permission 時暫存被清掉", () => {
    const hooks = createDraftHooks("u1")
    register("channel-notify", "edit", { a: 1 })
    hooks.beforeLoginRedirect?.()
    expect(sessionStorage.length).toBe(1)

    hooks.onNoPermission?.(GUILD)

    expect(consumeDraft(GUILD, "channel-notify")).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })

  describe("請求收到 no_permission", () => {
    async function denied(path: string) {
      const hooks = createDraftHooks("u1")
      setDashboardHooks(hooks)
      register("channel-notify", "edit", { v: "a" })
      unregister.push(registerDraft(OTHER_GUILD, "channel-notify", "edit", () => ({ v: "b" })))
      unregister.push(registerDraft(OTHER_GUILD, "tickets:form", "edit", () => ({ v: "b" })))
      hooks.beforeLoginRedirect?.()
      vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "no_permission" }, { status: 403 })))
      vi.stubGlobal("alert", vi.fn())
      // jsdom 不支援導向，會對 console.error 報 not implemented
      vi.spyOn(console, "error").mockImplementation(() => {})

      void dashboardFetch(path)
      await vi.waitFor(() => expect(window.alert).toHaveBeenCalled())
    }

    it.each([
      `/dashboard/guilds/${OTHER_GUILD}/dynamic-voice`,
      `/dashboard/guilds/${OTHER_GUILD}?x=1`,
      `/dashboard/personal/voice-ranking/${OTHER_GUILD}?days=7`,
    ])("%s 只清掉那個伺服器的暫存", async (path) => {
      await denied(path)

      expect(consumeDraft(GUILD, "channel-notify")?.state).toEqual({ v: "a" })
      expect(consumeDraft(OTHER_GUILD, "channel-notify")).toBeNull()
      expect(consumeDraft(OTHER_GUILD, "tickets:form")).toBeNull()
      expect(sessionStorage.length).toBe(0)
    })

    it.each(["/dashboard/guilds", "/dashboard/me"])("%s 不屬於任何伺服器，全部清掉", async (path) => {
      await denied(path)

      expect(sessionStorage.length).toBe(0)
    })
  })

  it("取消註冊的表單不會被存下", () => {
    const hooks = createDraftHooks("u1")
    const off = registerDraft(GUILD, "channel-notify", "edit", () => ({ a: 1 }))
    off()

    hooks.beforeLoginRedirect?.()

    expect(consumeDraft(GUILD, "channel-notify")).toBeNull()
  })

  it("重新註冊同一筆後，舊的取消註冊不影響新的", () => {
    const hooks = createDraftHooks("u1")
    const offOld = registerDraft(GUILD, "channel-notify", "edit", () => ({ v: "old" }))
    register("channel-notify", "edit", { v: "new" })
    offOld()

    hooks.beforeLoginRedirect?.()

    expect(consumeDraft(GUILD, "channel-notify")?.state).toEqual({ v: "new" })
  })

  it("getState 拋錯不影響其他表單", () => {
    const hooks = createDraftHooks("u1")
    unregister.push(
      registerDraft(GUILD, "channel-notify", "edit", () => {
        throw new Error("boom")
      }),
    )
    register("community-notify", "edit", { ok: true })

    hooks.beforeLoginRedirect?.()

    expect(consumeDraft(GUILD, "channel-notify")).toBeNull()
    expect(consumeDraft(GUILD, "community-notify")?.state).toEqual({ ok: true })
  })

  it("內容損壞時回 null", () => {
    const hooks = createDraftHooks("u1")
    register("channel-notify", "edit", { a: 1 })
    hooks.beforeLoginRedirect?.()
    sessionStorage.setItem(sessionStorage.key(0)!, "not json")
    expect(consumeDraft(GUILD, "channel-notify")).toBeNull()
  })
})
