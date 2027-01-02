import { describe, expect, it } from "vitest"
import { NAV_ITEMS, canAccess, firstSection, visibleNavItems, type NavItemDef, type SectionInfo } from "./dashboard-sections"

const allReady: NavItemDef[] = NAV_ITEMS.map((i) => ({ ...i, ready: true }))

const banOnly: SectionInfo[] = [{ key: "warnings", actions: ["view", "remove", "ban"] }]
const rolesOnly: SectionInfo[] = [
  { key: "reaction_roles", actions: ["view"] },
  { key: "warnings", actions: ["view"] },
]
const manageChannels: SectionInfo[] = [
  { key: "notify", actions: ["view"] },
  { key: "dynamic_voice", actions: ["view"] },
  { key: "tickets", actions: ["view"] },
  { key: "warnings", actions: ["view"] },
]

describe("canAccess", () => {
  it("要求區塊與動作都有", () => {
    expect(canAccess(banOnly, "warnings")).toBe(true)
    expect(canAccess(banOnly, "warnings", "ban")).toBe(true)
    expect(canAccess(banOnly, "warnings", "kick")).toBe(false)
    expect(canAccess(banOnly, "notify")).toBe(false)
  })
})

describe("visibleNavItems", () => {
  it("只有 Ban：側欄只有警告", () => {
    expect(visibleNavItems(banOnly).map((i) => i.key)).toEqual(["warnings"])
  })

  it("ready 為 false 的區塊即使有權限也不顯示", () => {
    const items = NAV_ITEMS.map((i) => (i.key === "warnings" ? { ...i, ready: false } : i))
    expect(visibleNavItems(manageChannels, items).map((i) => i.key)).toEqual(["notify", "dynamic_voice", "tickets"])
  })
})

describe("firstSection", () => {
  it("有 Manage Channels 停在通知", () => {
    expect(firstSection(manageChannels)?.key).toBe("notify")
  })

  it("只有 Manage Roles 停在反應身分組", () => {
    expect(firstSection(rolesOnly, allReady)?.key).toBe("reaction_roles")
  })

  it("只有 Ban 停在警告", () => {
    expect(firstSection(banOnly)?.key).toBe("warnings")
  })

  it("權限只涵蓋尚未完成的區塊時回 null", () => {
    const items = NAV_ITEMS.map((i) => (i.key === "tickets" ? { ...i, ready: false } : i))
    expect(firstSection([{ key: "tickets", actions: ["view"] }], items)).toBeNull()
  })

  it("沒有任何區塊回 null", () => {
    expect(firstSection([], allReady)).toBeNull()
  })
})
