"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui"
import { aiMemoryErrorText } from "@/lib/dashboard-ops-ai-memories"
import { useWrite } from "./ops-ai-write-lock"

interface DeleteProps {
  label: string
  title: string
  /** 對話框裡讓人確認刪的是哪些 */
  summary: string
  onDelete: () => Promise<unknown>
  onDeleted: () => void
  /** 刪除失敗後關掉對話框時呼叫，清單可能已經過時 */
  onAbandoned: () => void
}

/** 按下後先開確認對話框的刪除按鈕 */
export function DeleteButton({ label, title, summary, onDelete, onDeleted, onAbandoned }: DeleteProps) {
  const write = useWrite()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const uid = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  const close = () => {
    setOpen(false)
    if (error === null) return
    setError(null)
    onAbandoned()
  }

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await write(async () => {
        await onDelete()
        onDeleted()
      })
      setOpen(false)
    } catch (err) {
      setError(aiMemoryErrorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="danger" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={`${uid}-title`}
        onCancel={(e) => {
          e.preventDefault()
          if (!busy) close()
        }}
        onClose={() => setOpen(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-md border border-primary/20 dark:border-champagne/25 bg-background-light dark:bg-background-dark text-inherit text-left whitespace-normal p-5 backdrop:bg-black/50"
      >
        <h3 id={`${uid}-title`} className="font-serif text-lg text-primary dark:text-silver">
          {title}
        </h3>
        <p className="mt-3 text-sm whitespace-pre-wrap break-words">{summary}</p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="button" variant="danger" disabled={busy} onClick={() => void confirm()}>
            確認刪除
          </Button>
          <Button type="button" disabled={busy} onClick={close}>
            取消
          </Button>
        </div>
      </dialog>
    </>
  )
}
