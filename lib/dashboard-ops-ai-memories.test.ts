// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { DashboardApiError } from "./dashboard-api"
import {
  type AiMemberMemories,
  type AiStyle,
  addAiStyle,
  aiMemoryErrorText,
  aiStyleFieldError,
  deleteAiMemory,
  deleteAiStyle,
  editAiStyle,
  deleteAllAiMemories,
  fetchAiMemories,
  groupAiStyles,
  upsertAiStyle,
} from "./dashboard-ops-ai-memories"

const USER = "950000000000000301"

const GUILD = "950000000000000001"

const style = (over: Partial<AiStyle> = {}): AiStyle => ({
  ref: `s:${GUILD}:address`,
  guild_id: GUILD,
  guild_name: "測試伺服器",
  kind: "address",
  text: "阿明",
  source: "member",
  ...over,
})

const body: AiMemberMemories = {
  styles: [style()],
  disabled: true,
  memories: [
    {
      id: "12",
      content: "我喜歡貓",
      source_guild_id: "950000000000000001",
      source_guild_name: "測試伺服器",
      created_at: "2026-12-10T12:00:00+08:00",
    },
    {
      id: "11",
      content: "我住台南",
      source_guild_id: "950000000000000002",
      source_guild_name: null,
      created_at: "2026-12-09T12:00:00+08:00",
    },
  ],
}

describe("ops_ai_memory 端點", () => {
  afterEach(() => vi.unstubAllGlobals())

  const stubFetch = (response: () => Response) => {
    const fetchMock = vi.fn(async () => response())
    vi.stubGlobal("fetch", fetchMock)
    return () => {
      const [input, init] = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit]
      const url = new URL(input, "https://example.test")
      return {
        path: url.pathname,
        params: Object.fromEntries(url.searchParams),
        method: init.method ?? "GET",
        ...(init.body ? { body: JSON.parse(String(init.body)) } : {}),
      }
    }
  }

  const noContent = () => new Response(null, { status: 204 })
  const stubError = (status: number, code: string) => stubFetch(() => Response.json({ error: code }, { status }))

  it("查成員記憶 GET /memories?user_id=，回應原樣交給呼叫端", async () => {
    const last = stubFetch(() => Response.json(body))
    await expect(fetchAiMemories(USER)).resolves.toEqual(body)
    expect(last()).toEqual({ path: "/dashboard/ops/ai/memories", params: { user_id: USER }, method: "GET" })
  })

  it("使用者 ID 前後的空白去掉", async () => {
    const last = stubFetch(() => Response.json(body))
    await fetchAiMemories(`  ${USER} `)
    expect(last().params).toEqual({ user_id: USER })
  })

  it("使用者 ID 經 URL 編碼，不會混入其他參數", async () => {
    const last = stubFetch(() => Response.json(body))
    await fetchAiMemories("1&disabled=0")
    expect(last().params).toEqual({ user_id: "1&disabled=0" })
  })

  it("刪除單條 DELETE /memories/{user_id}/{memory_id}，204 視為成功", async () => {
    const last = stubFetch(noContent)
    await expect(deleteAiMemory(USER, "12")).resolves.toBeUndefined()
    expect(last()).toEqual({ path: `/dashboard/ops/ai/memories/${USER}/12`, params: {}, method: "DELETE" })
  })

  it("刪除全部 DELETE /memories/{user_id}，204 視為成功", async () => {
    const last = stubFetch(noContent)
    await expect(deleteAllAiMemories(USER)).resolves.toBeUndefined()
    expect(last()).toEqual({ path: `/dashboard/ops/ai/memories/${USER}`, params: {}, method: "DELETE" })
  })

  it("新增相處方式 POST /memories/{user_id}/style，回傳寫入的那一項", async () => {
    const saved = style({ source: "owner" })
    const last = stubFetch(() => Response.json(saved))
    await expect(addAiStyle(USER, { guild_id: GUILD, kind: "address", text: "阿明" })).resolves.toEqual(saved)
    expect(last()).toEqual({
      path: `/dashboard/ops/ai/memories/${USER}/style`,
      params: {},
      method: "POST",
      body: { guild_id: GUILD, kind: "address", text: "阿明" },
    })
  })

  it("修改相處方式 PUT /memories/{user_id}/style/{ref}，ref 經編碼", async () => {
    const saved = style({ ref: `s:${GUILD}:joke:bbbbbbbbbbbb`, kind: "joke", text: "新梗" })
    const last = stubFetch(() => Response.json(saved))
    await expect(editAiStyle(USER, `s:${GUILD}:joke:aaaaaaaaaaaa`, "新梗")).resolves.toEqual(saved)
    expect(last()).toEqual({
      path: `/dashboard/ops/ai/memories/${USER}/style/s%3A${GUILD}%3Ajoke%3Aaaaaaaaaaaaa`,
      params: {},
      method: "PUT",
      body: { text: "新梗" },
    })
  })

  it("刪除相處方式 DELETE /memories/{user_id}/style/{ref}，204 視為成功", async () => {
    const last = stubFetch(noContent)
    await expect(deleteAiStyle(USER, `s:${GUILD}:tone`)).resolves.toBeUndefined()
    expect(last()).toEqual({
      path: `/dashboard/ops/ai/memories/${USER}/style/s%3A${GUILD}%3Atone`,
      params: {},
      method: "DELETE",
    })
  })

  it("路徑裡的 ID 要編碼", async () => {
    const last = stubFetch(noContent)
    await deleteAiMemory("1/2", "3?4")
    expect(last().path).toBe("/dashboard/ops/ai/memories/1%2F2/3%3F4")
    await deleteAllAiMemories("5/6")
    expect(last().path).toBe("/dashboard/ops/ai/memories/5%2F6")
  })

  it.each([
    { name: "查詢的 ID 格式錯", status: 400, code: "invalid_id", call: () => fetchAiMemories("abc") },
    { name: "刪除的記憶不存在", status: 404, code: "memory_not_found", call: () => deleteAiMemory(USER, "12") },
    { name: "非 bot owner", status: 403, code: "not_bot_owner", call: () => deleteAllAiMemories(USER) },
  ])("$name 時丟出帶 $code 的 DashboardApiError", async ({ status, code, call }) => {
    stubError(status, code)
    const error = await call().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DashboardApiError)
    expect(error).toMatchObject({ status, code, handled: false })
  })
})

