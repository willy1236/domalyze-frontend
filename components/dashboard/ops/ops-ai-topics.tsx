"use client"

import { type FormEvent, useCallback, useState } from "react"
import { Button, Input, Select } from "@/components/ui"
import { isNotBotOwner } from "@/lib/dashboard-ops"
import {
  type AiTopic,
  type AiTopicCategory,
  aiTopicErrorText,
  type AiTopicFilter,
  type AiTopicStats,
  type AiVersionGroup,
  analyzersDiffer,
  CATEGORY_LABELS,
  fetchAiTopic,
  fetchAiTopics,
  fetchAiTopicStats,
  fetchAiVersion,
  fetchAiVersions,
  ratioText,
  RESOLVED_LABELS,
  STATUS_LABELS,
} from "@/lib/dashboard-ops-ai-topics"
import { isValidId } from "@/lib/dashboard-ops-discord"
import { useLoad } from "@/lib/use-load"
import { OpsForbidden } from "./ops-forbidden"
import { LogTable } from "./ops-ai-logs"
import { Pager, usePager } from "./ops-ai-pager"

const muted = "text-gray-600 dark:text-gray-400"
const danger = "text-red-600 dark:text-red-400"
const th = "px-3 py-2 font-normal text-left"
const td = "px-3 py-2 align-top"
const toggle = "inline-flex items-center gap-2 text-left underline-offset-2 hover:underline hover:text-primary dark:hover:text-champagne"
const COLUMNS = 8

interface Filter extends AiTopicFilter {
  /** 與 version 並排比較的版本；空白表示不比較 */
  compare: string
}

const NO_FILTER: Filter = { guildId: "", category: "", version: "", compare: "" }

const dateTime = (iso: string) => new Date(iso).toLocaleString("zh-TW")

function Chevron({ open }: { open: boolean }) {
  return (
    <span aria-hidden className={`text-xs ${muted}`}>
      {open ? "▾" : "▸"}
    </span>
  )
}

function VersionOptions({ groups }: { groups: AiVersionGroup[] }) {
  return groups.map((group) => (
    <optgroup key={group.base_version} label={dateTime(group.first_seen_at)}>
      <option value={group.base_version}>
        全域 {group.base_version}（{group.topic_count}）
      </option>
      {group.versions.map((v) => (
        <option key={v.version} value={v.version}>
          {v.version}（{v.topic_count}）
        </option>
      ))}
    </optgroup>
  ))
}

function Filters({ groups, onApply }: { groups: AiVersionGroup[]; onApply: (filter: Filter) => void }) {
  const [draft, setDraft] = useState(NO_FILTER)
  const guildInvalid = draft.guildId.trim() !== "" && !isValidId(draft.guildId.trim())
  const set = (patch: Partial<Filter>) => setDraft((prev) => ({ ...prev, ...patch }))

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!guildInvalid) onApply({ ...draft, guildId: draft.guildId.trim() })
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <label className="block text-xs space-y-1">
        <span className="block">伺服器 ID</span>
        <Input
          className="w-56"
          inputMode="numeric"
          value={draft.guildId}
          aria-invalid={guildInvalid}
          onChange={(e) => set({ guildId: e.target.value })}
        />
      </label>
      <label className="block text-xs space-y-1">
        <span className="block">問題類別</span>
        <Select className="w-32" value={draft.category} onChange={(e) => set({ category: e.target.value as AiTopicCategory | "" })}>
          <option value="">全部</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      <label className="block text-xs space-y-1">
        <span className="block">設定版本</span>
        <Select
          className="w-52"
          value={draft.version}
          onChange={(e) => {
            const version = e.target.value
            set({ version, compare: version === "" || version === draft.compare ? "" : draft.compare })
          }}
        >
          <option value="">全部</option>
          <VersionOptions groups={groups} />
        </Select>
      </label>
      <label className="block text-xs space-y-1">
        <span className="block">比較版本</span>
        <Select className="w-52" value={draft.compare} disabled={draft.version === ""} onChange={(e) => set({ compare: e.target.value })}>
          <option value="">不比較</option>
          <VersionOptions groups={groups} />
        </Select>
      </label>
      <Button type="submit" disabled={guildInvalid || (draft.compare !== "" && draft.compare === draft.version)}>
        篩選
      </Button>
      {guildInvalid && <p className={`w-full text-xs ${danger}`}>ID 格式不正確</p>}
    </form>
  )
}

const STAT_ROWS: [string, (s: AiTopicStats) => string][] = [
  ["已分析話題", (s) => String(s.total)],
  ...Object.entries(CATEGORY_LABELS).map(
    ([key, label]): [string, (s: AiTopicStats) => string] => [
      `類別：${label}`,
      (s) => ratioText(s.categories[key as AiTopicCategory], s.total),
    ],
  ),
  ["沒解決", (s) => ratioText(s.unresolved, s.total)],
  ["糾正或重問", (s) => ratioText(s.corrected, s.total)],
  ["不滿", (s) => ratioText(s.dissatisfied, s.total)],
  ["略過", (s) => String(s.skipped)],
  ["分析失敗", (s) => String(s.failed)],
]

