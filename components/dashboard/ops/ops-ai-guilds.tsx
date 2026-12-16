"use client"

import { useCallback, useState } from "react"
import { Button } from "@/components/ui"
import { isNotBotOwner } from "@/lib/dashboard-ops"
import {
  type AiGuild,
  aiActionErrorText,
  channelTypeLabel,
  fetchAiChannels,
  fetchAiGuilds,
  setAiChannelEnabled,
  setAiGuildEnabled,
} from "@/lib/dashboard-ops-ai"
import { useLoad } from "@/lib/use-load"
import { OpsAiBlocks } from "./ops-ai-blocks"
import { OpsForbidden } from "./ops-forbidden"
import { LoadError } from "@/components/dashboard/load-error"

const muted = "text-gray-600 dark:text-gray-400"

function ErrorLine({ text }: { text: string | null }) {
  if (text === null) return null
  return (
    <p role="alert" className="text-xs text-red-600 dark:text-red-400">
      {text}
    </p>
  )
}

function GuildIcon({ guild }: { guild: AiGuild }) {
  if (guild.icon_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={guild.icon_url} alt="" width={36} height={36} className="size-9 shrink-0 rounded-full" />
  }
  return (
    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 dark:bg-champagne/15 text-sm">
      {guild.name.slice(0, 1)}
    </span>
  )
}

/** 展開後的頻道開關；每次切換後通知清單重新載入，收合時的「已關閉」才會跟著更新 */
function ChannelSwitches({ guild, onChanged }: { guild: AiGuild; onChanged: () => Promise<void> }) {
  const fetcher = useCallback((signal: AbortSignal) => fetchAiChannels(guild.id, signal), [guild.id])
  const { data, error: loadError, failed, setData } = useLoad(fetcher)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function toggle(channelId: string, enabled: boolean) {
    setBusyId(channelId)
    setError(null)
    try {
      await setAiChannelEnabled(guild.id, channelId, enabled)
      setData((prev) => prev && { channels: prev.channels.map((c) => (c.id === channelId ? { ...c, enabled } : c)) })
      await onChanged()
    } catch (e) {
      setError(aiActionErrorText(e))
    } finally {
      setBusyId(null)
    }
  }

  if (failed) {
    return (
      <p className={`text-xs ${muted}`}>
        <LoadError error={loadError}>無法載入頻道，請稍後再試。</LoadError>
      </p>
    )
  }
  if (data === null) return <p className={`text-xs ${muted}`}>載入中…</p>
  return (
    <div className="space-y-2">
      {data.channels.length === 0 ? (
        <p className={`text-xs ${muted}`}>沒有可設定的頻道</p>
      ) : (
        <ul className="grid gap-1 sm:grid-cols-2">
          {data.channels.map((channel) => (
            <li key={channel.id}>
              <label className="flex items-center gap-2 text-sm min-w-0">
                <input
                  type="checkbox"
                  checked={channel.enabled}
                  disabled={busyId !== null}
                  onChange={(e) => void toggle(channel.id, e.target.checked)}
                />
                <span className="truncate">{channel.name}</span>
                <span className={`shrink-0 text-xs ${muted}`}>{channelTypeLabel(channel.type)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <ErrorLine text={error} />
    </div>
  )
}

function GuildRow({ guild, onChanged }: { guild: AiGuild; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function toggle(enabled: boolean) {
    setBusy(true)
    setError(null)
    try {
      await setAiGuildEnabled(guild.id, enabled)
      await onChanged()
    } catch (e) {
      setError(aiActionErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="border border-champagne/30 px-4 py-3 space-y-2 min-w-0">
      <div className="flex items-center gap-3 min-w-0">
        <GuildIcon guild={guild} />
        <div className="min-w-0 flex-1">
          <p className="truncate">{guild.name}</p>
          {guild.disabled_channels.length > 0 && (
            <p className={`text-xs ${muted} truncate`}>
              已關閉：{guild.disabled_channels.map((c) => c.name).join("、")}
            </p>
          )}
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <input type="checkbox" checked={guild.enabled} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
          開放
        </label>
        <Button type="button" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          頻道
        </Button>
      </div>
      {open && <ChannelSwitches guild={guild} onChanged={onChanged} />}
      <ErrorLine text={error} />
    </li>
  )
}

/**
 * bot 所在的伺服器與各自的 AI 開關，展開可開關單一頻道；下方接封鎖清單。
 * 封鎖清單等伺服器清單有結果後才載入，不是 owner 時只顯示一次 OpsForbidden。
 * 伺服器清單載入失敗（例如 bot 未就緒）時封鎖清單仍可用，後端的 /blocks 不需要 bot。
 */
export function OpsAiGuilds() {
  const { data, error, failed, reload } = useLoad(fetchAiGuilds, { keepPrevious: true })

  if (isNotBotOwner(error)) return <OpsForbidden />
  if (failed) {
    return (
      <>
        <p className={muted}>
          <LoadError error={error}>無法載入伺服器清單，請稍後重新整理頁面再試。</LoadError>
        </p>
        <OpsAiBlocks />
      </>
    )
  }
  if (data === null) return <p className={muted}>載入中…</p>

  const enabledCount = data.guilds.filter((g) => g.enabled).length
  return (
    <>
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-lg font-serif">伺服器</h2>
          <p className={`text-sm ${muted}`}>
            {enabledCount}／{data.guilds.length} 個開放
          </p>
        </div>
        {data.guilds.length === 0 ? (
          <p className="border border-champagne/30 px-4 py-8 text-center">還沒有加入任何伺服器</p>
        ) : (
          <ul className="grid gap-3">
            {data.guilds.map((guild) => (
              <GuildRow key={guild.id} guild={guild} onChanged={reload} />
            ))}
          </ul>
        )}
      </section>
      <OpsAiBlocks />
    </>
  )
}
