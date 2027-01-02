import { describe, expect, it } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import { blankButton, buttonProblems, dangerNotice, formButtonsFromDetail, messageInvalidReason, originalOf, parseSaveProblem, previewButtons, roleOptionState, splitFieldErrors, toRequestButtons, type DetailButton, type FormButton, type ReactionRoleButton, type ReactionRoleDetail, type ReactionRoleMessage, type RoleOption } from "./dashboard-reaction-roles"

const button = (over: Partial<ReactionRoleButton> = {}): ReactionRoleButton => ({
  role: { id: "1", name: "活動", invalid: false },
  title: "活動",
  emoji: null,
  emoji_invalid: false,
  style: 1,
  ...over,
})

const message = (over: Partial<ReactionRoleMessage> = {}): ReactionRoleMessage => ({
  message_id: "9",
  channel: { id: "5", name: "身分組", invalid: false },
  invalid: false,
  summary: "內容",
  jump_url: "https://discord.com/channels/1/5/9",
  buttons: [],
  permission_issues: [],
  ...over,
})

describe("messageInvalidReason", () => {
  it("正常訊息沒有失效原因", () => {
    expect(messageInvalidReason(message())).toBeNull()
  })
  it("訊息被刪", () => {
    expect(messageInvalidReason(message({ invalid: true }))).toBe("訊息已被刪除")
  })
  it("頻道被刪時只講頻道", () => {
    expect(
      messageInvalidReason(message({ invalid: true, channel: { id: "5", name: null, invalid: true } })),
    ).toBe("頻道已被刪除")
  })
})

describe("buttonProblems", () => {
  it("正常按鈕沒有問題", () => {
    expect(buttonProblems(button())).toEqual([])
  })
  it("身分組已刪除", () => {
    expect(buttonProblems(button({ role: { id: "1", name: null, invalid: true } }))).toEqual(["身分組已被刪除"])
  })
  it("身分組還在但不能發放", () => {
    const [p] = buttonProblems(button({ role: { id: "1", name: "管理", invalid: true } }))
    expect(p).toContain("無法發放")
  })
  it("emoji 失效", () => {
    expect(buttonProblems(button({ emoji_invalid: true }))).toEqual(["自訂 emoji 已不存在"])
  })
  it("兩個問題都列出", () => {
    expect(
      buttonProblems(button({ role: { id: "1", name: null, invalid: true }, emoji_invalid: true })),
    ).toHaveLength(2)
  })
})

// ====== R-02 ======
const fb = (over: Partial<FormButton> = {}): FormButton => ({
  key: "k",
  role_id: "1",
  title: "活動",
  emoji: null,
  style: 1,
  locked: false,
  ...over,
})

const role = (over: Partial<RoleOption> = {}): RoleOption => ({
  id: "1",
  name: "活動",
  color: 0,
  disabled_reason: null,
  dangerous: false,
  dangerous_permissions: [],
  ...over,
})

describe("roleOptionState", () => {
  const a = fb({ key: "a", role_id: "1" })
  const b = fb({ key: "b", role_id: null })

  it("已被其他按鈕選走就停用，自己目前選的永遠可選", () => {
    expect(roleOptionState(role({ id: "1" }), b, [a, b])).toEqual({ disabled: true, reason: "已用於這則訊息的其他按鈕" })
    expect(roleOptionState(role({ id: "1" }), a, [a, b])).toEqual({ disabled: false, reason: null })
  })

  it("既有按鈕目前的身分組即使有停用原因（位階過高）仍保持可見可選", () => {
    expect(roleOptionState(role({ id: "1", disabled_reason: "位階太高" }), a, [a])).toEqual({ disabled: false, reason: null })
  })
})

describe("dangerNotice", () => {
  it("沒有危險權限或找不到身分組回 null", () => {
    expect(dangerNotice(role())).toBeNull()
    expect(dangerNotice(undefined)).toBeNull()
  })
})

