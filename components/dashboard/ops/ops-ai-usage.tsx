"use client"

import { type FormEvent, useCallback, useState } from "react"
import { Button, Input } from "@/components/ui"
import { DashboardApiError, featureNotConfiguredText } from "@/lib/dashboard-api"
import { isNotBotOwner } from "@/lib/dashboard-ops"
import {
  type AiGuildUsage,
  type AiRuntimeConfig,
  CONFIG_FIELDS,
  fetchAiConfig,
  fetchAiUsage,
  fetchAiUsageMembers,
  memberLabel,
  parseConfigValue,
  saveAiConfig,
} from "@/lib/dashboard-ops-ai-usage"
import { useLoad } from "@/lib/use-load"
import { OpsForbidden } from "./ops-forbidden"
import { LoadError } from "@/components/dashboard/load-error"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"
const fmt = new Intl.NumberFormat("zh-TW")
const cell = "px-4 py-2 text-right"

/** 展開後的成員列，跟伺服器列共用同一個表格的欄位 */
function Members({ guildId, day }: { guildId: string; day: string }) {
  const fetcher = useCallback((signal: AbortSignal) => fetchAiUsageMembers(guildId, day, signal), [guildId, day])
  const { data, error, failed } = useLoad(fetcher)

  const note = failed ? (
    <LoadError error={error}>無法載入成員用量，請稍後再試。</LoadError>
  ) : data === null ? (
    "載入中…"
  ) : data.members.length === 0 ? (
    "沒有成員用量"
  ) : null
  if (note !== null || data === null) {
    return (
      <tr>
        <td colSpan={5} className={`py-1 pl-10 pr-4 text-xs ${muted}`}>
          {note}
        </td>
      </tr>
    )
  }
  return (
    <>
      {data.members.map((member) => (
        <tr key={member.user_id} className="text-xs">
          <td className="py-1 pl-10 pr-4 text-left">{memberLabel(member)}</td>
          <td className="px-4 py-1 text-right">{fmt.format(member.calls)}</td>
          <td className="px-4 py-1 text-right">{fmt.format(member.tokens)}</td>
          <td className="px-4 py-1 text-right">{fmt.format(member.limited)}</td>
          <td className="px-4 py-1" />
        </tr>
      ))}
    </>
  )
}

function GuildRows({ guild, day }: { guild: AiGuildUsage; day: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <tr className="border-t border-champagne/20">
        <td className="px-4 py-2 text-left">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="inline-flex max-w-full items-center gap-2 text-left underline-offset-2 hover:underline hover:text-primary dark:hover:text-champagne"
          >
            <span aria-hidden className={`text-xs ${muted}`}>
              {open ? "▾" : "▸"}
            </span>
            <span className="truncate">{guild.name ?? guild.id}</span>
          </button>
        </td>
        <td className={cell}>{fmt.format(guild.calls)}</td>
        <td className={cell}>{fmt.format(guild.tokens)}</td>
        <td className={cell}>{fmt.format(guild.limited)}</td>
        <td className={`${cell} whitespace-nowrap`}>{guild.at_limit && <span className={danger}>已達上限</span>}</td>
      </tr>
      {open && <Members guildId={guild.id} day={day} />}
    </>
  )
}

