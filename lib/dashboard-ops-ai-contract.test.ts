// ops AI 端點的 JSON 形狀契約。fixture 是後端的回應樣本：XingyuBot `starServer/dashboard/ops_ai*.py` 的 `_*_json`，
// 值取自 `tests/dashboard/test_ops_ai*.py`。後端改欄位時更新 fixture，這裡就會指出前端型別要跟著改哪裡。

import { describe, expect, it } from "vitest"
import type { AiBlock, AiChannel, AiGuild } from "./dashboard-ops-ai"
import fixture from "./dashboard-ops-ai-contract.fixture.json"
import type { AiSafetyEventDetail } from "./dashboard-ops-ai-events"
import type { AiLogEntry } from "./dashboard-ops-ai-logs"
import type { AiMemberMemories } from "./dashboard-ops-ai-memories"
import type {
  AiTopic,
  AiTopicDetail,
  AiTopicStats,
  AiVersionContent,
  AiVersionGroup,
} from "./dashboard-ops-ai-topics"
import type { AiMemberUsage, AiRuntimeConfig, AiUsage } from "./dashboard-ops-ai-usage"

type Kind<T> = T extends string ? "string" : T extends number ? "number" : T extends boolean ? "boolean" : never

/** 由 TS 型別推出的 schema 型別：欄位、陣列、可否 null 與型別不一致時 tsc 失敗 */
type Schema<T> = [T] extends [(infer E)[]]
  ? readonly [Schema<E>]
  : [T] extends [object]
    ? string extends keyof T
      ? "object"
      : { [K in keyof T]-?: Schema<T[K]> }
    : null extends T
      ? [NonNullable<T>] extends [(infer E)[]]
        ? { readonly orNull: readonly [Schema<E>] }
        : `${Kind<NonNullable<T>>}|null`
      : Kind<T>

type Node = string | readonly [Node] | { readonly orNull: Node } | { [key: string]: Node }

/** 回傳與 schema 不符的路徑 */
function mismatches(schema: Node, value: unknown, path: string): string[] {
  if (typeof schema === "string") {
    const [kind, nullable] = schema.split("|")
    return typeof value === kind || (nullable === "null" && value === null) ? [] : [`${path} 應為 ${schema}`]
  }
  if (Array.isArray(schema)) {
    if (!Array.isArray(value) || value.length === 0) return [`${path} 應為非空陣列`]
    return value.flatMap((item, i) => mismatches(schema[0], item, `${path}[${i}]`))
  }
  if ("orNull" in schema) return value === null ? [] : mismatches(schema.orNull as Node, value, path)
  if (typeof value !== "object" || value === null) return [`${path} 應為物件`]
  const fields = schema as { [key: string]: Node }
  const record = value as Record<string, unknown>
  return [...new Set([...Object.keys(fields), ...Object.keys(record)])].flatMap((key) => {
    if (!(key in record)) return [`${path}.${key} 回應缺少`]
    if (!(key in fields)) return [`${path}.${key} 前端型別沒有`]
    return mismatches(fields[key], record[key], `${path}.${key}`)
  })
}

