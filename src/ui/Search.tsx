import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Person } from '../data/types'
import { SearchIcon } from './icons'
import { PersonRow } from './PersonRow'
import { searchPeople } from './search'
import { strings } from './strings'
import { useActiveOption } from './useActiveOption'

interface Props {
  people: Person[]
  onSelect: (id: string) => void
}

/** Finds anybody by name or by words in their story. Doubles as the keyboard route to every person: with nothing typed it lists everyone. */
export function Search({ people, onSelect }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const results = useMemo(() => searchPeople(people, query, true), [people, query])

  const choose = (person: Person) => {
    onSelect(person.id)
    setQuery('')
    setOpen(false)
    input.current?.blur()
  }
  const options = useActiveOption(results.length, (i) => choose(results[i].person))
  const optionId = (person: Person) => `${listId}-${person.id}`
  const activeId = open && results[options.active] ? optionId(results[options.active].person) : undefined

  // Keep the highlighted row in sight as it moves.
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  return (
    <div className="search" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <SearchIcon />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-label={strings.searchLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={activeId}
        aria-autocomplete="list"
        placeholder={strings.searchPlaceholder}
        autoComplete="off"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          options.reset()
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // One step at a time: close the list, then clear what was typed, and only then is it the
            // page's Escape (which closes the person panel). The browser's own clearing is not used:
            // it would open the list again.
            if (!open && !query) return
            e.preventDefault()
            e.stopPropagation()
            if (open) setOpen(false)
            else setQuery('')
            return
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setOpen(true)
          options.onKeyDown(e)
        }}
      />
      {open && (
        <ul id={listId} role="listbox" aria-label={strings.searchLabel}>
          {results.map(({ person, hint }, i) => (
            <li
              key={person.id}
              id={optionId(person)}
              role="option"
              aria-selected={i === options.active}
              // The keyboard stays in the box: otherwise the list closes before the click arrives.
              // An iPhone sends a tap's mousedown after the finger is up, whatever became of pointerdown.
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onPointerMove={() => options.setActive(i)}
              onClick={() => choose(person)}
            >
              <PersonRow person={person} hint={hint} />
            </li>
          ))}
          {results.length === 0 && <li className="none">{strings.searchNoResults}</li>}
        </ul>
      )}
    </div>
  )
}
