"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  OPS_AI_EVENTS_PATH,
  OPS_AI_LOGS_PATH,
  OPS_AI_MEMORIES_PATH,
  OPS_AI_PATH,
  OPS_AI_TOPICS_PATH,
  OPS_AI_USAGE_PATH,
} from "@/lib/dashboard-ops-ai"

const TABS = [
  { href: OPS_AI_PATH, label: "伺服器與封鎖", active: (p: string) => p === OPS_AI_PATH },
  { href: OPS_AI_USAGE_PATH, label: "用量", active: (p: string) => p.startsWith(OPS_AI_USAGE_PATH) },
  { href: OPS_AI_LOGS_PATH, label: "對話紀錄", active: (p: string) => p.startsWith(OPS_AI_LOGS_PATH) },
  { href: OPS_AI_TOPICS_PATH, label: "話題分析", active: (p: string) => p.startsWith(OPS_AI_TOPICS_PATH) },
  { href: OPS_AI_EVENTS_PATH, label: "可疑事件", active: (p: string) => p.startsWith(OPS_AI_EVENTS_PATH) },
  { href: OPS_AI_MEMORIES_PATH, label: "成員記憶", active: (p: string) => p.startsWith(OPS_AI_MEMORIES_PATH) },
]

/** AI 分頁內的子分頁。 */
export function OpsAiTabs() {
  const pathname = usePathname()
  return (
    <nav aria-label="AI" className="flex flex-wrap gap-x-4 gap-y-2 border-b border-primary/15 dark:border-champagne/20 text-sm">
      {TABS.map((tab) => {
        const active = tab.active(pathname)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-1 pb-2 outline-none hover:text-primary dark:hover:text-champagne focus-visible:ring-2 focus-visible:ring-primary dark:focus-visible:ring-champagne ${
              active
                ? "border-primary dark:border-champagne text-primary dark:text-silver"
                : "border-transparent text-gray-600 dark:text-gray-400"
            }`}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
