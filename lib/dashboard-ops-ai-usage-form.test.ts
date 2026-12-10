import { describe, expect, it } from "vitest"
import { memberLabel, parseConfigValue } from "./dashboard-ops-ai-usage"

describe("parseConfigValue", () => {
  it("接受 1～2147483647 的整數，容許前後空白", () => {
    expect(parseConfigValue("1")).toBe(1)
    expect(parseConfigValue(" 490 ")).toBe(490)
    expect(parseConfigValue("2147483647")).toBe(2147483647)
  })

  it("拒絕 0、負數、小數、超過上限、空字串與非數字", () => {
    for (const input of ["0", "-1", "1.5", "2147483648", "", "abc", "1e3"]) {
      expect(parseConfigValue(input)).toBeNull()
    }
  })
})

describe("memberLabel", () => {
  it("user_id 為 0 是主動插話；沒有名稱時顯示 ID", () => {
    expect(memberLabel({ user_id: "0", name: null })).toBe("主動插話")
    expect(memberLabel({ user_id: "42", name: null })).toBe("42")
    expect(memberLabel({ user_id: "42", name: "一號" })).toBe("一號")
  })
})
