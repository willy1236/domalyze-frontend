// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

let pathname = "/dashboard/ops"
vi.mock("next/navigation", () => ({ usePathname: () => pathname }))

import { OpsTabs } from "./ops-tabs"

const links = (path: string) => {
  pathname = path
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(<OpsTabs />), "text/html")
  return [...doc.querySelectorAll("a")].map((a) => ({
    label: a.textContent,
    href: a.getAttribute("href"),
    current: a.getAttribute("aria-current") === "page",
  }))
}

describe("OpsTabs 的 AI 分頁", () => {
  it("出現「AI」分頁，指向 AI 分頁首頁", () => {
    expect(links("/dashboard/ops")).toContainEqual(expect.objectContaining({ label: "AI", href: "/dashboard/ops/ai" }))
  })

  it("在 AI 任一子分頁時只有 AI 分頁亮", () => {
    for (const path of ["/dashboard/ops/ai", "/dashboard/ops/ai/usage"]) {
      expect(links(path).filter((l) => l.current).map((l) => l.label)).toEqual(["AI"])
    }
  })
})
