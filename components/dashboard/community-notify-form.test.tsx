// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"
import { CommunityNotifyForm, newCommunityDraft } from "./community-notify-form"

it("Twitter 查詢缺少憑證時在帳號欄旁顯示未設定提示", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const alert = vi.spyOn(window, "alert").mockImplementation(() => {})
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith("/community-notifies/resolve")) {
      return Response.json({ error: "feature_not_configured" }, { status: 503 })
    }
    return Response.json({ channels: [], roles: [] })
  })
  vi.stubGlobal("fetch", fetch)
  const container = document.createElement("div")
  const root = createRoot(container)
  try {
    await act(async () => {
      root.render(
        <CommunityNotifyForm
          guildId="1"
          items={[]}
          initial={{ ...newCommunityDraft("twitter"), input: "example" }}
          onClose={vi.fn()}
          onChanged={vi.fn()}
        />,
      )
    })
    const lookup = [...container.querySelectorAll("button")].find((button) => button.textContent === "查詢")
    expect(lookup).toBeDefined()
    await act(async () => lookup!.click())

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/community-notifies\/resolve$/),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ platform: "twitter", input: "example" }) }),
    )
    expect(container.querySelector("#community-input")?.parentElement?.parentElement?.textContent).toContain("此功能未設定")
    expect(alert).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    alert.mockRestore()
    vi.unstubAllGlobals()
  }
})
