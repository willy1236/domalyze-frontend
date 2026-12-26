"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Button } from "@/components/ui"
import { DashboardHeader, type DashboardUser } from "@/components/dashboard/dashboard-header"
import { LAST_USER_KEY, dashboardFetch, discardDrafts, setDashboardHooks, setDashboardUserId } from "@/lib/dashboard-api"
import { createDraftHooks, endDraftRestore } from "@/lib/dashboard-draft"
import { forgetNext } from "@/lib/dashboard-login"
import { DashboardUserContext } from "@/lib/dashboard-user"
import { LoadError } from "@/components/dashboard/load-error"

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<DashboardUser | null>(null)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    const controller = new AbortController()
    dashboardFetch<DashboardUser>("/dashboard/me", {}, { signal: controller.signal, silentSessionExpired: true })
      .then((me) => {
        setDashboardUserId(me.id)
        // 已登入：析域登入前記下的要回去的頁面用不到了
        forgetNext()
        setDashboardHooks(createDraftHooks(me.id))
        let switched = false
        try {
          const last = sessionStorage.getItem(LAST_USER_KEY)
          sessionStorage.removeItem(LAST_USER_KEY)
          if (last && last !== me.id) {
            discardDrafts()
            switched = true
          }
        } catch {
          // sessionStorage 不可用時略過換帳號偵測
        }
        setUser(me)
        if (switched && pathname !== "/dashboard") router.replace("/dashboard")
      })
      .catch((e) => {
        if (controller.signal.aborted) return
        console.error("load /dashboard/me failed", e)
        setFailed(true)
        setError(e)
      })
    return () => controller.abort()
    // 只在掛載時載入一次；pathname 變動不重新驗證
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 進入後台時核實的帳號只對第一次顯示的內容有效，之後換頁由 DraftGate 重新核實
  useEffect(() => {
    if (user) endDraftRestore()
  }, [user])

  if (failed) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
        <LoadError error={error}>
          <p>無法載入後台，請稍後再試。</p>
          <Button
            type="button"
            onClick={() => window.location.reload()}
          >
            重新整理
          </Button>
        </LoadError>
      </div>
    )
  }

  if (!user) {
    return <div className="min-h-screen" aria-busy="true" />
  }

  return (
    <DashboardUserContext.Provider value={user}>
      <div className="min-h-screen">
        <DashboardHeader user={user} />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-8">{children}</main>
      </div>
    </DashboardUserContext.Provider>
  )
}
