import { type ButtonHTMLAttributes, type KeyboardEvent, type Ref, useCallback, useEffect, useRef, useState } from 'react'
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
          <DockButton label={strings.home} short={strings.homeShort} onClick={onHome}>
            <HomeIcon />
          </DockButton>
        )}
        {hasPeople && (
          <>
            <DockButton label={strings.wholeTree} short={strings.wholeTreeShort} onClick={onWholeTree}>
              <WholeTreeIcon />
            </DockButton>
            {center && <DistanceFilter {...center} within={within} onChange={onWithin} />}
            <DockButton
              ref={menuButton}
              label={strings.labels}
              short={strings.labelsShort}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              // Keeps the click that closes the menu from reopening it straight away.
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="letters" aria-hidden="true">
                Aa
              </span>
            </DockButton>
          </>
        )}
        <DockButton label={strings.addPerson} short={strings.addPersonShort} disabled={addDisabled} onClick={onAdd}>
          <PlusIcon />
        </DockButton>
      </nav>
      {menuOpen && <LabelsMenu labels={labels} onChange={onLabels} onClose={closeMenu} onDismiss={dismissMenu} />}
    </>
  )
}

interface DockButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>
  /** What the button does, in full: its name, and the tip shown under the pointer. */
  label: string
  /** The word written under the icon. */
  short: string
}

function DockButton({ label, short, children, ...rest }: DockButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} {...rest}>
      {children}
      <small>{short}</small>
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
