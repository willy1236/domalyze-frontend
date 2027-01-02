// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { OpsAiGuilds } from "./ops-ai-guilds"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

/** 伺服器清單回 failure；封鎖清單照常回應 */
async function renderWithGuildsFailure(status: number, error: string) {
  vi.stubGlobal("alert", vi.fn())
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/blocks")) {
        const block = { user_id: "930000000000000201", name: null, note: "洗版", blocked_at: "2026-12-10T12:00:00+08:00" }
        return Response.json({ blocks: [block] })
      }
      return Response.json({ error }, { status })
    }),
  )
  await act(async () => root.render(<OpsAiGuilds />))
}

it("bot 未就緒時仍能看到並解除封鎖", async () => {
  await renderWithGuildsFailure(503, "bot_unavailable")

  expect(container.textContent).toContain("無法載入伺服器清單")
  expect(container.textContent).toContain("930000000000000201")
})

it("不是 bot owner 時不載入封鎖清單", async () => {
  await renderWithGuildsFailure(403, "not_bot_owner")

  expect(container.textContent).not.toContain("930000000000000201")
  expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/blocks"))).toBe(false)
})
