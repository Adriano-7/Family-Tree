import { type KeyboardEvent, type ReactNode, type Ref, useCallback, useEffect, useRef, useState } from 'react'
import type { Filter } from '../data/graph'
import { DistanceFilter } from '../ui/Filters'
import { HomeIcon, PlusIcon, WholeTreeIcon } from '../ui/icons'
import { strings } from '../ui/strings'
import type { Labels } from './labels'
import type { Center } from './view'

interface Props {
  ref: Ref<HTMLElement>
  /** Whether the home person is in the tree, to go back to. */
  hasHome: boolean
  /** Who distances are counted from, if anybody. */
  center: Center | null
  /** Whether there is anybody to look at. */
  hasPeople: boolean
  /** The distance on show. */
  within: Filter['within']
  onWithin: (within: Filter['within']) => void
  labels: Labels
  onLabels: (labels: Labels) => void
  onHome: () => void
  onWholeTree: () => void
  onAdd: () => void
  addDisabled: boolean
}

/** The bar at the bottom: where to look, how far from somebody, what to write, and adding a person. */
export function Dock({
  ref,
  hasHome,
  center,
  hasPeople,
  within,
  onWithin,
  labels,
  onLabels,
  onHome,
  onWholeTree,
  onAdd,
  addDisabled,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const dismissMenu = useCallback(() => setMenuOpen(false), [])
  const closeMenu = () => {
    setMenuOpen(false)
    menuButton.current?.focus()
  }

  return (
    <>
      <nav className="dock" ref={ref} aria-label={strings.dock}>
        {hasHome && (
          <IconButton label={strings.myFamily} onClick={onHome}>
            <HomeIcon />
          </IconButton>
        )}
        {hasPeople && (
          <>
            <IconButton label={strings.wholeTree} onClick={onWholeTree}>
              <WholeTreeIcon />
            </IconButton>
            {center && <DistanceFilter {...center} within={within} onChange={onWithin} />}
            <button
              ref={menuButton}
              type="button"
              className="icon text"
              aria-label={strings.labels}
              title={strings.labels}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              // Keeps the click that closes the menu from reopening it straight away.
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setMenuOpen((open) => !open)}
            >
              Aa
            </button>
          </>
        )}
        <IconButton label={strings.addPerson} disabled={addDisabled} onClick={onAdd}>
          <PlusIcon />
        </IconButton>
      </nav>
      {menuOpen && <LabelsMenu labels={labels} onChange={onLabels} onClose={closeMenu} onDismiss={dismissMenu} />}
    </>
  )
}

function IconButton({
  label,
  children,
  ...rest
}: {
  label: string
  children: ReactNode
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" className="icon" aria-label={label} title={label} {...rest}>
      {children}
    </button>
  )
}

interface MenuProps {
  labels: Labels
  onChange: (labels: Labels) => void
  /** Closes the menu and gives the keyboard back to its button. */
  onClose: () => void
  /** Closes the menu after a click elsewhere, leaving the focus where it went. */
  onDismiss: () => void
}

/** What to write under each star: a menu of two checkboxes. */
function LabelsMenu({ labels, onChange, onClose, onDismiss }: MenuProps) {
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => menu.current?.querySelector('button')?.focus(), [])
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) onDismiss()
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [onDismiss])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = [...(menu.current?.querySelectorAll('button') ?? [])]
      const at = items.indexOf(document.activeElement as HTMLButtonElement)
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    } else if (e.key === 'Tab') onDismiss()
  }

  const item = (key: keyof Labels, label: string) => (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={labels[key]}
      onClick={() => onChange({ ...labels, [key]: !labels[key] })}
    >
      {label}
    </button>
  )

  return (
    <div className="menu" ref={menu} role="menu" tabIndex={-1} aria-label={strings.labels} onKeyDown={onKeyDown}>
      {item('surname', strings.labelSurname)}
      {item('years', strings.labelYears)}
    </div>
  )
}
