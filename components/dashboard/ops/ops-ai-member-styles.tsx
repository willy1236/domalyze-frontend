"use client"

import { type FormEvent, useEffect, useRef, useState } from "react"
import { LabelWithCount } from "@/components/dashboard/char-count"
import { LoadError } from "@/components/dashboard/load-error"
import { Button, Input, Select } from "@/components/ui"
import { DashboardApiError } from "@/lib/dashboard-api"
import { type AiGuild, fetchAiGuilds } from "@/lib/dashboard-ops-ai"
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
import { type Load, useLoad } from "@/lib/use-load"
import { DeleteButton } from "./ops-ai-delete-button"
import { useWrite } from "./ops-ai-write-lock"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"

const KINDS: AiStyleKind[] = ["address", "tone", "joke"]

/** 重名的伺服器附上 ID，才分得出寫到哪一個 */
function guildLabeler(guilds: { id: string; name: string }[]) {
  const ids = new Map<string, Set<string>>()
  for (const { id, name } of guilds) ids.set(name, (ids.get(name) ?? new Set()).add(id))
  return (id: string, name: string) => ((ids.get(name)?.size ?? 0) > 1 ? `${name}（${id}）` : name)
}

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
  onBlur?: () => void
  error: string | null | undefined
  /** 語氣下拉選單的空值選項；不給就只能在三種語氣裡選 */
  emptyTone?: string
}

/** 單一相處方式的輸入欄位與它的錯誤訊息 */
function StyleField({ kind, value, onChange, onBlur, error, emptyTone }: FieldProps) {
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
              onBlur={onBlur}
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

interface FormProps extends WriteProps {
  styles: AiStyle[]
  guilds: Load<{ guilds: AiGuild[] }>
  guildLabel: (id: string, name: string) => string
}

/** 選了伺服器後，稱呼與語氣帶入目前的值，只送改過的欄位；梗欄用來新增 */
function StyleForm({ userId, styles, guilds, guildLabel, disabled, onChange, onDisabled }: FormProps) {
  const write = useWrite()
  const [guildId, setGuildId] = useState("")
  // 只記使用者改過的欄位，其餘跟著清單顯示
  const [drafts, setDrafts] = useState<Partial<Record<AiStyleKind, string>>>({})
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AiStyleKind, string>>>({})
  const [error, setError] = useState<string | null>(null)
  // 離開頁面後批次裡剩下的欄位不能再送：使用者可能已經在新頁面刪掉全部
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const current = (kind: AiStyleKind) =>
    kind === "joke" ? "" : (styles.find((s) => s.guild_id === guildId && s.kind === kind)?.text ?? "")
  const value = (kind: AiStyleKind) => drafts[kind] ?? current(kind)
  // 清空已帶入的值不算改動：刪除只走刪除鈕
  const changed = KINDS.filter((kind) => {
    const draft = drafts[kind]?.trim()
    return !!draft && draft !== current(kind)
  })

  function setDraft(kind: AiStyleKind, draft: string | undefined) {
    // 改回原值就不留草稿，之後清單變動才不會把舊值當成新的修改
    setDrafts((prev) => ({ ...prev, [kind]: draft === current(kind) ? undefined : draft }))
    setFieldErrors((prev) => ({ ...prev, [kind]: undefined }))
  }

  function selectGuild(id: string) {
    setGuildId(id)
    setDrafts((prev) => ({ joke: prev.joke }))
    setFieldErrors({})
    setError(null)
  }

  // 一欄一次寫入：成功的欄位回到清單上的值，被退回的留著原值與原因
  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    // 只接欄位的退回原因；其他錯誤要穿過 `write`，寫入鎖才看得到逾時
    try {
      await write(async () => {
        for (const kind of changed) {
          if (!mounted.current) return
          try {
            const saved = await addAiStyle(userId, { guild_id: guildId, kind, text: value(kind) })
            onChange((list) => upsertAiStyle(list, saved))
            setDraft(kind, undefined)
          } catch (err) {
            const reason = aiStyleFieldError(err)
            if (reason === null) throw err
            setFieldErrors((prev) => ({ ...prev, [kind]: reason }))
          }
        }
      })
    } catch (err) {
      setError(aiMemoryErrorText(err))
      if (err instanceof DashboardApiError && err.code === "memory_disabled") onDisabled()
    }
  }

  const field = (kind: AiStyleKind) => (
    <StyleField
      kind={kind}
      value={value(kind)}
      onChange={(v) => setDraft(kind, v)}
      // 清空或只差前後空白的草稿在離開欄位時丟掉；清空後還原看得出沒有刪掉
      onBlur={() => {
        const draft = drafts[kind]?.trim()
        if (draft === "" || draft === current(kind)) setDraft(kind, undefined)
      }}
      error={fieldErrors[kind]}
      emptyTone={current("tone") ? undefined : "—"}
    />
  )

  return (
    <form aria-label="設定相處方式" onSubmit={(e) => void submit(e)} className="space-y-2">
      <fieldset
        disabled={disabled}
        className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_minmax(0,8rem)_minmax(0,2fr)_auto] lg:items-start"
      >
        <label className="block text-xs space-y-1 min-w-0">
          <span className="block">伺服器</span>
          <Select value={guildId} onChange={(e) => selectGuild(e.target.value)}>
            <option value="">選擇伺服器</option>
            {guilds.data?.guilds.map((guild) => (
              <option key={guild.id} value={guild.id}>
                {guildLabel(guild.id, guild.name)}
              </option>
            ))}
          </Select>
        </label>
        {field("address")}
        {field("tone")}
        {field("joke")}
        <Button
          type="submit"
          className="lg:mt-5"
          disabled={guildId === "" || changed.length === 0 || changed.some((kind) => tooLong(kind, value(kind)))}
        >
          儲存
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
  const write = useWrite()
  const [draft, setDraft] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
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
    setFieldError(null)
    setError(null)
    try {
      await write(async () => {
        const saved = await editAiStyle(userId, item.ref, draft)
        setDraft(null)
        onChange((styles) => upsertAiStyle(styles, saved, item.ref))
      })
    } catch (err) {
      const reason = aiStyleFieldError(err)
      setFieldError(reason)
      if (reason === null) setError(aiMemoryErrorText(err))
      if (err instanceof DashboardApiError && err.code === "memory_disabled") onDisabled()
    }
  }

  if (draft !== null) {
    return (
      <li className="py-2">
        <form onSubmit={(e) => void save(e)} className="space-y-2">
          <div className="space-y-2">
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
          </div>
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

function Guild({ group, name, ...props }: Omit<RowProps, "item" | "guildLabel"> & { group: AiStyleGroup; name: string }) {
  return (
    <li className="border border-champagne/30 px-4 py-3 min-w-0">
      <h3 className="break-words" title={group.guildId}>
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
  const guilds = useLoad(fetchAiGuilds)
  const groups = groupAiStyles(styles)
  const guildLabel = guildLabeler([
    ...(guilds.data?.guilds ?? []),
    ...groups.flatMap((g) => (g.guildName === null ? [] : [{ id: g.guildId, name: g.guildName }])),
  ])

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-serif">相處方式</h2>
      <StyleForm styles={styles} guilds={guilds} guildLabel={guildLabel} {...props} />
      {styles.length === 0 ? (
        <p className="border border-champagne/30 px-4 py-8 text-center">沒有相處方式</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 md:items-start">
          {groups.map((group) => (
            <Guild
              key={group.guildId}
              group={group}
              name={group.guildName === null ? group.guildId : guildLabel(group.guildId, group.guildName)}
              onStale={onStale}
              {...props}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
