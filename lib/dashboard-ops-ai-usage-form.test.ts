import { describe, expect, it } from "vitest"
import { parseConfigValue } from "./dashboard-ops-ai-usage"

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
