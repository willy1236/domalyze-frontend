import { describe, expect, it } from "vitest"
import { buildPunishRequest, draftForKind, isUserId, memberErrorText, punishErrorText, punishResultLines, splitSeconds, toSeconds, validatePunish, type PunishDraft, type PunishResponse, removeErrorText } from "./dashboard-warnings"

describe("isUserId", () => {
  it("只接受純數字的 ID", () => {
    expect(isUserId("123456789012345678")).toBe(true)
    expect(isUserId(" 123456789012345678 ")).toBe(true)
    expect(isUserId("小明")).toBe(false)
    expect(isUserId("12345")).toBe(false)
  })
})

describe("memberErrorText", () => {
  it("not_member 有專屬提示，其餘用通用說明", () => {
    expect(memberErrorText("not_member")).toContain("不在這個伺服器")
    expect(memberErrorText(null)).toBe("無法載入紀錄，請稍後再試。")
  })
})

const draft = (over: Partial<PunishDraft> = {}): PunishDraft => ({
  kind: "warning",
  userId: "8002",
  reason: "吵架",
  crossGuild: false,
  durationSeconds: 600,
  deleteMessageSeconds: 0,
  announceChannelId: "",
  ...over,
})

describe("validatePunish", () => {
  it("沒選對象、選到自己", () => {
    expect(validatePunish(draft({ userId: null }), "1").user).toBeDefined()
    expect(validatePunish(draft({ userId: "1" }), "1").user).toBe("不能對自己執行")
  })
})

describe("buildPunishRequest", () => {
  it("警告只帶共通欄位並去掉原因前後空白", () => {
    expect(buildPunishRequest(draft({ reason: " 吵架 ", crossGuild: true }))).toEqual({
      kind: "warning",
      user_id: "8002",
      reason: "吵架",
      cross_guild: true,
    })
  })
  it("禁言帶時長與刪訊息秒數（0 不送）", () => {
    expect(buildPunishRequest(draft({ kind: "timeout", durationSeconds: 3600 })).delete_message_seconds).toBeUndefined()
    const body = buildPunishRequest(draft({ kind: "timeout", durationSeconds: 3600, deleteMessageSeconds: 86400 }))
    expect(body.duration_seconds).toBe(3600)
    expect(body.delete_message_seconds).toBe(86400)
  })
  it("警告與踢出不帶時長與刪訊息秒數", () => {
    const body = buildPunishRequest(draft({ kind: "kick", durationSeconds: 3600, deleteMessageSeconds: 86400 }))
    expect(body.duration_seconds).toBeUndefined()
    expect(body.delete_message_seconds).toBeUndefined()
  })
  it("有選公告頻道才帶", () => {
    expect(buildPunishRequest(draft()).announce_channel_id).toBeUndefined()
    expect(buildPunishRequest(draft({ announceChannelId: "700" })).announce_channel_id).toBe("700")
  })
})

describe("punishErrorText", () => {
  it("已知錯誤碼與欄位原因", () => {
    expect(punishErrorText("not_member")).toContain("伺服器內")
    expect(punishErrorText("user_not_found")).toContain("找不到")
    expect(punishErrorText("invalid_request", [{ path: "reason", reason: "必須填寫原因" }])).toBe("必須填寫原因")
    expect(punishErrorText("invalid_request")).toBe("送出失敗，請稍後再試。")
    expect(punishErrorText(null)).toBe("送出失敗，請稍後再試。")
  })
})

