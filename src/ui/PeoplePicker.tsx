import { type ReactNode, useId, useMemo, useState } from 'react'
import type { Person } from '../data/types'
import { Avatar } from './Avatar'
import { PersonRow } from './PersonRow'
import { findPeople } from './search'
import { strings } from './strings'
import { useActiveOption } from './useActiveOption'

interface Props {
  label: string
  /** Everybody who may be chosen. */
  candidates: Person[]
  value: string[]
  /** People shown first among the chosen who cannot be taken out here. */
  fixed?: Person[]
  onChange: (ids: string[]) => void
  max?: number
  /** Something extra to show on each chosen person's tag. */
  tagExtra?: (id: string) => ReactNode
}

const NOBODY: Person[] = []

/** The chosen people as removable tags, and a box to find and add another. */
export function PeoplePicker({ label, candidates, value, fixed = NOBODY, onChange, max = Infinity, tagExtra }: Props) {
  const [query, setQuery] = useState('')
  const inputId = useId()
  const listId = useId()
  const byId = useMemo(() => new Map(candidates.map((p) => [p.id, p])), [candidates])
  const matches = useMemo(
    () =>
      findPeople(
        candidates.filter((p) => !value.includes(p.id)),
        query,
      ),
    [candidates, value, query],
  )
  const open = query.trim() !== ''

  const add = (person: Person) => {
    onChange([...value, person.id])
    setQuery('')
  }
  const options = useActiveOption(matches.length, (i) => add(matches[i]))
  const optionId = (person: Person) => `${listId}-${person.id}`

  return (
    <div className="field picker">
      <label htmlFor={inputId}>{label}</label>
      {fixed.length + value.length > 0 && (
        <ul className="chosen">
          {fixed.map((person) => (
            <li key={person.id} className="fixed">
              <Avatar person={person} />
              {person.name}
            </li>
          ))}
          {value.map((id) => {
            const person = byId.get(id)
            const name = person?.name ?? id
            return (
              <li key={id}>
                {person && <Avatar person={person} />}
                {name}
                {tagExtra?.(id)}
                <button
                  type="button"
                  aria-label={strings.pickerRemove(name)}
                  onClick={() => onChange(value.filter((v) => v !== id))}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {value.length < max && (
        <div className="picker-input">
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open && matches[options.active] ? optionId(matches[options.active]) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            placeholder={strings.pickerPlaceholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              options.reset()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                // Only clears the box: the form stays open.
                e.stopPropagation()
                setQuery('')
              } else options.onKeyDown(e)
            }}
          />
          {open && (
            <ul id={listId} className="options" role="listbox" aria-label={label}>
              {matches.map((person, i) => (
                <li
                  key={person.id}
                  id={optionId(person)}
                  role="option"
                  aria-selected={i === options.active}
                  className={i === options.active ? 'active' : undefined}
                  onPointerDown={(e) => e.preventDefault()}
                  onPointerMove={() => options.setActive(i)}
                  onClick={() => add(person)}
                >
                  <PersonRow person={person} />
                </li>
              ))}
              {matches.length === 0 && <li className="none">{strings.searchNoResults}</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
