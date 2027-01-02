import { describe, expect, it } from "vitest"
import { commonMembersPath, isLookupFailure, lookupFailureText, lookupPath } from "./dashboard-ops-discord"

describe("lookupPath", () => {
  it("只有 ID 時不帶頻道參數", () => {
    expect(lookupPath("123")).toBe("/dashboard/ops/discord/lookup?id=123")
  })
  it("查訊息時帶上頻道 ID", () => {
    expect(lookupPath("950000000000000222", "950000000000000555")).toBe("/dashboard/ops/discord/lookup?id=950000000000000222&channel_id=950000000000000555")
  })
})

describe("lookupFailureText", () => {
  it("依錯誤碼顯示訊息", () => {
    expect(lookupFailureText({ kind: "message", error: "channel_not_found" })).toBe("找不到這個頻道")
    expect(lookupFailureText({ kind: "message", error: "forbidden" })).toBe("沒有權限讀取這則訊息")
    expect(lookupFailureText({ kind: "user", error: "unavailable" })).toBe("暫時查不到，請稍後再試")
  })
  it("isLookupFailure 只認有 error 的項目", () => {
    expect(isLookupFailure({ kind: "user", error: "unavailable" })).toBe(true)
    expect(
      isLookupFailure({ kind: "channel", id: "1", name: "c", type: "text", category: null, guild: null, created_at: null }),
    ).toBe(false)
  })
})

describe("commonMembersPath", () => {
  it("省略 b 時交給後端用主伺服器", () => {
    expect(commonMembersPath("10")).toBe("/dashboard/ops/discord/common?a=10")
    expect(commonMembersPath("10", "11")).toBe("/dashboard/ops/discord/common?a=10&b=11")
  })
})
