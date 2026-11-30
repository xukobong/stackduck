import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

/** A transient confirmation message that clears itself. */
export function useToast(durationMs = 4000) {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<number | null>(null)
  const show = useCallback((msg: string) => {
    setMessage(msg)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(null), durationMs)
  }, [durationMs])
  const dismiss = useCallback(() => setMessage(null), [])
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])
  return { message, show, dismiss }
}

export default function Toast({ message, onDismiss }: { message: string | null; onDismiss: () => void }) {
  if (!message) return null
  return (
    <div role="status" className="glass fade-swap fixed bottom-6 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center gap-3 rounded-2xl border p-4">
      <span className="status-dot status-green shrink-0" aria-hidden="true" />
      <p className="font-inter text-sm font-medium">{message}</p>
      <button className="rounded-lg px-2 py-1 font-inter text-lg leading-none text-ink-muted transition-colors duration-150 hover:bg-inset hover:text-ink" aria-label="Dismiss" onClick={onDismiss}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
