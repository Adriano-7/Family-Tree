import { type CSSProperties, useId, useMemo, useState } from 'react'
import type { Person } from '../../data/types'
import { Avatar } from '../Avatar'
import { lifeYears } from '../format'
import { PersonRow } from '../PersonRow'
import { findPeople } from '../search'
import { strings } from '../strings'
import { useActiveOption } from '../useActiveOption'

/** Where the card stands, in fractions of the photo: under the square, or above it when the square is low. */
export interface Anchor {
  x: number
  y: number
  above: boolean
  /** How tall it may be, in pixels, to stay in the window. */
  room?: number
}

interface Props {
  /** Who could be here: nobody who has a square in the photo already. */
  candidates: Person[]
  /** Offered before anything is typed, for a new square. */
  suggested: Person[]
  /** Whose square it is, when it is somebody's already. */
  current: Person | null
  /** The photo's owner stays in it: only their square goes. */
  currentIsOwner: boolean
  anchor: Anchor
  onChoose: (id: string) => void
  onRemove: () => void
  /** Escape: lets go of the square. */
  onDismiss: () => void
}

/** The card beside a square: "Quem é?", with the likely people first; or, for a named square, who it is and how to change it. */
export function WhoIsThis({ candidates, suggested, current, currentIsOwner, anchor, onChoose, onRemove, onDismiss }: Props) {
  const [query, setQuery] = useState('')
  const listId = useId()
  const typed = query.trim() !== ''
  const options = useMemo(
    () => (typed ? findPeople(candidates, query, 6) : current ? [] : suggested),
    [typed, candidates, query, current, suggested],
  )
  const active = useActiveOption(options.length, (i) => onChoose(options[i].id))
  const optionId = (p: Person) => `${listId}-${p.id}`

  return (
    <div
      className={anchor.above ? 'who-is-this above' : 'who-is-this'}
      style={{ '--at-x': anchor.x, '--at-y': anchor.y, '--room': anchor.room ? `${anchor.room}px` : 'none' } as CSSProperties}
      role="dialog"
      aria-label={current?.name ?? strings.whoIsThis}
      // Its own clicks are not clicks on the photo.
      onPointerDown={(e) => e.stopPropagation()}
    >
      {current && (
        <div className="who-current">
          <Avatar person={current} />
          <span>
            {current.name}
            <small>{lifeYears(current)}</small>
          </span>
        </div>
      )}
      <input
        type="text"
        role="combobox"
        // A new square is there to be named: the keyboard goes straight to it. Not on a touch screen,
        // where a keyboard coming up would hide the people offered.
        autoFocus={!current && !matchMedia('(hover: none)').matches}
        aria-expanded={options.length > 0}
        aria-controls={listId}
        aria-activedescendant={options[active.active] ? optionId(options[active.active]) : undefined}
        aria-autocomplete="list"
        aria-label={current ? strings.changePerson : strings.whoIsThisLabel}
        autoComplete="off"
        spellCheck={false}
        placeholder={current ? strings.changePerson : strings.whoIsThis}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          active.reset()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // One step back at a time: first the name typed, then the square.
            e.preventDefault()
            e.stopPropagation()
            if (query) setQuery('')
            else onDismiss()
            return
          }
          // They move the caret, not to the next photo.
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation()
          active.onKeyDown(e)
        }}
      />
      {!typed && options.length > 0 && (
        <p className="who-label" aria-hidden="true">
          {strings.suggestions}
        </p>
      )}
      {(typed || options.length > 0) && (
        <ul id={listId} role="listbox" aria-label={strings.whoIsThis}>
          {options.map((person, i) => (
            <li
              key={person.id}
              id={optionId(person)}
              role="option"
              aria-selected={i === active.active}
              onPointerDown={(e) => e.preventDefault()}
              onPointerMove={() => active.setActive(i)}
              onClick={() => onChoose(person.id)}
            >
              <PersonRow person={person} compact />
            </li>
          ))}
          {typed && options.length === 0 && <li className="none">{strings.searchNoResults}</li>}
        </ul>
      )}
      {current && (
        <button type="button" className="who-remove" onClick={onRemove}>
          {currentIsOwner ? strings.removeSquare : strings.removeFromPhoto}
        </button>
      )}
    </div>
  )
}
