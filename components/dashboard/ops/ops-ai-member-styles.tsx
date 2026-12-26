"use client"

import { type FormEvent, useState } from "react"
import { LabelWithCount } from "@/components/dashboard/char-count"
import { LoadError } from "@/components/dashboard/load-error"
import { Button, Input, Select } from "@/components/ui"
import { DashboardApiError } from "@/lib/dashboard-api"
import { fetchAiGuilds } from "@/lib/dashboard-ops-ai"
import {
  AI_STYLE_LABELS,
  AI_STYLE_MAX,
  AI_TONES,
  type AiStyle,
  type AiStyleGroup,
  type AiStyleKind,
  addAiStyle,
  aiMemoryErrorText,
  aiStyleFieldError,
  aiStyleLength,
  deleteAiStyle,
  editAiStyle,
  groupAiStyles,
  upsertAiStyle,
} from "@/lib/dashboard-ops-ai-memories"
import { useLoad } from "@/lib/use-load"
import { DeleteButton } from "./ops-ai-delete-button"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"

const KINDS: AiStyleKind[] = ["address", "tone", "joke"]
const EMPTY = { address: "", tone: "", joke: "" }

const tooLong = (kind: AiStyleKind, value: string) => kind !== "tone" && aiStyleLength(value) > AI_STYLE_MAX[kind]

function ErrorLine({ text }: { text: string | null | undefined }) {
  if (!text) return null
  return (
    <p role="alert" className={`text-xs ${danger}`}>
      {text}
    </p>
  )
}

interface FieldProps {
  kind: AiStyleKind
  value: string
  onChange: (value: string) => void
  error: string | null | undefined
  /** 語氣下拉選單的空值選項；不給就只能在三種語氣裡選 */
  emptyTone?: string
}

/** 單一相處方式的輸入欄位與它的錯誤訊息 */
function StyleField({ kind, value, onChange, error, emptyTone }: FieldProps) {
  return (
    <div className="space-y-1 min-w-0">
      <label className="block text-xs space-y-1">
        {kind === "tone" ? (
          <>
            <span className="block">{AI_STYLE_LABELS[kind]}</span>
            <Select value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)}>
              {emptyTone !== undefined && <option value="">{emptyTone}</option>}
              {AI_TONES.map((tone) => (
                <option key={tone} value={tone}>
                  {tone}
                </option>
              ))}
            </Select>
          </>
        ) : (
          <>
            <LabelWithCount used={aiStyleLength(value)} max={AI_STYLE_MAX[kind]}>
              {AI_STYLE_LABELS[kind]}
            </LabelWithCount>
            <Input
              className="w-full"
              value={value}
              aria-invalid={!!error || tooLong(kind, value)}
              onChange={(e) => onChange(e.target.value)}
            />
          </>
        )}
      </label>
      <ErrorLine text={error} />
    </div>
  )
}

interface WriteProps {
  userId: string
  disabled: boolean
  /** 寫入成功後更新清單 */
  onChange: (update: (styles: AiStyle[]) => AiStyle[]) => void
  /** 寫入時才發現成員已關閉記憶 */
  onDisabled: () => void
}

function AddForm({ userId, disabled, onChange, onDisabled }: WriteProps) {
  const guilds = useLoad(fetchAiGuilds)
  const [guildId, setGuildId] = useState("")
  const [values, setValues] = useState(EMPTY)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AiStyleKind, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const filled = KINDS.filter((kind) => values[kind].trim() !== "")

  function setValue(kind: AiStyleKind, value: string) {
    setValues((prev) => ({ ...prev, [kind]: value }))
    setFieldErrors((prev) => ({ ...prev, [kind]: undefined }))
  }

  // 一欄一次寫入：成功的欄位清空，被退回的留著原值與原因
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setFieldErrors({})
    for (const kind of filled) {
      try {
        const saved = await addAiStyle(userId, { guild_id: guildId, kind, text: values[kind] })
        onChange((styles) => upsertAiStyle(styles, saved))
        setValues((prev) => ({ ...prev, [kind]: "" }))
      } catch (err) {
        const reason = aiStyleFieldError(err)
        if (reason !== null) {
          setFieldErrors((prev) => ({ ...prev, [kind]: reason }))
          continue
        }
        setError(aiMemoryErrorText(err))
        if (err instanceof DashboardApiError && err.code === "memory_disabled") onDisabled()
        break
      }
    }
    setBusy(false)
  }

  return (
    <form aria-label="新增相處方式" onSubmit={(e) => void submit(e)} className="space-y-2">
      <fieldset
        disabled={disabled || busy}
        className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,8rem)_minmax(0,2fr)_auto] lg:items-start"
      >
        <label className="block text-xs space-y-1 min-w-0">
          <span className="block">伺服器</span>
          <Select value={guildId} onChange={(e) => setGuildId(e.target.value)}>
            <option value="">選擇伺服器</option>
            {guilds.data?.guilds.map((guild) => (
              <option key={guild.id} value={guild.id}>
                {guild.name}
              </option>
            ))}
          </Select>
        </label>
        <StyleField kind="address" value={values.address} onChange={(v) => setValue("address", v)} error={fieldErrors.address} />
        <StyleField kind="tone" value={values.tone} onChange={(v) => setValue("tone", v)} error={fieldErrors.tone} emptyTone="—" />
        <StyleField kind="joke" value={values.joke} onChange={(v) => setValue("joke", v)} error={fieldErrors.joke} />
        <Button
          type="submit"
          className="lg:mt-5"
          disabled={guildId === "" || filled.length === 0 || filled.some((kind) => tooLong(kind, values[kind]))}
        >
          新增
        </Button>
      </fieldset>
      {guilds.failed && (
        <p role="alert" className={`text-xs ${danger}`}>
          <LoadError error={guilds.error}>無法載入伺服器清單，請稍後重新查詢。</LoadError>
        </p>
      )}
      <ErrorLine text={error} />
    </form>
  )
}