describe("按鈕的轉換", () => {
  const detailButton = (over: Partial<DetailButton> = {}): DetailButton => ({
    role_id: "1",
    role: { id: "1", name: "活動", invalid: false },
    title: "活動",
    emoji: "🎉",
    emoji_invalid: false,
    style: null,
    locked: false,
    locked_reason: null,
    ...over,
  })
  const detail: ReactionRoleDetail = {
    message_id: "9",
    channel: { id: "5", name: "x", invalid: false },
    content: { content: "x", embed: null },
    content_json: "json",
    content_locked: null,
    buttons: [detailButton(), detailButton({ role_id: "2", title: "高", locked: true, style: 3, emoji: null })],
  }

  it("originalOf 保留後端給的原值（style 可為 null）", () => {
    expect(originalOf(detail)).toEqual({
      content_json: "json",
      buttons: [
        { role_id: "1", title: "活動", emoji: "🎉", style: null },
        { role_id: "2", title: "高", emoji: null, style: 3 },
      ],
    })
  })

  it("formButtonsFromDetail：style 預設主要、帶入 locked、每顆有不同的 key", () => {
    const [a, b] = formButtonsFromDetail(detail.buttons)
    expect(a.style).toBe(1)
    expect(b).toMatchObject({ role_id: "2", style: 3, locked: true })
    expect(a.key).not.toBe(b.key)
  })

  it("toRequestButtons：標題去頭尾空白，未選身分組送空字串", () => {
    expect(toRequestButtons([fb({ title: " 活動 " }), blankButton()])).toEqual([
      { role_id: "1", title: "活動", emoji: null, style: 1 },
      { role_id: "", title: "", emoji: null, style: 1 },
    ])
  })

  it("previewButtons：樣式對應、空標題給占位文字、自訂 emoji 顯示名稱", () => {
    expect(previewButtons([fb({ style: 4, emoji: "<:ok:7>" }), fb({ title: "", style: 2 })])).toEqual([
      { label: "活動", emoji: ":ok:", style: "danger" },
      { label: "（未命名）", emoji: null, style: "secondary" },
    ])
  })
})

describe("parseSaveProblem", () => {
  const err = (status: number, body: Record<string, unknown>) => new DashboardApiError(status, String(body.error), body, false)

  it("409 conflict：最新版本，已刪除時 latest 為 null", () => {
    const latest = { message_id: "9" }
    expect(parseSaveProblem(err(409, { error: "conflict", deleted: false, current: latest }))).toEqual({ kind: "conflict", latest })
    expect(parseSaveProblem(err(409, { error: "conflict", deleted: true, current: null }))).toEqual({ kind: "conflict", latest: null })
  })

  it("400 invalid_request 與 locked_button 帶欄位", () => {
    const fields = [{ path: "buttons.0.role_id", reason: "不行" }]
    expect(parseSaveProblem(err(400, { error: "invalid_request", fields }))).toEqual({ kind: "invalid", fields })
    expect(parseSaveProblem(err(400, { error: "locked_button", fields }))).toEqual({ kind: "locked_button", fields })
    expect(parseSaveProblem(err(400, { error: "invalid_request" }))).toBeNull()
  })

  it("content_locked、bot_missing_permission、discord_error、save_failed、message_not_found", () => {
    expect(parseSaveProblem(err(400, { error: "content_locked", reason: "multiple_embeds" }))).toMatchObject({
      kind: "content_locked",
      text: expect.stringContaining("兩個以上的 embed"),
    })
    expect(
      parseSaveProblem(err(400, { error: "bot_missing_permission", fields: [{ path: "channel_id", reason: "缺少 Send Messages" }] })),
    ).toEqual({ kind: "bot_missing_permission", text: "缺少 Send Messages" })
    expect(parseSaveProblem(err(502, { error: "discord_error", message: "boom" }))).toEqual({ kind: "discord_error", text: "boom" })
    expect(parseSaveProblem(err(500, { error: "save_failed" }))).toEqual({ kind: "save_failed" })
    expect(parseSaveProblem(err(404, { error: "message_not_found" }))).toEqual({ kind: "message_not_found" })
  })

  it("未知錯誤與非 API 錯誤回 null", () => {
    expect(parseSaveProblem(err(500, { error: "weird" }))).toBeNull()
    expect(parseSaveProblem(new Error("x"))).toBeNull()
  })
})

describe("splitFieldErrors", () => {
  it("buttons.N.* 對應到第 N 顆按鈕的 key，其他留在訊息欄位", () => {
    const buttons = [fb({ key: "a" }), fb({ key: "b" })]
    expect(
      splitFieldErrors(
        [
          { path: "buttons.1.role_id", reason: "不行" },
          { path: "buttons", reason: "至少要有一顆按鈕" },
          { path: "content", reason: "太長" },
          { path: "buttons.9.title", reason: "不存在的按鈕" },
        ],
        buttons,
      ),
    ).toEqual({ message: [{ path: "content", reason: "太長" }], buttons: { b: "不行", _: "至少要有一顆按鈕" } })
  })
})
