"use client"

import { useCallback, useState } from "react"
import { isNotBotOwner } from "@/lib/dashboard-ops"
import { type AiSafetyEvent, aiEventErrorText, fetchAiEvent, fetchAiEvents } from "@/lib/dashboard-ops-ai-events"
import { useLoad } from "@/lib/use-load"
import { OpsForbidden } from "./ops-forbidden"
import { Pager, usePager } from "./ops-ai-pager"
import { LoadError } from "@/components/dashboard/load-error"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"
const linkClass = "underline-offset-2 hover:underline hover:text-primary dark:hover:text-champagne"
const th = "px-3 py-2 font-normal text-left"
const td = "px-3 py-2 align-top"
const COLUMNS = 6

function Detail({ eventId }: { eventId: string }) {
  const fetcher = useCallback((signal: AbortSignal) => fetchAiEvent(eventId, signal), [eventId])
  const { data, error, failed } = useLoad(fetcher)

  let body
  if (failed) {
    body = (
      <p className={`text-xs ${danger}`}>
        <LoadError error={error}>{aiEventErrorText(error) ?? "無法載入這筆事件。"}</LoadError>
      </p>
    )
  } else if (data === null) body = <p className={`text-xs ${muted}`}>載入中…</p>
  else
    body = (
      <div className="space-y-3">
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded border border-champagne/20 p-3 text-xs">
          {data.context}
        </pre>
        <p className={`text-xs break-words ${muted}`}>{data.detail}</p>
      </div>
    )
  return (
    <tr>
      <td colSpan={COLUMNS} className="px-3 pb-3 pl-9">
        {body}
      </td>
    </tr>
  )
}

function EventRows({ event }: { event: AiSafetyEvent }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <tr className="border-t border-champagne/20">
        <td className={`${td} whitespace-nowrap tabular-nums`}>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="inline-flex items-center gap-2 text-left underline-offset-2 hover:underline hover:text-primary dark:hover:text-champagne"
          >
            <span aria-hidden className={`text-xs ${muted}`}>
              {open ? "▾" : "▸"}
            </span>
            {new Date(event.at).toLocaleString("zh-TW")}
          </button>
        </td>
        <td className={td} title={event.guild_id}>
          {event.guild_name ?? event.guild_id}
        </td>
        <td className={td} title={event.channel_id}>
          #{event.channel_name ?? event.channel_id}
        </td>
        <td className={td} title={event.user_id ?? undefined}>
          {event.user_id === null ? "主動插話" : (event.user_name ?? event.user_id)}
        </td>
        <td className={td}>{event.reason ?? <span className={muted}>—</span>}</td>
        <td className={`${td} whitespace-nowrap text-right`}>
          <a href={event.message_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
            訊息
          </a>
        </td>
      </tr>
      {open && <Detail eventId={event.id} />}
    </>
  )
}

/** 最近 30 天被 safety 擋下的對話，展開看當下送給模型的完整對話與擋下細節。 */
export function OpsAiEvents() {
  const pager = usePager()
  const { offset } = pager
  const fetcher = useCallback((signal: AbortSignal) => fetchAiEvents(offset, signal), [offset])
  const { data, error, failed } = useLoad(fetcher, { keepPrevious: true })

  if (isNotBotOwner(error)) return <OpsForbidden />
  if (failed && data === null) {
    return (
      <p className={muted}>
        <LoadError error={error}>無法載入可疑事件，請稍後重新整理頁面再試。</LoadError>
      </p>
    )
  }
  if (data === null) return <p className={muted}>載入中…</p>

  return (
    <section className="space-y-3">
      {failed && (
        <p role="alert" className={`text-xs ${danger}`}>
          <LoadError error={error}>無法載入這一頁。</LoadError>
        </p>
      )}
      {data.entries.length === 0 ? (
        <p className="border border-champagne/30 px-4 py-8 text-center">最近 30 天沒有可疑事件</p>
      ) : (
        <div className="overflow-x-auto border border-champagne/30">
          <table className="w-full text-sm">
            <thead className={muted}>
              <tr>
                <th className={th}>時間</th>
                <th className={th}>伺服器</th>
                <th className={th}>頻道</th>
                <th className={th}>成員</th>
                <th className={th}>原因</th>
                <th className={th}>
                  <span className="sr-only">連結</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((event) => (
                <EventRows key={event.id} event={event} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager label="可疑事件分頁" pager={pager} count={data.entries.length} hasNext={data.has_next} />
    </section>
  )
}