describe("aiMemoryErrorText", () => {
  const err = (status: number, code: string | null, handled = false) =>
    new DashboardApiError(status, code, code === null ? null : { error: code }, handled)

  it("記憶不存在（可能已被刪除）時說明找不到", () => {
    expect(aiMemoryErrorText(err(404, "memory_not_found"))).toContain("找不到")
  })

  it("成員關閉記憶時說明無法新增或修改", () => {
    expect(aiMemoryErrorText(err(409, "memory_disabled"))).toContain("已關閉記憶")
  })

  it("非 bot owner 時說明權限", () => {
    expect(aiMemoryErrorText(err(403, "not_bot_owner"))).toContain("bot 擁有者")
  })

  it("ID 格式錯時提示格式", () => {
    expect(aiMemoryErrorText(err(400, "invalid_id"))).toBe("ID 格式不正確")
  })

  it("wrapper 已提示過的回 null", () => {
    expect(aiMemoryErrorText(err(503, "bot_unavailable", true))).toBeNull()
  })

  it("其他錯誤與非 API 錯誤顯示通用訊息", () => {
    expect(aiMemoryErrorText(err(500, null))).toBe("操作失敗，請稍後再試。")
    expect(aiMemoryErrorText(err(400, "unknown_code"))).toBe("操作失敗，請稍後再試。")
    expect(aiMemoryErrorText(new TypeError("Failed to fetch"))).toBe("操作失敗，請稍後再試。")
  })
})

describe("aiStyleFieldError", () => {
  it("400 invalid_field 取出 reason 給欄位顯示", () => {
    const body = { error: "invalid_field", field: "text", reason: "梗最多 3 條" }
    expect(aiStyleFieldError(new DashboardApiError(400, "invalid_field", body, false))).toBe("梗最多 3 條")
  })

  it("其他錯誤回 null", () => {
    expect(aiStyleFieldError(new DashboardApiError(409, "memory_disabled", null, false))).toBeNull()
    expect(aiStyleFieldError(new TypeError("Failed to fetch"))).toBeNull()
  })
})

describe("相處方式清單", () => {
  const other = "950000000000000002"
  const joke = (ref: string, text: string) => style({ ref, kind: "joke", text })

  it("依伺服器分組，組內照稱呼、語氣、梗排列", () => {
    const list = [
      joke("j1", "梗一"),
      style({ ref: "b", guild_id: other, guild_name: null }),
      style({ ref: "t", kind: "tone", text: "嗆" }),
      style({ ref: "a" }),
    ]
    expect(groupAiStyles(list).map((g) => [g.guildId, g.guildName, g.items.map((i) => i.ref)])).toEqual([
      [GUILD, "測試伺服器", ["a", "t", "j1"]],
      [other, null, ["b"]],
    ])
  })

  it("梗改過內容後 ref 改變，取代原本那一項且位置不變", () => {
    const list = [joke("j1", "梗一"), joke("j2", "梗二")]
    expect(upsertAiStyle(list, joke("j3", "改過"), "j1").map((i) => i.ref)).toEqual(["j3", "j2"])
  })

  it("新增時同 ref 覆寫，否則接在最後", () => {
    const list = [style()]
    expect(upsertAiStyle(list, style({ text: "大王" })).map((i) => i.text)).toEqual(["大王"])
    expect(upsertAiStyle(list, joke("j1", "梗一")).map((i) => i.ref)).toEqual([list[0].ref, "j1"])
  })
})