interface RowProps extends WriteProps {
  item: AiStyle
  guildLabel: string
  onStale: () => void
}

function StyleRow({ userId, item, guildLabel, disabled, onChange, onDisabled, onStale }: RowProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const label = AI_STYLE_LABELS[item.kind]

  function cancel() {
    setDraft(null)
    setFieldError(null)
    if (error === null) return
    // 失敗的原因可能是清單過時
    setError(null)
    onStale()
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (draft === null) return
    setBusy(true)
    setFieldError(null)
    setError(null)
    try {
      const saved = await editAiStyle(userId, item.ref, draft)
      setDraft(null)
      onChange((styles) => upsertAiStyle(styles, saved, item.ref))
    } catch (err) {
      const reason = aiStyleFieldError(err)
      setFieldError(reason)
      if (reason === null) setError(aiMemoryErrorText(err))
      if (err instanceof DashboardApiError && err.code === "memory_disabled") onDisabled()
    } finally {
      setBusy(false)
    }
  }

  if (draft !== null) {
    return (
      <li className="py-2">
        <form onSubmit={(e) => void save(e)} className="space-y-2">
          <fieldset disabled={busy} className="space-y-2">
            <StyleField
              kind={item.kind}
              value={draft}
              onChange={(v) => {
                setDraft(v)
                setFieldError(null)
              }}
              error={fieldError}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={disabled || draft.trim() === "" || tooLong(item.kind, draft)}>
                儲存
              </Button>
              <Button type="button" size="sm" onClick={cancel}>
                取消
              </Button>
            </div>
          </fieldset>
          <ErrorLine text={error} />
        </form>
      </li>
    )
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
      <span className={`shrink-0 text-xs ${muted}`}>{label}</span>
      <span className="min-w-24 flex-1 text-sm break-words">{item.text}</span>
      <span className={`shrink-0 text-xs ${muted}`}>{item.source === "owner" ? "bot 擁有者" : "本人"}</span>
      <span className="ml-auto flex shrink-0 gap-2">
        <Button type="button" size="sm" disabled={disabled} onClick={() => setDraft(item.text)}>
          修改
        </Button>
        <DeleteButton
          label="刪除"
          title="刪除這項相處方式？"
          summary={`${guildLabel}\n${label}：${item.text}`}
          onDelete={() => deleteAiStyle(userId, item.ref)}
          onDeleted={() => onChange((styles) => styles.filter((s) => s.ref !== item.ref))}
          onAbandoned={onStale}
        />
      </span>
    </li>
  )
}

function Guild({ group, ...props }: Omit<RowProps, "item" | "guildLabel"> & { group: AiStyleGroup }) {
  const name = group.guildName ?? group.guildId
  return (
    <li className="border border-champagne/30 px-4 py-3 min-w-0">
      <h3 className="truncate" title={group.guildId}>
        {name}
      </h3>
      <ul className="mt-1 divide-y divide-champagne/20">
        {group.items.map((item) => (
          <StyleRow key={item.ref} item={item} guildLabel={name} {...props} />
        ))}
      </ul>
    </li>
  )
}

/** 成員在各伺服器的相處方式：新增、修改、刪除。關閉記憶的成員只能刪除。 */
export function OpsAiMemberStyles({ styles, onStale, ...props }: WriteProps & { styles: AiStyle[]; onStale: () => void }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-serif">相處方式</h2>
      <AddForm {...props} />
      {styles.length === 0 ? (
        <p className="border border-champagne/30 px-4 py-8 text-center">沒有相處方式</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 md:items-start">
          {groupAiStyles(styles).map((group) => (
            <Guild key={group.guildId} group={group} onStale={onStale} {...props} />
          ))}
        </ul>
      )}
    </section>
  )
}
