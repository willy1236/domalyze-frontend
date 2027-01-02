import { describe, expect, it } from "vitest"
import { actionErrorText, actionResultText } from "./dashboard-giveaways"

describe("actionErrorText", () => {
  it("已知錯誤碼有對應說明，其餘用通用說明", () => {
    expect(actionErrorText("giveaway_not_ended")).toContain("尚未結束")
    expect(actionErrorText("unknown")).toBe("操作失敗，請稍後再試。")
    expect(actionErrorText(null)).toBe("操作失敗，請稍後再試。")
  })
})

describe("actionResultText", () => {
  it("沒有公告時附原因", () => {
    const text = actionResultText("end", {
      status: "ok",
      announce_failure: "channel_missing",
      announce_failure_text: "原頻道已不存在，沒有發出公告",
      no_replacement: false,
    })
    expect(text).toBe("已提前結束並開獎。但原頻道已不存在，沒有發出公告。")
  })
})
