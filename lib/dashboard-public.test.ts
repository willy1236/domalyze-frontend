// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { type PublicProfile, buildBlocks, fetchPublicProfile, hasNoContent, saveSettings, toggleSection } from "./dashboard-public"

const profile = (over: Partial<PublicProfile> = {}): PublicProfile => ({ username: "willy", sections: [], discords: [], playlists: null, ...over })

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body })
  vi.stubGlobal("fetch", fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe("toggleSection", () => {
  it("加入後依固定順序排列，取消後移除", () => {
    expect(toggleSection(["voice"], "points", true)).toEqual(["points", "voice"])
    expect(toggleSection(["points", "voice"], "points", false)).toEqual(["voice"])
    expect(toggleSection(["points"], "points", true)).toEqual(["points"])
  })
})

describe("buildBlocks", () => {
  it("沒勾任何區塊時沒有內容", () => {
    expect(buildBlocks(profile())).toEqual([])
    expect(hasNoContent(profile())).toBe(true)
  })

  it("只勾積分時只有積分區塊，以帳號一、帳號二區分", () => {
    const blocks = buildBlocks(
      profile({
        sections: ["points"],
        discords: [
          { label: "帳號一", points: { stardust: 1200, point: 3, rcoin: 0 } },
          { label: "帳號二", points: { stardust: 5, point: 6, rcoin: 7 } },
        ],
      }),
    )
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({ key: "points", title: "積分" })
    const rows = (blocks[0] as { rows: { who: string; value: string }[] }).rows
    expect(rows.map((r) => r.who)).toEqual(["帳號一", "帳號二"])
    expect(rows[0].value).toContain("1,200")
  })
})

describe("fetchPublicProfile", () => {
  it("成功時回傳內容，且請求的是公開端點", async () => {
    const fn = mockFetch(200, profile())
    const result = await fetchPublicProfile("a b")
    expect(result).toEqual({ kind: "ok", profile: profile() })
    expect(fn.mock.calls[0][0]).toBe("/dashboard/public/a%20b")
  })

  it("404 not_found 與 503 directory_unavailable 各自回報", async () => {
    mockFetch(404, { error: "not_found" })
    expect(await fetchPublicProfile("x")).toEqual({ kind: "not_found" })
    mockFetch(503, { error: "directory_unavailable" })
    expect(await fetchPublicProfile("x")).toEqual({ kind: "unavailable" })
  })

  it("其他錯誤往外丟", async () => {
    mockFetch(500, { detail: "boom" })
    await expect(fetchPublicProfile("x")).rejects.toThrow()
  })
})

describe("saveSettings", () => {
  it("以 PUT 送出開關與勾選", async () => {
    const fn = mockFetch(200, { available: true, enabled: true, sections: ["points"], username: "willy" })
    const result = await saveSettings(true, ["points"])
    expect(result).toMatchObject({ enabled: true, sections: ["points"] })
    const [url, init] = fn.mock.calls[0]
    expect(url).toBe("/dashboard/personal/public")
    expect(init.method).toBe("PUT")
    expect(JSON.parse(init.body)).toEqual({ enabled: true, sections: ["points"] })
  })
})
