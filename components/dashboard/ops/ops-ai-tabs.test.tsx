// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

let pathname = "/dashboard/ops/ai"
vi.mock("next/navigation", () => ({ usePathname: () => pathname }))

import { OpsAiTabs } from "./ops-ai-tabs"

const links = (path: string) => {
  pathname = path
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(<OpsAiTabs />), "text/html")
  return [...doc.querySelectorAll("a")].map((a) => ({
    label: a.textContent,
    href: a.getAttribute("href"),
    current: a.getAttribute("aria-current") === "page",
  }))
}

afterEach(() => {
  pathname = "/dashboard/ops/ai"
})

describe("OpsAiTabs", () => {
  it("六個子分頁一次列齊，依序指向各自的路徑", () => {
    expect(links("/dashboard/ops/ai").map(({ label, href }) => ({ label, href }))).toEqual([
      { label: "伺服器與封鎖", href: "/dashboard/ops/ai" },
      { label: "用量", href: "/dashboard/ops/ai/usage" },
      { label: "對話紀錄", href: "/dashboard/ops/ai/logs" },
      { label: "話題分析", href: "/dashboard/ops/ai/topics" },
      { label: "可疑事件", href: "/dashboard/ops/ai/events" },
      { label: "成員記憶", href: "/dashboard/ops/ai/memories" },
    ])
  })

  it("目前所在的子分頁標成 aria-current，首頁不因前綴相同而一起亮", () => {
    const current = (path: string) => links(path).filter((l) => l.current).map((l) => l.label)
    expect(current("/dashboard/ops/ai")).toEqual(["伺服器與封鎖"])
    expect(current("/dashboard/ops/ai/usage")).toEqual(["用量"])
    expect(current("/dashboard/ops/ai/topics")).toEqual(["話題分析"])
    expect(current("/dashboard/ops/ai/memories")).toEqual(["成員記憶"])
  })
})
