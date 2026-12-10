"use client"

import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react"
import { Button, Input } from "@/components/ui"
import { DashboardApiError } from "@/lib/dashboard-api"
import { isNotBotOwner } from "@/lib/dashboard-ops"
import {
  type AiLogEntry,
  aiLogErrorText,
  type AiToolCall,
  deleteAiLogReply,
  FAILURE_LABELS,
  fetchAiLogs,
  OUTCOME_LABELS,
  usageText,
} from "@/lib/dashboard-ops-ai-logs"
import { isValidId } from "@/lib/dashboard-ops-discord"
import { useLoad } from "@/lib/use-load"
import { OpsForbidden } from "./ops-forbidden"
import { Pager, usePager } from "./ops-ai-pager"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"
const th = "px-3 py-2 font-normal text-left"
const td = "px-3 py-2 align-top"
const text = `${td} min-w-40 max-w-72 whitespace-pre-wrap break-words`

interface ReplyProps {
  entry: AiLogEntry
  onDeleted: (entry: AiLogEntry) => void
  /** 刪除失敗後關掉對話框時呼叫，列表可能已經過時 */
  onAbandoned: () => void
}

function DeleteReply({ entry, onDeleted, onAbandoned }: ReplyProps) {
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
      onDeleted(await deleteAiLogReply(entry.id))
      setOpen(false)
    } catch (err) {
      if (!(err instanceof DashboardApiError && err.handled)) setError(aiLogErrorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="danger" onClick={() => setOpen(true)}>
        刪除
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={`${uid}-title`}
        onCancel={(e) => {
          e.preventDefault()
          if (!busy) close()
        }}
        onClose={() => setOpen(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-md border border-primary/20 dark:border-champagne/25 bg-background-light dark:bg-background-dark text-inherit p-5 backdrop:bg-black/50"
      >
        <h3 id={`${uid}-title`} className="font-serif text-lg text-primary dark:text-silver">
          刪除這則 bot 回覆？
        </h3>
        <p className="mt-3 text-sm whitespace-pre-wrap break-words">{entry.reply_content}</p>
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

/** 刪除回覆的連動；不傳時列表唯讀 */
type Deletion = Pick<ReplyProps, "onDeleted" | "onAbandoned">

function ToolCalls({ calls }: { calls: AiToolCall[] }) {
  return (
    <ol className="space-y-2 text-xs">
      {calls.map((call, i) => (
        <li key={i} className="space-y-1 rounded border border-champagne/20 p-2 break-all">
          <p className="font-mono">
            {call.name}
            {!call.ok && <span className={`ml-2 ${danger}`}>失敗</span>}
          </p>
          <p className="whitespace-pre-wrap">
            <span className={muted}>參數 </span>
            {call.args}
          </p>
          <p className="whitespace-pre-wrap">
            <span className={muted}>結果 </span>
            {call.result === "" ? "—" : call.result}
          </p>
        </li>
      ))}
    </ol>
  )
}

function LogRow({ entry, deletion }: { entry: AiLogEntry; deletion?: Deletion }) {
  const [toolsOpen, setToolsOpen] = useState(false)
  const deleted = entry.reply_deleted_at !== null
  const calls = entry.tool_calls ?? []
  return (
    <>
      <tr className="border-t border-champagne/20">
        <td className={`${td} tabular-nums`}>{new Date(entry.at).toLocaleString("zh-TW")}</td>
        <td className={`${td} break-all`}>
          <p title={entry.guild_id}>{entry.guild_name ?? entry.guild_id}</p>
          <p title={entry.channel_id} className={muted}>
            #{entry.channel_name ?? entry.channel_id}
          </p>
        </td>
        <td className={`${td} break-all`} title={entry.kind === "proactive" ? undefined : entry.user_id}>
          {entry.kind === "proactive" ? "主動插話" : (entry.user_name ?? entry.user_id)}
        </td>
        <td className={text}>{entry.trigger_content}</td>
        <td className={text}>
          {entry.reply_content === null ? (
            <span className={muted}>—</span>
          ) : (
            <span className={deleted ? `${muted} line-through` : undefined}>{entry.reply_content}</span>
          )}
        </td>
        <td className={`${td} min-w-40 max-w-56 space-y-2`}>
          <p className={entry.outcome === "replied" ? undefined : danger}>{OUTCOME_LABELS[entry.outcome]}</p>
          {entry.failure_kind !== null && <p className={danger}>{FAILURE_LABELS[entry.failure_kind]}</p>}
          <p className={`text-xs tabular-nums ${muted}`}>{usageText(entry)}</p>
          {calls.length > 0 && (
            <button
              type="button"
              aria-expanded={toolsOpen}
              onClick={() => setToolsOpen(!toolsOpen)}
              className="inline-flex items-center gap-2 text-xs underline-offset-2 hover:underline hover:text-primary dark:hover:text-champagne"
            >
              <span aria-hidden className={muted}>
                {toolsOpen ? "▾" : "▸"}
              </span>
              tool {calls.length}
            </button>
          )}
          {deleted ? (
            <p className={muted}>已刪除</p>
          ) : (
            deletion &&
            entry.reply_message_id !== null && (
              <div>
                <DeleteReply entry={entry} {...deletion} />
              </div>
            )
          )}
        </td>
      </tr>
      {toolsOpen && (
        <tr>
          <td colSpan={6} className="px-3 pb-3">
            <ToolCalls calls={calls} />
          </td>
        </tr>
      )}
    </>
  )
}

/** 對話紀錄表格；話題分析頁的原始對話也用它，不傳 deletion。 */
export function LogTable({ entries, deletion }: { entries: AiLogEntry[]; deletion?: Deletion }) {
  return (
    <div className="overflow-x-auto border border-champagne/30">
      <table className="w-full text-sm">
        <thead className={muted}>
          <tr>
            <th className={th}>時間</th>
            <th className={th}>伺服器／頻道</th>
            <th className={th}>觸發者</th>
            <th className={th}>觸發內容</th>
            <th className={th}>bot 回覆</th>
            <th className={th}>結果</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <LogRow key={entry.id} entry={entry} deletion={deletion} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Filters({ onApply }: { onApply: (guildId: string, userId: string) => void }) {
  const [guildId, setGuildId] = useState("")
  const [userId, setUserId] = useState("")
  const guildInvalid = guildId.trim() !== "" && !isValidId(guildId.trim())
  const userInvalid = userId.trim() !== "" && !isValidId(userId.trim())

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!guildInvalid && !userInvalid) onApply(guildId.trim(), userId.trim())
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      {(
        [
          ["伺服器 ID", guildId, setGuildId, guildInvalid],
          ["使用者 ID", userId, setUserId, userInvalid],
        ] as const
      ).map(([label, value, set, invalid]) => (
        <label key={label} className="block text-xs space-y-1">
          <span className="block">{label}</span>
          <Input className="w-56" inputMode="numeric" value={value} aria-invalid={invalid} onChange={(e) => set(e.target.value)} />
        </label>
      ))}
      <Button type="submit" disabled={guildInvalid || userInvalid}>
        篩選
      </Button>
      {(guildInvalid || userInvalid) && <p className={`w-full text-xs ${danger}`}>ID 格式不正確</p>}
    </form>
  )
}

/** 最近 30 天的 AI 對話紀錄，可依伺服器、使用者篩選，並刪除 bot 的回覆。 */
export function OpsAiLogs() {
  const [filter, setFilter] = useState({ guildId: "", userId: "" })
  const pager = usePager()
  const { offset } = pager
  const fetcher = useCallback((signal: AbortSignal) => fetchAiLogs({ ...filter, offset }, signal), [filter, offset])
  const { data, error, failed, reload, setData } = useLoad(fetcher, { keepPrevious: true })

  if (isNotBotOwner(error)) return <OpsForbidden />

  const replace = (updated: AiLogEntry) =>
    setData((prev) => prev && { ...prev, entries: prev.entries.map((e) => (e.id === updated.id ? updated : e)) })

  return (
    <section className="space-y-3">
      <Filters
        onApply={(guildId, userId) => {
          setFilter({ guildId, userId })
          pager.reset()
        }}
      />
      {failed && (
        <p role="alert" className={`text-xs ${danger}`}>
          {aiLogErrorText(error) ?? "無法載入對話紀錄。"}
        </p>
      )}
      {data === null ? (
        !failed && <p className={muted}>載入中…</p>
      ) : data.entries.length === 0 ? (
        <p className="border border-champagne/30 px-4 py-8 text-center">沒有對話紀錄</p>
      ) : (
        <LogTable entries={data.entries} deletion={{ onDeleted: replace, onAbandoned: () => void reload() }} />
      )}
      {data !== null && <Pager label="對話紀錄分頁" pager={pager} count={data.entries.length} hasNext={data.has_next} />}
    </section>
  )
}
