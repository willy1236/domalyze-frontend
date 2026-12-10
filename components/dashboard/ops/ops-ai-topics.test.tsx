import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fixture from "@/lib/dashboard-ops-ai-contract.fixture.json"
import { OpsAiTopics } from "./ops-ai-topics"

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

/** 列表只有一筆話題，展開後回 detail */
async function openTopic(detail: object) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const { pathname } = new URL(input, "https://example.test")
      if (pathname.endsWith("/versions")) return Response.json([])
      if (pathname.endsWith("/stats")) return Response.json(fixture.AiTopicStats[0])
      if (pathname.endsWith("/topics/1")) return Response.json(detail)
      return Response.json({ entries: [fixture.AiTopic[0]], has_next: false })
    }),
  )
  await act(async () => root.render(<OpsAiTopics />))
  await act(async () => container.querySelector<HTMLButtonElement>("tbody button[aria-expanded]")!.click())
}

describe("話題的原始對話", () => {
  it("顯示紀錄與過期則數，沒有刪除按鈕", async () => {
    await openTopic(fixture.AiTopicDetail[0])
    expect(container.textContent).toContain("較早的 1 則已超過 30 天")
    expect(container.textContent).toContain("星羽在嗎")
    expect(container.textContent).toContain("達到請求上限")
    expect([...container.querySelectorAll("button")].map((b) => b.textContent)).not.toContain("刪除")
  })

  it("全部過期時只剩分析結果與過期則數", async () => {
    await openTopic({ ...fixture.AiTopicDetail[0], entries: [], expired_count: 3 })
    expect(container.textContent).toContain("查詢伺服器狀態失敗")
    expect(container.textContent).toContain("較早的 3 則已超過 30 天")
    expect(container.textContent).not.toContain("觸發內容")
  })
})
