import { type ButtonHTMLAttributes, type Ref, useRef, useState } from 'react'
import type { Filter } from '../data/graph'
import type { Person } from '../data/types'
import { DistanceFilter } from '../ui/Filters'
import { callName } from '../ui/format'
import { HomeIcon, PlusIcon, WholeTreeIcon } from '../ui/icons'
import { Menu } from '../ui/Menu'
import { strings } from '../ui/strings'
import type { Labels } from './labels'
import type { Center } from './view'

interface Props {
  ref: Ref<HTMLElement>
  /** Who the tree starts at, to go back to (when they are in the tree). */
  home: Person | undefined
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
  home,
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

  return (
    <>
      <nav className="dock" ref={ref} aria-label={strings.dock}>
        {home && (
          <DockButton label={strings.home(callName(home))} short={strings.homeShort} onClick={onHome}>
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
      {menuOpen && (
        <Menu label={strings.labels} className="dock-menu" opener={menuButton} onClose={() => setMenuOpen(false)}>
          <LabelItems labels={labels} onChange={onLabels} />
        </Menu>
      )}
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

/** What to write under each star: two things to tick. */
function LabelItems({ labels, onChange }: { labels: Labels; onChange: (labels: Labels) => void }) {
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
    <>
      {item('surname', strings.labelSurname)}
      {item('years', strings.labelYears)}
    </>
  )
}
