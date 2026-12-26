"use client"

import { createContext, useCallback, useContext, useState } from "react"

/** 執行一次寫入；完成前整頁的其他寫入與換查詢都停用 */
export type RunWrite = <T>(write: () => Promise<T>) => Promise<T>

const WriteContext = createContext<RunWrite | null>(null)

export const WriteLockProvider = WriteContext.Provider

export function useWriteLock(): { locked: boolean; run: RunWrite } {
  const [locked, setLocked] = useState(false)
  const run = useCallback(async <T,>(write: () => Promise<T>) => {
    setLocked(true)
    try {
      return await write()
    } finally {
      setLocked(false)
    }
  }, [])
  return { locked, run }
}

export function useWrite(): RunWrite {
  const run = useContext(WriteContext)
  if (!run) throw new Error("useWrite 要在 WriteLockProvider 裡使用")
  return run
}
