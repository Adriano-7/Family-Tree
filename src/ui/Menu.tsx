import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useEffectEvent, useRef } from 'react'

interface Props {
  label: string
  className: string
  /** The button that opens it: pressing that again is left to the button. */
  opener: RefObject<HTMLElement | null>
  /** Closes the menu. The keyboard goes back to the button, unless a click has taken it elsewhere. */
  onClose: () => void
  /** Buttons with a menu role. */
  children: ReactNode
}

/** A small menu of buttons: ↑ and ↓ move through it, and Escape, Tab or a click elsewhere close it. */
export function Menu({ label, className, opener, onClose, children }: Props) {
  const menu = useRef<HTMLDivElement>(null)
  const items = () => [...(menu.current?.querySelectorAll('button') ?? [])]

  useEffect(() => {
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
    // Near the bottom of a phone it would open out of sight.
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    menu.current?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  const onPointerDown = useEffectEvent((e: PointerEvent) => {
    const target = e.target as Node
    if (!menu.current?.contains(target) && !opener.current?.contains(target)) onClose()
  })
  useEffect(() => {
    const listen = (e: PointerEvent) => onPointerDown(e)
    window.addEventListener('pointerdown', listen)
    return () => window.removeEventListener('pointerdown', listen)
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      // Closes only this, not the panel around it.
      e.stopPropagation()
      onClose()
      opener.current?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const all = items()
      const at = all.indexOf(document.activeElement as HTMLButtonElement)
      all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
    } else if (e.key === 'Tab') onClose()
  }

  return (
    <div className={`menu ${className}`} ref={menu} role="menu" tabIndex={-1} aria-label={label} onKeyDown={onKeyDown}>
      {children}
    </div>
  )
}
