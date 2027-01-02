import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { ChannelHealth } from "@/lib/dashboard-channel-health"

vi.mock("./channel-access-guard", () => ({ useReloadChannel: () => async () => {} }))

import { ChannelStatus } from "./channel-status"

describe("ChannelStatus 已停權", () => {
  const banned = renderToStaticMarkup(<ChannelStatus state="banned" channelId="777" role="owner" />)
  it("沒有啟用、重新啟用、停用與修復的按鈕", () => {
    for (const text of ["啟用星羽", "重新啟用", "停用星羽", "修復"]) expect(banned).not.toContain(text)
  })
  it("health 是 banned 時也一樣（state 與判定不同步時以停權為準）", () => {
    const health: ChannelHealth = { state: "banned", issues: [], paused_features: [] }
    const html = renderToStaticMarkup(<ChannelStatus state="disabled" channelId="777" health={health} role="owner" />)
    expect(html).toContain("此頻道已被停權")
    expect(html).not.toContain("重新啟用")
  })
})

describe("ChannelStatus 的權限問題", () => {
  const render = (health: ChannelHealth) =>
    renderToStaticMarkup(<ChannelStatus state="enabled" channelId="777" health={health} role="owner" />)
  const partial = (issues: ChannelHealth["issues"], paused: ChannelHealth["paused_features"]): ChannelHealth => ({
    state: "partial",
    issues,
    paused_features: paused,
  })

  it("bot 不是 mod：列出問題、暫停的功能與修復按鈕", () => {
    const html = render(partial(["not_mod"], ["follow_response", "follow_forward"]))
    expect(html).toContain("星羽部分暫停")
    expect(html).toContain("bot 不是 mod")
    expect(html).toContain("追隨回應、追隨轉發")
    expect(html).toContain("修復")
    expect(html).toContain("停用星羽")
  })
})

describe("ChannelStatus 的 mod", () => {
  it("看得到問題與暫停的功能，沒有修復與停用", () => {
    const health: ChannelHealth = { state: "partial", issues: ["not_mod"], paused_features: ["follow_response"] }
    const html = renderToStaticMarkup(<ChannelStatus state="enabled" channelId="777" health={health} role="mod" />)
    expect(html).toContain("bot 不是 mod")
    expect(html).toContain("暫停中的功能")
    expect(html).toContain("要由實況主按「修復」處理")
    expect(html).not.toContain(">修復</a>")
    expect(html).not.toContain("停用星羽")
  })
  it("未啟用與已停用時沒有啟用的按鈕", () => {
    for (const state of ["inactive", "disabled"] as const) {
      const html = renderToStaticMarkup(<ChannelStatus state={state} channelId="777" role="mod" />)
      expect(html).not.toContain("啟用星羽")
      expect(html).not.toContain("重新啟用")
    }
  })
})
