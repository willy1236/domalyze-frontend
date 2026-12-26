"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Button } from "@/components/ui"
import { DashboardHeader, type DashboardUser } from "@/components/dashboard/dashboard-header"
import { dashboardFetch } from "@/lib/dashboard-api"
import { forgetNext } from "@/lib/dashboard-login"
import { watchSession } from "@/lib/dashboard-session"
import { DashboardUserContext } from "@/lib/dashboard-user"
import { LoadError } from "@/components/dashboard/load-error"

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<DashboardUser | null>(null)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    return watchSession((options) => dashboardFetch<DashboardUser>("/dashboard/me", {}, options), {
      onUser: (me, switched) => {
        // 已登入：析域登入前記下的要回去的頁面用不到了
        forgetNext()
        setUser(me)
        if (switched && pathname !== "/dashboard") router.replace("/dashboard")
      },
      onFailed: (e) => {
        console.error("load /dashboard/me failed", e)
        setFailed(true)
        setError(e)
      },
    })
    // 只在掛載時載入一次；pathname 變動不重新驗證
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
