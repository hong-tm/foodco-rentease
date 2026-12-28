import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { ProgressCircle } from '@/components/ui/progress-circle'
import { ToastContent, ToastTitle, toast } from '@/components/ui/toast'
import { createUndoWindow } from '@/components/undo-window'

const UNDO_WINDOW_MS = 5_000
const REWIND_MS = 350

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function UndoToastContent({
  message,
  startedAt,
  onUndo,
}: {
  message: string
  startedAt: number
  onUndo: () => boolean
}) {
  const [progress, setProgress] = useState(100)
  const [rewinding, setRewinding] = useState(false)
  const raf = useRef(0)

  useEffect(() => {
    const tick = (now: number) => {
      const remaining = 100 - ((now - startedAt) / UNDO_WINDOW_MS) * 100
      setProgress(Math.max(0, remaining))
      if (remaining > 0) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [startedAt])

  function handleUndo() {
    if (rewinding || !onUndo()) return
    cancelAnimationFrame(raf.current)
    setRewinding(true)
    if (prefersReducedMotion()) {
      setProgress(100)
      return
    }
    const from = progress
    const t0 = performance.now()
    const rewind = (now: number) => {
      const k = Math.min(1, (now - t0) / REWIND_MS)
      setProgress(from + (100 - from) * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf.current = requestAnimationFrame(rewind)
    }
    raf.current = requestAnimationFrame(rewind)
  }

  return (
    <ToastContent data-slot="undo-toast" className="w-full p-3 pl-4">
      <ProgressCircle value={progress} />
      <ToastTitle className="flex-1 font-normal">{message}</ToastTitle>
      <Button
        size="sm"
        variant="outline"
        data-slot="undo-toast-button"
        onClick={handleUndo}
        disabled={rewinding}
      >
        {rewinding ? 'Restored' : 'Undo'}
      </Button>
    </ToastContent>
  )
}

let commitQueue: Promise<void> = Promise.resolve()

function enqueueCommit(task: () => Promise<unknown>, onFailure: () => void) {
  commitQueue = commitQueue.then(() =>
    task().then(
      () => undefined,
      () => {
        onFailure()
      },
    ),
  )
}

export function scheduleUndoableAction({
  apply,
  rollback,
  commit,
  message,
  failed,
  onUndone,
}: {
  apply: () => void
  rollback: () => void
  commit: () => Promise<unknown>
  message: string
  failed: string
  onUndone?: () => void
}) {
  apply()

  const toastId = `undo-${Math.random().toString(36).slice(2)}`
  const startedAt = performance.now()

  const undoWindow = createUndoWindow({
    ms: UNDO_WINDOW_MS,
    undo: () => {
      rollback()
      onUndone?.()
    },
    onExpired: () => {
      toast.dismiss(toastId)
      enqueueCommit(commit, () => {
        rollback()
        toast.error(failed)
      })
    },
  })

  toast({
    id: toastId,
    title: message,
    duration: Infinity,
    data: (
      <UndoToastContent
        message={message}
        startedAt={startedAt}
        onUndo={() => {
          if (!undoWindow.undo()) return false
          window.setTimeout(
            () => toast.dismiss(toastId),
            prefersReducedMotion() ? 0 : REWIND_MS + 150,
          )
          return true
        }}
      />
    ),
  })
}