function ConfigForm() {
  const { data, error: loadError, failed, setData } = useLoad(fetchAiConfig)
  const [draft, setDraft] = useState<Record<keyof AiRuntimeConfig, string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  if (failed) {
    return (
      <p className={muted}>
        <LoadError error={loadError}>無法載入設定，請稍後重新整理頁面再試。</LoadError>
      </p>
    )
  }
  if (data === null) return <p className={muted}>載入中…</p>

  const values = draft ?? (Object.fromEntries(CONFIG_FIELDS.map(({ key }) => [key, String(data[key])])) as Record<keyof AiRuntimeConfig, string>)
  const parsed = CONFIG_FIELDS.map(({ key }) => [key, parseConfigValue(values[key])] as const)
  const valid = parsed.every(([, value]) => value !== null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    setMessage(null)
    try {
      const saved = await saveAiConfig(Object.fromEntries(parsed) as unknown as AiRuntimeConfig)
      setData(saved)
      setDraft(null)
      setMessage({ ok: true, text: "已儲存。" })
    } catch (err) {
      if (err instanceof DashboardApiError && err.handled) return
      const invalid = err instanceof DashboardApiError && err.code === "invalid_request"
      setMessage({ ok: false, text: featureNotConfiguredText(err) ?? (invalid ? "數值不正確，請輸入 1 以上的整數。" : "儲存失敗，請稍後再試。") })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-serif">上限設定</h2>
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CONFIG_FIELDS.map(({ key, label }, i) => {
            const invalid = parsed[i][1] === null
            return (
              <label key={key} className="block text-xs space-y-1">
                <span className="block">{label}</span>
                <Input
                  className="w-full tabular-nums"
                  inputMode="numeric"
                  value={values[key]}
                  aria-invalid={invalid}
                  disabled={busy}
                  onChange={(e) => {
                    setDraft({ ...values, [key]: e.target.value })
                    setMessage(null)
                  }}
                />
                {invalid && <span className={`block ${danger}`}>請輸入 1 以上的整數</span>}
              </label>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || !valid || draft === null}>
            儲存
          </Button>
          {message && (
            <p role={message.ok ? "status" : "alert"} className={`text-xs ${message.ok ? "" : danger}`}>
              {message.text}
            </p>
          )}
        </div>
      </form>
    </section>
  )
}

/** 各伺服器每日用量（可展開看成員）、整把 key 今天的呼叫數，與上限設定。 */
export function OpsAiUsage() {
  const [day, setDay] = useState<string | null>(null)
  const fetcher = useCallback((signal: AbortSignal) => fetchAiUsage(day, signal), [day])
  const { data, error, failed } = useLoad(fetcher, { keepPrevious: true })

  if (isNotBotOwner(error)) return <OpsForbidden />
  if (failed && data === null) {
    return (
      <p className={muted}>
        <LoadError error={error}>無法載入用量，請稍後重新整理頁面再試。</LoadError>
      </p>
    )
  }
  if (data === null) return <p className={muted}>載入中…</p>

  const key = data.key_usage
  return (
    <>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p title={`太平洋日期 ${key.day}`} className={`text-sm tabular-nums ${key.calls >= key.limit ? danger : ""}`}>
            Gemini key 今日呼叫 {fmt.format(key.calls)}／{fmt.format(key.limit)}
          </p>
          <label className="flex items-center gap-2 text-sm">
            日期
            <Input
              type="date"
              value={day ?? data.day}
              onChange={(e) => setDay(e.target.value === "" ? null : e.target.value)}
            />
          </label>
        </div>
        {failed && (
          <p role="alert" className={`text-xs ${danger}`}>
            <LoadError error={error}>無法載入這一天的用量。</LoadError>
          </p>
        )}
        {data.guilds.length === 0 ? (
          <p className="border border-champagne/30 px-4 py-8 text-center">這一天沒有用量</p>
        ) : (
          <div className="overflow-x-auto border border-champagne/30">
            <table className="w-full text-sm tabular-nums">
              <thead className={muted}>
                <tr>
                  <th className="px-4 py-2 font-normal text-left">伺服器</th>
                  <th className="px-4 py-2 font-normal text-right">呼叫</th>
                  <th className="px-4 py-2 font-normal text-right">token</th>
                  <th className="px-4 py-2 font-normal text-right">被擋</th>
                  <th className="px-4 py-2 font-normal text-right">
                    <span className="sr-only">狀態</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.guilds.map((guild) => (
                  <GuildRows key={`${data.day}:${guild.id}`} guild={guild} day={data.day} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ConfigForm />
    </>
  )
}
