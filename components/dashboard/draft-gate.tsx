"use client"

import { useEffect, useState, type ReactNode } from "react"
import { endDraftRestore, hasDrafts, verifyDraftUser } from "@/lib/dashboard-draft"

/**
 * 包在會還原草稿的表單外，表單要跟 children 一起掛載：consumeDraft 只在核實登入帳號後的那次 render 取得到草稿，
 * 沒包、或核實後才另外掛載的表單都不會還原。伺服器沒有草稿時直接顯示 children，不發請求。
 */
export function DraftGate({ guildId, children }: { guildId: string; children: ReactNode }) {
  return (
    <Gate key={guildId} guildId={guildId}>
      {children}
    </Gate>
  )
}

function Gate({ guildId, children }: { guildId: string; children: ReactNode }) {
  const [ready, setReady] = useState(() => !hasDrafts(guildId))

  useEffect(() => {
    if (ready) return
    const controller = new AbortController()
    void verifyDraftUser(controller.signal).then(() => {
      if (!controller.signal.aborted) setReady(true)
    })
    return () => {
      controller.abort()
      endDraftRestore()
    }
  }, [ready])

  if (!ready) return <p className="py-8 text-gray-600 dark:text-gray-400">載入中…</p>
  return <>{children}</>
}
