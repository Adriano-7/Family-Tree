import type { CSSProperties } from 'react'
import type { FamilySide, Filter } from '../data/graph'
import { DistanceIcon } from './icons'
import { strings } from './strings'

interface Props {
  filter: Filter
  onChange: (filter: Filter) => void
}

/** Which sides of the family are on show: any number of them together; pressing one again lets it go. */
export function SideFilter({ sides, filter, onChange }: Props & { sides: FamilySide[] }) {
  if (!sides.length) return null
  const toggle = (name: string) =>
    filter.sides.includes(name)
      ? filter.sides.filter((n) => n !== name)
      : [...filter.sides, name].sort((a, b) => a.localeCompare(b, 'pt'))
  return (
    <div className="choices sides" role="group" aria-label={strings.filterSides}>
      {sides.map((side) => (
        <button
          key={side.name}
          type="button"
          aria-pressed={filter.sides.includes(side.name)}
          onClick={() => onChange({ ...filter, sides: toggle(side.name) })}
        >
          {side.name}
        </button>
      ))}
    </div>
  )
}

/** The person distances are counted from. */
export interface Center {
  id: string
  name: string
  /** How many steps away the furthest person connected to them is. */
  furthest: number
}

/** How far from one person to look, in steps along the tree. With the handle at the end, everybody is shown. */
export function DistanceFilter({ center, filter, onChange }: Props & { center: Center }) {
  const { id, name, furthest } = center
  if (furthest < 2) return null
  const steps = Math.min(filter.within?.steps ?? furthest, furthest)
  const label = steps === furthest ? strings.filterAnyDistance(name) : strings.filterDistanceChoice(steps, name)
  return (
    <div className="choices slider" title={label}>
      <DistanceIcon />
      <div className="range" style={{ '--to': `${((steps - 1) / (furthest - 1)) * 100}%` } as CSSProperties}>
        <input
          type="range"
          min={1}
          max={furthest}
          step={1}
          value={steps}
          aria-label={strings.filterDistance(name)}
          aria-valuetext={label}
          onChange={(e) => {
            const wanted = Number(e.target.value)
            onChange({ ...filter, within: wanted >= furthest ? null : { of: id, steps: wanted } })
          }}
        />
      </div>
      <output>{steps}</output>
    </div>
  )
}