const guild: Schema<AiGuild> = {
  id: "string",
  name: "string",
  icon_url: "string|null",
  enabled: "boolean",
  disabled_channels: [{ id: "string", name: "string" }],
}
const channel: Schema<AiChannel> = { id: "string", name: "string", type: "string", enabled: "boolean" }
const block: Schema<AiBlock> = { user_id: "string", name: "string|null", note: "string|null", blocked_at: "string" }
const usage: Schema<AiUsage> = {
  day: "string",
  key_usage: { day: "string", calls: "number", limit: "number" },
  guilds: [{ id: "string", name: "string|null", calls: "number", tokens: "number", limited: "number", at_limit: "boolean" }],
}
const memberUsage: Schema<AiMemberUsage> = {
  user_id: "string",
  name: "string|null",
  calls: "number",
  tokens: "number",
  limited: "number",
}
const config: Schema<AiRuntimeConfig> = {
  daily_token_limit: "number",
  per_minute_limit: "number",
  proactive_cooldown_seconds: "number",
  daily_call_limit: "number",
}
const logEntry: Schema<AiLogEntry> = {
  id: "string",
  at: "string",
  guild_id: "string",
  guild_name: "string|null",
  channel_id: "string",
  channel_name: "string|null",
  user_id: "string",
  user_name: "string|null",
  kind: "string",
  trigger_content: "string",
  reply_content: "string|null",
  reply_message_id: "string|null",
  outcome: "string",
  reply_deleted_at: "string|null",
  failure_kind: "string|null",
  sent_requests: "number|null",
  input_tokens: "number|null",
  output_tokens: "number|null",
  duration_ms: "number|null",
  config_version: "string|null",
  base_version: "string|null",
  tool_calls: { orNull: [{ name: "string", args: "string", result: "string", ok: "boolean" }] },
}
const topic: Schema<AiTopic> = {
  id: "string",
  guild_id: "string",
  guild_name: "string|null",
  channel_id: "string",
  channel_name: "string|null",
  started_at: "string",
  ended_at: "string",
  row_count: "number",
  exchange_count: "number|null",
  config_version: "string|null",
  mixed_version: "boolean",
  analyzer_version: "string|null",
  status: "string",
  resolved: "string|null",
  corrected: "boolean|null",
  dissatisfied: "boolean|null",
  category: "string|null",
  summary: "string|null",
  analyzed_at: "string|null",
}
const topicDetail: Schema<AiTopicDetail> = { ...topic, entries: [logEntry], expired_count: "number" }
const topicStats: Schema<AiTopicStats> = {
  total: "number",
  categories: { none: "number", tool: "number", persona: "number", knowledge: "number", other: "number" },
  unresolved: "number",
  corrected: "number",
  dissatisfied: "number",
  skipped: "number",
  failed: "number",
  analyzer_versions: ["string"],
}
const versionGroup: Schema<AiVersionGroup> = {
  base_version: "string",
  first_seen_at: "string",
  topic_count: "number",
  versions: [{ version: "string", first_seen_at: "string", topic_count: "number" }],
}
const versionContent: Schema<AiVersionContent> = {
  version: "string",
  base_version: "string",
  first_seen_at: "string",
  snapshot: "object",
}
const safetyEvent: Schema<AiSafetyEventDetail> = {
  id: "string",
  at: "string",
  kind: "string",
  guild_id: "string",
  guild_name: "string|null",
  channel_id: "string",
  channel_name: "string|null",
  user_id: "string|null",
  user_name: "string|null",
  trigger_message_id: "string",
  message_url: "string",
  reason: "string|null",
  context: "string",
  detail: "string",
}
const memories: Schema<AiMemberMemories> = {
  disabled: "boolean",
  memories: [
    {
      id: "string",
      content: "string",
      source_guild_id: "string",
      source_guild_name: "string|null",
      created_at: "string",
    },
  ],
  styles: [
    { ref: "string", guild_id: "string", guild_name: "string|null", kind: "string", text: "string", source: "string" },
  ],
}

const SCHEMAS: Record<keyof typeof fixture, Node> = {
  AiGuild: guild,
  AiChannel: channel,
  AiBlock: block,
  AiUsage: usage,
  AiMemberUsage: memberUsage,
  AiRuntimeConfig: config,
  AiLogEntry: logEntry,
  AiTopic: topic,
  AiTopicDetail: topicDetail,
  AiTopicStats: topicStats,
  AiVersionGroup: versionGroup,
  AiVersionContent: versionContent,
  AiSafetyEventDetail: safetyEvent,
  AiMemberMemories: memories,
}

describe("ops AI 回應形狀", () => {
  it.each(Object.entries(fixture))("%s 的欄位與前端型別一致", (name, samples) => {
    expect(mismatches([SCHEMAS[name as keyof typeof fixture]], samples, name)).toEqual([])
  })
})
