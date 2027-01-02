import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import TwitchPage from "./page"

describe("Twitch bot 介紹頁", () => {
  const html = renderToStaticMarkup(<TwitchPage />)
  it("不提還沒做的點數系統與聊天室管理", () => {
    for (const text of ["點數名稱", "點數系統", "觀眾點數", "聊天室管理"]) expect(html).not.toContain(text)
  })
})
