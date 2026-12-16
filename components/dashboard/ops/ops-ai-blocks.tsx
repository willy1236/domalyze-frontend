"use client"

import { type FormEvent, useState } from "react"
import { LabelWithCount } from "@/components/dashboard/char-count"
import { Button, Input } from "@/components/ui"
import { isNotBotOwner } from "@/lib/dashboard-ops"
import {
  AI_BLOCK_NOTE_MAX,
  type AiBlock,
  aiActionErrorText,
  blockAiUser,
  fetchAiBlocks,
  unblockAiUser,
} from "@/lib/dashboard-ops-ai"
import { discordUserUrl, isValidId } from "@/lib/dashboard-ops-discord"
import { useLoad } from "@/lib/use-load"
import { OpsForbidden } from "./ops-forbidden"
import { LoadError } from "@/components/dashboard/load-error"

const muted = "text-gray-600 dark:text-gray-400"
const linkClass = "underline-offset-2 hover:underline hover:text-primary dark:hover:text-champagne"

function ErrorLine({ text }: { text: string | null }) {
  if (text === null) return null
  return (
    <p role="alert" className="text-xs text-red-600 dark:text-red-400">
      {text}
    </p>
  )
}

function BlockForm({ onDone }: { onDone: () => Promise<void> }) {
  const [userId, setUserId] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = userId.trim()
  const used = note.trim().length
  const idInvalid = id !== "" && !isValidId(id)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await blockAiUser(id, note.trim() === "" ? null : note.trim())
      setUserId("")
      setNote("")
      await onDone()
    } catch (err) {
      setError(aiActionErrorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-end">
      <label className="block text-xs space-y-1">
        <span className="block">使用者 ID</span>
        <Input className="w-full" inputMode="numeric" value={userId} onChange={(e) => setUserId(e.target.value)} disabled={busy} />
      </label>
      <label className="block text-xs space-y-1">
        <LabelWithCount used={used} max={AI_BLOCK_NOTE_MAX}>
          備註
        </LabelWithCount>
        <Input className="w-full" value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} />
      </label>
      <Button type="submit" variant="danger" disabled={busy || id === "" || idInvalid || used > AI_BLOCK_NOTE_MAX}>
        封鎖
      </Button>
      {idInvalid && <p className="text-xs text-red-600 dark:text-red-400 sm:col-span-3">ID 格式不正確</p>}
      <div className="sm:col-span-3 empty:hidden">
        <ErrorLine text={error} />
      </div>
    </form>
  )
}

function BlockRow({ block, onChanged }: { block: AiBlock; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function unblock() {
    setBusy(true)
    setError(null)
    try {
      await unblockAiUser(block.user_id)
      await onChanged()
    } catch (e) {
      setError(aiActionErrorText(e))
      setBusy(false)
    }
  }

  return (
    <li className="border border-champagne/30 px-4 py-3 space-y-1 min-w-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="min-w-0 flex-1">
          <p className="truncate">
            <a href={discordUserUrl(block.user_id)} target="_blank" rel="noopener noreferrer" className={linkClass}>
              {block.name ?? block.user_id}
            </a>
          </p>
          <p className={`text-xs ${muted} truncate`}>
            {block.name !== null && `${block.user_id}・`}
            {new Date(block.blocked_at).toLocaleString("zh-TW")}
          </p>
        </div>
        <Button type="button" size="sm" disabled={busy} onClick={() => void unblock()}>
          解除
        </Button>
      </div>
      {block.note && <p className="text-sm break-words">{block.note}</p>}
      <ErrorLine text={error} />
    </li>
  )
}

/** 被封鎖、在任何伺服器都不會得到 AI 回應的成員。 */
export function OpsAiBlocks() {
  const { data, error, failed, reload } = useLoad(fetchAiBlocks, { keepPrevious: true })

  if (isNotBotOwner(error)) return <OpsForbidden />
  if (failed) {
    return (
      <p className={muted}>
        <LoadError error={error}>無法載入封鎖清單，請稍後重新整理頁面再試。</LoadError>
      </p>
    )
  }
  if (data === null) return <p className={muted}>載入中…</p>

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-serif">封鎖</h2>
      <BlockForm onDone={reload} />
      {data.blocks.length === 0 ? (
        <p className="border border-champagne/30 px-4 py-8 text-center">沒有封鎖的成員</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.blocks.map((block) => (
            <BlockRow key={block.user_id} block={block} onChanged={reload} />
          ))}
        </ul>
      )}
    </section>
  )
}
