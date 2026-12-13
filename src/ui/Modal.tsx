import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Modal({
  children,
  title,
  onClose,
  wide = false,
}: {
  children: ReactNode
  title: string
  onClose?: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    // Avoid focusing a reward button before the player chooses a card.
    if (wide) d.querySelector('h2')?.setAttribute('autofocus', '')
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose?.()
      }}
      onClick={(e) => {
        if (onClose && e.target === e.currentTarget) onClose()
      }}
    >
      <div className="dialogBody">
        <div className="row modalHead">
          <h2 tabIndex={wide ? -1 : undefined}>{title}</h2>
          {onClose && (
            <button className="circle" aria-label="닫기" onClick={onClose}>
              <X />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}
