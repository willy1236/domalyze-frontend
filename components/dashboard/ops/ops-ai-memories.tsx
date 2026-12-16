"use client"

import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react"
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
import { OpsForbidden } from "./ops-forbidden"
import { LoadError } from "@/components/dashboard/load-error"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"
const th = "px-3 py-2 font-normal text-left"
const td = "px-3 py-2 align-top"

interface DeleteProps {
  label: string
  title: string
  /** 對話框裡讓人確認刪的是哪些 */
  summary: string
  onDelete: () => Promise<unknown>
  onDeleted: () => void
  /** 刪除失敗後關掉對話框時呼叫，清單可能已經過時 */
  onAbandoned: () => void
}

function DeleteButton({ label, title, summary, onDelete, onDeleted, onAbandoned }: DeleteProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const uid = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  const close = () => {
    setOpen(false)
    if (error === null) return
    setError(null)
    onAbandoned()
  }

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await onDelete()
      setOpen(false)
      onDeleted()
    } catch (err) {
      setError(aiMemoryErrorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="danger" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={`${uid}-title`}
        onCancel={(e) => {
          e.preventDefault()
          if (!busy) close()
        }}
        onClose={() => setOpen(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-md border border-primary/20 dark:border-champagne/25 bg-background-light dark:bg-background-dark text-inherit text-left whitespace-normal p-5 backdrop:bg-black/50"
      >
        <h3 id={`${uid}-title`} className="font-serif text-lg text-primary dark:text-silver">
          {title}
        </h3>
        <p className="mt-3 text-sm whitespace-pre-wrap break-words">{summary}</p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="button" variant="danger" disabled={busy} onClick={() => void confirm()}>
            確認刪除
          </Button>
          <Button type="button" disabled={busy} onClick={close}>
            取消
          </Button>
        </div>
      </dialog>
    </>
  )
}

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
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className={data.disabled ? danger : muted}>{data.disabled ? "已關閉記憶" : "記憶開啟中"}</p>
        {data.memories.length > 0 && (
          <DeleteButton
            label="刪除全部"
            title="刪除全部記憶？"
            summary={`使用者 ${userId} 的 ${data.memories.length} 條記憶`}
            onDelete={() => deleteAllAiMemories(userId)}
            onDeleted={() => remove(() => false)}
            onAbandoned={() => void reload()}
          />
        )}
      </div>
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
                  <td className={`${td} break-all`} title={memory.source_guild_id}>
                    {memory.source_guild_name ?? memory.source_guild_id}
                  </td>
                  <td className={`${td} min-w-40 whitespace-pre-wrap break-words`}>{memory.content}</td>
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
    </>
  )
}

/** 以使用者 ID 查詢成員的 AI 記憶，可刪除單條或全部。 */
export function OpsAiMemories() {
  const [input, setInput] = useState("")
  // seq 讓同一個 ID 再查一次時重新載入
  const [query, setQuery] = useState<{ userId: string; seq: number } | null>(null)
  const id = input.trim()
  const invalid = id !== "" && !isValidId(id)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (id !== "" && !invalid) setQuery((prev) => ({ userId: id, seq: (prev?.seq ?? 0) + 1 }))
  }

  return (
    <section className="space-y-3">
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
      {query && <Member key={query.seq} userId={query.userId} />}
    </section>
  )
}
