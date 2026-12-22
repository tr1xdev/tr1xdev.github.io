import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type Props = { titleId: string; className: string; onDismiss: () => void; children: ReactNode }

/** Native modal semantics also keep background content out of the tab order.
 * Unmounting the dialog closes it and returns focus to the triggering control. */
export function Modal({ titleId, className, onDismiss, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    const returnTo = document.activeElement as HTMLElement | null
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true })
    return () => {
      dialog.close()
      returnTo?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={className}
      onCancel={(event) => { event.preventDefault(); onDismiss() }}
      onClick={(event) => {
        // A click on the native backdrop is retargeted to the dialog. Ignore
        // clicks on its own scroll bar, padding and content.
        if (event.target !== event.currentTarget) return
        const r = event.currentTarget.getBoundingClientRect()
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onDismiss()
      }}
    >
      {children}
    </dialog>
  )
}
