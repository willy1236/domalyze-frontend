"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui"
import { UserAvatar } from "@/components/user-avatar"
import { DashboardApiError, dashboardFetch } from "@/lib/dashboard-api"
import { DOMALYZE_ACCOUNT_URL } from "@/lib/dashboard-login"
import { afterLogout } from "@/lib/dashboard-session"
import { type DashboardUser, dashboardNav } from "@/lib/dashboard-user"

export type { DashboardUser }

export function DashboardHeader({ user }: { user: DashboardUser }) {
  const [busy, setBusy] = useState(false)
  const pathname = usePathname()
  // 只有析域登入可以從頁首進帳號頁
  const accountUrl = user.login_method === "domalyze" ? `${DOMALYZE_ACCOUNT_URL}/account` : null
  const identity = (
    <>
      {/* 手機寬度放不下名稱；頭像只在可以點時保留，讓出空間給導覽列 */}
      <span className={accountUrl ? "inline-flex" : "hidden sm:inline-flex"}>
        <UserAvatar src={user.avatar_url} name={user.name} />
      </span>
      <span className="hidden sm:inline text-sm truncate max-w-64">{user.name}</span>
    </>
  )

  async function logout() {
    setBusy(true)
    try {
      await dashboardFetch("/dashboard/logout", { method: "POST" }, { sessionExpiredIsOk: true, alertFeatureNotConfigured: true })
      afterLogout()
      // 整頁重新載入，清掉登入期間留在記憶體的狀態
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/"
    } catch (error) {
      setBusy(false)
      if (!(error instanceof DashboardApiError && error.handled)) {
        window.alert("登出失敗，請稍後再試。")
      }
    }
  }

  return (
    <header className="w-full border-b border-champagne/30 dark:border-champagne/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 h-16 flex items-center justify-between gap-3">
        <a
          href="/dashboard"
          className="text-lg font-serif tracking-widest text-primary uppercase flex items-center gap-2 hover:opacity-80 transition-opacity shrink-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/xingyu-mark.svg" alt="" width={28} height={28} className="w-7 h-7 dark:brightness-[1.3]" />
          <span className="hidden sm:inline">Xingyu</span>
        </a>
        <nav className="flex items-center gap-3 sm:gap-6 mr-auto ml-1 sm:ml-6 min-w-0 overflow-x-auto">
          {dashboardNav(user).map((item) => {
            const active = item.active(pathname)
            if (item.lockedHint) {
              return (
                <span
                  key={item.href}
                  aria-disabled="true"
                  title={item.lockedHint}
                  className="text-xs sm:text-sm whitespace-nowrap text-gray-300 dark:text-gray-600 cursor-not-allowed select-none"
                >
                  {item.label}
                </span>
              )
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`text-xs sm:text-sm whitespace-nowrap transition-colors ${active ? "text-champagne" : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"}`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="flex items-center gap-3 shrink-0 sm:shrink sm:min-w-0">
          {accountUrl ? (
            <a
              href={accountUrl}
              aria-label={`${user.name}：管理析域帳號`}
              className="flex items-center justify-center gap-3 min-w-10 min-h-10 rounded-full sm:rounded-sm hover:opacity-80 transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-primary dark:focus-visible:ring-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-background-light dark:focus-visible:ring-offset-background-dark"
            >
              {identity}
            </a>
          ) : (
            identity
          )}
          <Button
            type="button"
            size="sm"
            onClick={logout}
            disabled={busy}
            className="shrink-0 disabled:opacity-50"
          >
            登出
          </Button>
        </div>
      </div>
    </header>
  )
}
