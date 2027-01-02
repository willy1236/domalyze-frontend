import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { PublicSettingsView } from "@/components/dashboard/personal/public-settings"
import type { PublicProfile } from "@/lib/dashboard-public"
import { PublicProfileView } from "./public-profile"

const profile = (over: Partial<PublicProfile> = {}): PublicProfile => ({ username: "willy", sections: [], discords: [], playlists: null, ...over })

describe("PublicProfileView", () => {
  it("沒有勾選區塊時只有代號與沒有公開的內容", () => {
    const out = renderToStaticMarkup(<PublicProfileView profile={profile()} />)
    expect(out).toContain("willy")
    expect(out).toContain("沒有公開的內容")
    expect(out).not.toContain("<section")
  })

  it("只顯示被勾選的區塊", () => {
    const out = renderToStaticMarkup(
      <PublicProfileView profile={profile({ sections: ["points"], discords: [{ label: "帳號一", points: { stardust: 1, point: 2, rcoin: 3 } }] })} />,
    )
    expect(out).toContain("積分")
    expect(out).toContain("帳號一")
    expect(out).not.toContain("沒有公開的內容")
    expect(out).not.toContain("語音時數")
  })
})

describe("PublicSettingsView", () => {
  const settings = { available: true as const, enabled: true, sections: ["points" as const], username: "willy" }
  const render = (s: Parameters<typeof PublicSettingsView>[0]["settings"] = settings) => renderToStaticMarkup(<PublicSettingsView settings={s} origin="https://x.test" busy={false} error={null} onChange={() => {}} />)

  it("警告、雲端資料夾共用與 NetBird 沒有選項", () => {
    const out = render()
    expect(out).toContain("不會公開")
    expect(out).not.toMatch(/<span[^>]*>警告/)
  })

  it("代號暫時無法載入時不顯示公開網址", () => {
    const out = render({ available: true, enabled: true, sections: [], username: null })
    expect(out).toContain("代號暫時無法載入")
    expect(out).not.toContain("/u/")
  })
})
