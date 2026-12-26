"use client"

import { createContext, useCallback, useContext, useState } from "react"

/** 執行一次寫入；完成前整頁的其他寫入與換查詢都停用 */
export type RunWrite = <T>(write: () => Promise<T>) => Promise<T>

const WriteContext = createContext<RunWrite | null>(null)

export const WriteLockProvider = WriteContext.Provider

/** `onTimeout`：寫入逾時、不知道後端有沒有做完時呼叫 */
export function useWriteLock(onTimeout: () => void): { locked: boolean; run: RunWrite } {
  const [locked, setLocked] = useState(false)
  const run = useCallback(
    async <T,>(write: () => Promise<T>) => {
      setLocked(true)
      try {
        return await write()
      } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") onTimeout()
        throw error
      } finally {
        setLocked(false)
      }
    },
    [onTimeout],
  )
  return { locked, run }
}

export function useWrite(): RunWrite {
  const run = useContext(WriteContext)
  if (!run) throw new Error("useWrite 要在 WriteLockProvider 裡使用")
  return run
}
