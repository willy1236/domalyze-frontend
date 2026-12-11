import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** 展開／收合的文字按鈕，前面帶箭頭。 */
export function DisclosureButton({
  open,
  onToggle,
  className,
  children,
}: {
  open: boolean
  onToggle: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        "inline-flex items-center gap-2 text-left underline-offset-2 hover:underline hover:text-primary dark:hover:text-champagne",
        className,
      )}
    >
      <span aria-hidden className="text-xs text-gray-600 dark:text-gray-400">
        {open ? "▾" : "▸"}
      </span>
      {children}
    </button>
  )
}
