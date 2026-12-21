import type { CSSProperties } from 'react'
import type { FamilySide, Filter } from '../data/graph'
import type { Person } from '../data/types'
import { callName } from './format'
import { DistanceIcon } from './icons'
import { strings } from './strings'

interface SideProps {
  sides: FamilySide[]
  /** The names of the sides on show; none of them shows every side. */
  chosen: string[]
  onChange: (names: string[]) => void
}

/** Which sides of the family are on show: any number of them together; pressing one again lets it go. */
export function SideFilter({ sides, chosen, onChange }: SideProps) {
  if (!sides.length) return null
  const toggle = (name: string) =>
    chosen.includes(name) ? chosen.filter((n) => n !== name) : [...chosen, name].sort((a, b) => a.localeCompare(b, 'pt'))
  return (
    <div className="sides" role="group" aria-label={strings.filterSides}>
      {sides.map((side) => (
        <button
          key={side.name}
          type="button"
          aria-pressed={chosen.includes(side.name)}
          onClick={() => onChange(toggle(side.name))}
        >
          {side.name}
        </button>
      ))}
    </div>
  )
}

interface DistanceProps {
  /** Who distances are counted from. */
  person: Person
  /** How many steps away the furthest person to show is. */
  furthest: number
  within: Filter['within']
  onChange: (within: Filter['within']) => void
}

/** How far from one person to look, in steps along the tree. With the handle at the end, everybody is shown. */
export function DistanceFilter({ person, furthest, within, onChange }: DistanceProps) {
  if (furthest < 2) return null
  const name = callName(person)
  const steps = Math.min(within?.steps ?? furthest, furthest)
  const label = steps === furthest ? strings.filterAnyDistance(name) : strings.filterDistanceChoice(steps, name)
  const choose = (wanted: number) => onChange(wanted < furthest ? { of: person.id, steps: wanted } : null)
  return (
    <div className="slider" title={label}>
      <DistanceIcon />
      <input
        type="range"
        min={1}
        max={furthest}
        value={steps}
        aria-label={strings.filterDistance(name)}
        aria-valuetext={label}
        style={{ '--filled': `${((steps - 1) / (furthest - 1)) * 100}%` } as CSSProperties}
        onChange={(e) => choose(Number(e.target.value))}
      />
      <output>{steps}</output>
    </div>
  )
}