/** 目前篩選的統計；有 compare 時兩版並排 */
function Stats({ guildId, version, compare }: Filter) {
  const comparing = compare !== ""
  const fetcher = useCallback(
    (signal: AbortSignal) => {
      const versions = comparing ? [version, compare] : [version]
      return Promise.all(versions.map((v) => fetchAiTopicStats({ guildId, version: v, compare: comparing }, signal)))
    },
    [guildId, version, compare, comparing],
  )
  const { data, error, failed } = useLoad(fetcher)

  if (failed)
    return (
      <p role="alert" className={`text-xs ${danger}`}>
        {aiTopicErrorText(error) ?? "無法載入統計。"}
      </p>
    )
  if (data === null) return <p className={muted}>載入中…</p>

  return (
    <>
      {data.length === 2 && analyzersDiffer(data[0], data[1]) && (
        <p role="alert" className={`text-xs ${danger}`}>
          兩邊的分析器版本不同，數字不能直接比較
        </p>
      )}
      <div className="max-w-full overflow-x-auto">
        <table aria-label="統計" className="border border-champagne/30 text-sm tabular-nums">
          {comparing && (
            <thead className={muted}>
              <tr>
                <td />
                <th className={th}>{version}</th>
                <th className={th}>{compare}</th>
              </tr>
            </thead>
          )}
          <tbody>
            {STAT_ROWS.map(([label, value]) => (
              <tr key={label} className="border-t border-champagne/20">
                <th scope="row" className={`px-3 py-1 text-left font-normal ${muted}`}>
                  {label}
                </th>
                {data.map((stats, i) => (
                  <td key={i} className="min-w-32 px-3 py-1">
                    {value(stats)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

const SNAPSHOT_LABELS: Record<string, string> = {
  persona: "人格",
  supplement: "伺服器補充說明",
  serves_mcserver: "提供 Minecraft",
  rules: "規則",
  supplement_framing: "補充說明的標題與前言",
  tools: "tool",
  model: "模型",
  safety: "safety 門檻",
  chat_timeout: "主回覆逾時秒數",
  request_limit: "請求上限",
}

function VersionContent({ version }: { version: string }) {
  const fetcher = useCallback((signal: AbortSignal) => fetchAiVersion(version, signal), [version])
  const { data, error, failed } = useLoad(fetcher)

  if (failed) return <p className={`text-xs ${danger}`}>{aiTopicErrorText(error) ?? "無法載入版本內容。"}</p>
  if (data === null) return <p className={`text-xs ${muted}`}>載入中…</p>
  const keys = Object.keys(SNAPSHOT_LABELS).filter((key) => key in data.snapshot)
  return (
    <dl className="space-y-2 text-xs">
      {[...keys, ...Object.keys(data.snapshot).filter((key) => !(key in SNAPSHOT_LABELS))].map((key) => {
        const value = data.snapshot[key]
        return (
          <div key={key}>
            <dt className={muted}>{SNAPSHOT_LABELS[key] ?? key}</dt>
            <dd>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded border border-champagne/20 p-2">
                {value === null ? "—" : typeof value === "string" ? value : JSON.stringify(value, null, 2)}
              </pre>
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

function VersionItem({ version, label, firstSeen, count }: { version: string; label: string; firstSeen: string; count: number }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${toggle} flex-wrap`}>
        <Chevron open={open} />
        <span className="font-mono">{label}</span>
        <span className={`text-xs ${muted}`}>
          {dateTime(firstSeen)} · 話題 {count}
        </span>
      </button>
      {open && <VersionContent version={version} />}
    </div>
  )
}

function Versions({ groups }: { groups: AiVersionGroup[] }) {
  const [open, setOpen] = useState(false)
  if (groups.length === 0) return null
  return (
    <div className="space-y-2 text-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={toggle}>
        <Chevron open={open} />
        版本清單
      </button>
      {open && (
        <ul className="space-y-3 border border-champagne/30 p-3">
          {groups.map((group) => (
            <li key={group.base_version} className="space-y-2">
              <VersionItem
                version={group.base_version}
                label={`全域 ${group.base_version}`}
                firstSeen={group.first_seen_at}
                count={group.topic_count}
              />
              <ul className="space-y-2 pl-6">
                {group.versions.map((v) => (
                  <li key={v.version}>
                    <VersionItem version={v.version} label={v.version} firstSeen={v.first_seen_at} count={v.topic_count} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** 話題的原始對話；只能看，刪除回覆到對話紀錄頁 */
function TopicDetail({ topicId }: { topicId: string }) {
  const fetcher = useCallback((signal: AbortSignal) => fetchAiTopic(topicId, signal), [topicId])
  const { data, error, failed } = useLoad(fetcher)

  if (failed) return <p className={`text-xs ${danger}`}>{aiTopicErrorText(error) ?? "無法載入原始對話。"}</p>
  if (data === null) return <p className={`text-xs ${muted}`}>載入中…</p>
  return (
    <div className="space-y-2">
      {data.config_version !== null && (
        <p className={`text-xs ${muted}`}>
          版本 {data.config_version}
          {data.mixed_version && "（中途換版本）"}
        </p>
      )}
      {data.expired_count > 0 && <p className={`text-xs ${muted}`}>較早的 {data.expired_count} 則已超過 30 天</p>}
      {data.entries.length > 0 && <LogTable entries={data.entries} />}
    </div>
  )
}

function TopicRows({ topic }: { topic: AiTopic }) {
  const [open, setOpen] = useState(false)
  const flag = (value: boolean | null) => (value === null ? "—" : value ? "有" : "無")
  return (
    <>
      <tr className="border-t border-champagne/20">
        <td className={`${td} tabular-nums`}>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={toggle}>
            <Chevron open={open} />
            {dateTime(topic.started_at)}
          </button>
        </td>
        <td className={`${td} break-all`}>
          <p title={topic.guild_id}>{topic.guild_name ?? topic.guild_id}</p>
          <p title={topic.channel_id} className={muted}>
            #{topic.channel_name ?? topic.channel_id}
          </p>
        </td>
        <td className={`${td} tabular-nums`}>{topic.exchange_count ?? "—"}</td>
        <td className={`${td} whitespace-nowrap`}>{topic.resolved === null ? "—" : RESOLVED_LABELS[topic.resolved]}</td>
        <td className={td}>{flag(topic.corrected)}</td>
        <td className={td}>{flag(topic.dissatisfied)}</td>
        <td className={`${td} whitespace-nowrap`}>{topic.category === null ? "—" : CATEGORY_LABELS[topic.category]}</td>
        <td className={`${td} min-w-48 whitespace-pre-wrap break-words`}>
          {topic.status === "done" ? (
            topic.summary
          ) : (
            <span className={topic.status === "failed" ? danger : muted}>{STATUS_LABELS[topic.status]}</span>
          )}
        </td>
      </tr>
      {open && (
        <tr>
          {/* max-w-0 讓內層的寬表格自己捲動，不撐開話題表格 */}
          <td colSpan={COLUMNS} className="max-w-0 px-3 pb-3">
            <TopicDetail topicId={topic.id} />
          </td>
        </tr>
      )}
    </>
  )
}

/** 話題分析：統計與版本比較、設定版本內容、話題列表與原始對話。 */
export function OpsAiTopics() {
  const [filter, setFilter] = useState(NO_FILTER)
  const pager = usePager()
  const { offset } = pager
  const fetcher = useCallback((signal: AbortSignal) => fetchAiTopics(filter, offset, signal), [filter, offset])
  const { data, error, failed } = useLoad(fetcher, { keepPrevious: true })
  const versions = useLoad(fetchAiVersions)

  if (isNotBotOwner(error)) return <OpsForbidden />
  const groups = versions.data ?? []

  return (
    <section className="space-y-3">
      <Filters
        groups={groups}
        onApply={(next) => {
          setFilter(next)
          pager.reset()
        }}
      />
      {versions.failed && (
        <p role="alert" className={`text-xs ${danger}`}>
          無法載入設定版本。
        </p>
      )}
      <Stats {...filter} />
      <Versions groups={groups} />
      {failed && (
        <p role="alert" className={`text-xs ${danger}`}>
          {aiTopicErrorText(error) ?? "無法載入話題。"}
        </p>
      )}
      {data === null ? (
        !failed && <p className={muted}>載入中…</p>
      ) : data.entries.length === 0 ? (
        <p className="border border-champagne/30 px-4 py-8 text-center">沒有話題</p>
      ) : (
        <div className="overflow-x-auto border border-champagne/30">
          <table className="w-full text-sm">
            <thead className={muted}>
              <tr>
                <th className={th}>時間</th>
                <th className={th}>伺服器／頻道</th>
                <th className={th}>則數</th>
                <th className={th}>解決</th>
                <th className={th}>糾正或重問</th>
                <th className={th}>不滿</th>
                <th className={th}>類別</th>
                <th className={th}>摘要</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((topic) => (
                <TopicRows key={topic.id} topic={topic} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data !== null && <Pager label="話題分析分頁" pager={pager} count={data.entries.length} hasNext={data.has_next} />}
    </section>
  )
}
