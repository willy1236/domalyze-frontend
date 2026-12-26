"use client"

import { type FormEvent, useCallback, useState } from "react"
import { Button, Input } from "@/components/ui"
import { isNotBotOwner } from "@/lib/dashboard-ops"
import {
  type AiMemory,
  aiMemoryErrorText,
  deleteAiMemory,
  deleteAllAiMemories,
  fetchAiMemories,
} from "@/lib/dashboard-ops-ai-memories"
import { isValidId } from "@/lib/dashboard-ops-discord"
import { useLoad } from "@/lib/use-load"
import { DeleteButton } from "./ops-ai-delete-button"
import { OpsAiMemberStyles } from "./ops-ai-member-styles"
import { useWriteLock, WriteLockProvider } from "./ops-ai-write-lock"
import { OpsForbidden } from "./ops-forbidden"
import { LoadError } from "@/components/dashboard/load-error"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"
const th = "px-2 sm:px-3 py-2 font-normal text-left"
const td = "px-2 sm:px-3 py-2 align-top"

function Member({ userId }: { userId: string }) {
  const fetcher = useCallback((signal: AbortSignal) => fetchAiMemories(userId, signal), [userId])
  const { data, error, failed, reload, setData } = useLoad(fetcher)

  if (isNotBotOwner(error)) return <OpsForbidden />
  if (failed)
    return (
      <p role="alert" className={`text-xs ${danger}`}>
        <LoadError error={error}>{aiMemoryErrorText(error) ?? "無法載入記憶。"}</LoadError>
      </p>
    )
  if (data === null) return <p className={muted}>載入中…</p>

  const remove = (keep: (memory: AiMemory) => boolean) =>
    setData((prev) => prev && { ...prev, memories: prev.memories.filter(keep) })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className={data.disabled ? danger : muted}>
          {data.disabled ? "已關閉記憶，無法新增或修改相處方式" : "記憶開啟中"}
        </p>
        {data.memories.length + data.styles.length > 0 && (
          <DeleteButton
            label="刪除全部"
            title="刪除全部記憶與相處方式？"
            summary={`使用者 ${userId} 的 ${data.memories.length} 條記憶，連同 ${data.styles.length} 項相處方式一起刪除`}
            onDelete={() => deleteAllAiMemories(userId)}
            onDeleted={() => setData((prev) => prev && { ...prev, memories: [], styles: [] })}
            onAbandoned={() => void reload()}
          />
        )}
      </div>
      <OpsAiMemberStyles
        userId={userId}
        styles={data.styles}
        disabled={data.disabled}
        onChange={(update) => setData((prev) => prev && { ...prev, styles: update(prev.styles) })}
        onDisabled={() => setData((prev) => prev && { ...prev, disabled: true })}
        onStale={() => void reload()}
      />
      <section className="space-y-3">
        <h2 className="text-lg font-serif">記憶</h2>
        {data.memories.length === 0 ? (
          <p className="border border-champagne/30 px-4 py-8 text-center">沒有記憶</p>
        ) : (
          <div className="overflow-x-auto border border-champagne/30">
            <table className="w-full text-sm">
              <thead className={muted}>
                <tr>
                  <th className={th}>建立時間</th>
                  <th className={th}>來源伺服器</th>
                  <th className={th}>記憶</th>
                  <th className={th}>
                    <span className="sr-only">操作</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.memories.map((memory) => (
                  <tr key={memory.id} className="border-t border-champagne/20">
                    <td className={`${td} tabular-nums`}>{new Date(memory.created_at).toLocaleString("zh-TW")}</td>
                    <td className={td} title={memory.source_guild_id}>
                      {/* 寬度定在內層：表格窄的時候不會把這欄擠成一字一行 */}
                      <div className="w-max max-w-18 sm:max-w-40 break-words">{memory.source_guild_name ?? memory.source_guild_id}</div>
                    </td>
                    <td className={`${td} min-w-20 sm:min-w-40 whitespace-pre-wrap break-words`}>{memory.content}</td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <DeleteButton
                        label="刪除"
                        title="刪除這條記憶？"
                        summary={memory.content}
                        onDelete={() => deleteAiMemory(userId, memory.id)}
                        onDeleted={() => remove((m) => m.id !== memory.id)}
                        onAbandoned={() => void reload()}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

/** 以使用者 ID 查詢成員的 AI 記憶與相處方式。 */
export function OpsAiMemories() {
  const [input, setInput] = useState("")
  // seq 讓同一個 ID 再查一次時重新載入
  const [query, setQuery] = useState<{ userId: string; seq: number } | null>(null)
  const id = input.trim()
  const invalid = id !== "" && !isValidId(id)
  const [timedOut, setTimedOut] = useState(false)
  // 結果不明：重查一次讓畫面回到後端的現況。換掉整個結果區，還沒送的批次也跟著停
  const { locked, run } = useWriteLock(
    useCallback(() => {
      setTimedOut(true)
      setQuery((prev) => prev && { ...prev, seq: prev.seq + 1 })
    }, []),
  )
  // 畫面上的 ID 和結果不是同一個人時，不能對結果做任何操作
  const outdated = query !== null && query.userId !== id

  function submit(e: FormEvent) {
    e.preventDefault()
    setTimedOut(false)
    if (id !== "" && !invalid) setQuery((prev) => ({ userId: id, seq: (prev?.seq ?? 0) + 1 }))
  }

  return (
    <WriteLockProvider value={run}>
      <section>
        <fieldset disabled={locked} className="min-w-0 space-y-3">
          <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
            <label className="block text-xs space-y-1">
              <span className="block">使用者 ID</span>
              <Input className="w-56" inputMode="numeric" value={input} aria-invalid={invalid} onChange={(e) => setInput(e.target.value)} />
            </label>
            <Button type="submit" disabled={id === "" || invalid}>
              查詢
            </Button>
            {invalid && <p className={`w-full text-xs ${danger}`}>ID 格式不正確</p>}
          </form>
          {timedOut && (
            <p role="alert" className={`text-xs ${danger}`}>
              沒有收到回應，結果不明，請重新查詢確認
            </p>
          )}
          {query && (
            <fieldset disabled={outdated} className="min-w-0">
              <Member key={query.seq} userId={query.userId} />
            </fieldset>
          )}
        </fieldset>
      </section>
    </WriteLockProvider>
  )
}