describe("punishResultLines", () => {
  const ok = (over: Partial<PunishResponse["result"]> = {}, announce: string | null = null): PunishResponse => ({
    result: { ok: true, error: null, warning_id: 12, already: false, deleted_summary: null, auto_timeout: null, ...over },
    announce_error: announce,
  })
  it("失敗顯示原因，沒有紀錄", () => {
    const res = punishResultLines("kick", ok({ ok: false, error: "機器人權限不足，或對象的位階高於機器人", warning_id: null }))
    expect(res).toEqual({ ok: false, lines: ["機器人權限不足，或對象的位階高於機器人"] })
  })
  it("已被停權視為成功並說明沒有新紀錄", () => {
    const res = punishResultLines("ban", ok({ already: true, warning_id: null }))
    expect(res.ok).toBe(true)
    expect(res.lines[0]).toContain("已經被停權")
  })
  it("公告失敗仍是成功，附上原因", () => {
    const res = punishResultLines("warning", ok({}, "頻道不存在"))
    expect(res.ok).toBe(true)
    expect(res.lines.at(-1)).toBe("紀錄已寫入，但公告失敗：頻道不存在")
  })
  it("自動禁言已執行但紀錄沒寫入時帶出原因", () => {
    expect(
      punishResultLines("warning", ok({ auto_timeout: { ok: true, duration_seconds: 600, error: "動作已執行，但紀錄寫入失敗" } })).lines[1],
    ).toBe("自動禁言：已禁言 10 分鐘。注意：動作已執行，但紀錄寫入失敗。")
  })

  it("自動禁言的結果與失敗原因", () => {
    expect(punishResultLines("warning", ok({ auto_timeout: { ok: true, duration_seconds: 3600, error: null } })).lines[1]).toBe(
      "自動禁言：已禁言 1 小時。",
    )
    expect(punishResultLines("warning", ok({ auto_timeout: { ok: false, duration_seconds: null, error: "權限不足" } })).lines[1]).toBe(
      "自動禁言失敗：權限不足",
    )
  })
  it("動作已執行但紀錄寫入失敗時照實說明", () => {
    const res = punishResultLines("kick", ok({ warning_id: null, error: "動作已執行，但紀錄寫入失敗" }))
    expect(res.lines[0]).toBe("動作已執行，但紀錄寫入失敗。")
  })
})

describe("W-03 移除紀錄", () => {

  it("removeErrorText 對已知錯誤碼給說明，其餘給通用文字", () => {
    expect(removeErrorText("not_this_guild")).toContain("不是這個伺服器")
    expect(removeErrorText("no_permission")).toContain("權限")
    expect(removeErrorText(null)).toContain("稍後")
  })
})

describe("toSeconds", () => {
  it("數字加單位", () => {
    expect(toSeconds("90", 1)).toBe(90)
    expect(toSeconds("2", 3600)).toBe(7200)
    expect(toSeconds(" 1.5 ", 60)).toBe(90)
  })
  it("空白或非數字回 NaN", () => {
    expect(toSeconds("", 60)).toBeNaN()
    expect(toSeconds("  ", 60)).toBeNaN()
    expect(toSeconds("abc", 60)).toBeNaN()
  })
})

describe("splitSeconds", () => {
  it("取能整除的最大單位", () => {
    expect(splitSeconds(1234)).toEqual({ amount: "1234", unit: 1 })
    expect(splitSeconds(90)).toEqual({ amount: "90", unit: 1 })
    expect(splitSeconds(120)).toEqual({ amount: "2", unit: 60 })
    expect(splitSeconds(7200)).toEqual({ amount: "2", unit: 3600 })
    expect(splitSeconds(172800)).toEqual({ amount: "2", unit: 86400 })
  })
  it("NaN 留空", () => {
    expect(splitSeconds(NaN)).toEqual({ amount: "", unit: 60 })
  })
})

describe("draftForKind", () => {
  it("切到停權時，禁言留下的自訂刪訊息值與 NaN 退回 0", () => {
    expect(draftForKind(draft({ kind: "timeout", deleteMessageSeconds: 1234 }), "ban").deleteMessageSeconds).toBe(0)
    expect(draftForKind(draft({ kind: "timeout", deleteMessageSeconds: NaN }), "ban").deleteMessageSeconds).toBe(0)
  })
  it("預設組內的值保留，其他欄位與禁言的自訂值原樣保留", () => {
    const d = draft({ kind: "timeout", deleteMessageSeconds: 86400, durationSeconds: 90 })
    expect(draftForKind(d, "ban")).toEqual({ ...d, kind: "ban" })
    expect(draftForKind(draft({ deleteMessageSeconds: 1234, durationSeconds: 90 }), "kick")).toMatchObject({
      deleteMessageSeconds: 1234,
      durationSeconds: 90,
    })
  })
})
