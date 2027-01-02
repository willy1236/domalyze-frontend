// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { DashboardUser } from "@/lib/dashboard-user"

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }))

import { DashboardHeader } from "./dashboard-header"

const user = (login_method: DashboardUser["login_method"], avatar_url: string | null): DashboardUser => ({
  id: "1",
  name: "星羽使用者",
  avatar_url,
  discord: { id: "1" },
  twitch: null,
  account: null,
  login_method,
  has_channels: false,
  is_bot_owner: false,
})

function accountLinks(login_method: DashboardUser["login_method"], avatar_url: string | null = "https://cdn.example/a.png") {
  const root = document.createElement("div")
  root.innerHTML = renderToStaticMarkup(<DashboardHeader user={user(login_method, avatar_url)} />)
  return [...root.querySelectorAll('a[href^="https://"]')]
}

describe("頁首的帳號連結", () => {
  it.each([
    ["有頭像", "https://cdn.example/a.png"],
    ["沒有頭像", null],
  ])("析域登入（%s）：頭像與名稱是同一個連結，在同一分頁開啟析域帳號頁", (_, avatar) => {
    const links = accountLinks("domalyze", avatar)
    expect(links).toHaveLength(1)
    const [link] = links
    expect(link.getAttribute("href")).toBe("https://auth.domalyze.net/account")
    expect(link.hasAttribute("target")).toBe(false)
    expect(link.getAttribute("aria-label")).toBe("星羽使用者：管理析域帳號")
    expect(link.textContent).toContain("星羽使用者")
    expect(link.querySelector(avatar ? "img" : "span[aria-hidden]")).not.toBeNull()
  })

  it.each(["discord", "twitch"] as const)("%s 登入不能點", (method) => {
    expect(accountLinks(method)).toHaveLength(0)
  })
})
