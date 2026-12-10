"use client"

import { useState } from "react"
import { Button } from "@/components/ui"

/**
 * 以 offset 分頁、後端只回 has_next 的列表用。下一頁從「目前 offset + 這頁筆數」開始，
 * 走過的 offset 記成堆疊供上一頁使用，所以不必知道後端的每頁筆數。
 */
export function usePager() {
  const [starts, setStarts] = useState([0])
  const offset = starts[starts.length - 1]
  return {
    offset,
    page: starts.length,
    next: (count: number) => setStarts([...starts, offset + count]),
    prev: () => setStarts(starts.length > 1 ? starts.slice(0, -1) : starts),
    reset: () => setStarts([0]),
  }
}

export function Pager({
  label,
  pager,
  count,
  hasNext,
}: {
  label: string
  pager: ReturnType<typeof usePager>
  count: number
  hasNext: boolean
}) {
  if (pager.page === 1 && !hasNext) return null
  return (
    <nav aria-label={label} className="flex items-center gap-3">
      <Button type="button" size="sm" disabled={pager.page === 1} onClick={pager.prev}>
        上一頁
      </Button>
      <span className="text-sm tabular-nums">第 {pager.page} 頁</span>
      <Button type="button" size="sm" disabled={!hasNext} onClick={() => pager.next(count)}>
        下一頁
      </Button>
    </nav>
  )
}
