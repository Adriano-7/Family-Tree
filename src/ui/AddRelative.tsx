import { useId, useMemo, useState } from 'react'
import type { Relative } from '../data/edit'
import type { Person } from '../data/types'
import { errorMessage } from './errors'
import { PersonRow } from './PersonRow'
import { findPeople } from './search'
import { strings } from './strings'
import { useActiveOption } from './useActiveOption'

interface Props {
  relative: Relative
  /** Everybody who may be linked as this relative. */
  candidates: Person[]
  /** Links somebody who is already in the tree. */
  onLink: (id: string) => Promise<void>
  /** Starts a new person, with what was typed as their name. */
  onCreate: (name: string) => void
  onCancel: () => void
}

/** Find somebody already in the tree to add as a relative, or start a new person. */
export function AddRelative({ relative, candidates, onLink, onCreate, onCancel }: Props) {
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listId = useId()
  const matches = useMemo(() => findPeople(candidates, query), [candidates, query])
  const name = query.trim()

  // The matches come first, then "new person": somebody already in the tree is usually who is meant.
  const choose = async (index: number) => {
    if (busy) return
    if (index >= matches.length) return onCreate(name)
    setBusy(true)
    setError('')
    try {
      await onLink(matches[index].id)
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  const options = useActiveOption(matches.length + 1, (i) => void choose(i))
  const optionId = (index: number) => `${listId}-${index}`

  return (
    <div className="add-relative">
      <div className="add-relative-head">
        <span>{strings.addRelative[relative]}</span>
        <button type="button" className="quiet" onClick={onCancel}>
          {strings.cancel}
        </button>
      </div>
      <input
        autoFocus
        type="text"
        role="combobox"
        aria-expanded
        aria-controls={listId}
        aria-activedescendant={optionId(options.active)}
        aria-autocomplete="list"
        aria-label={strings.addRelative[relative]}
        placeholder={strings.addSearch}
        autoComplete="off"
        value={query}
        disabled={busy}
        onChange={(e) => {
          setQuery(e.target.value)
          options.reset()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // Closes this box, not the person panel around it.
            e.stopPropagation()
            onCancel()
          } else options.onKeyDown(e)
        }}
      />
      <ul id={listId} role="listbox" className="add-relative-list">
        {matches.map((person, i) => (
          <li
            key={person.id}
            id={optionId(i)}
            role="option"
            aria-selected={i === options.active}
            onPointerMove={() => options.setActive(i)}
            onClick={() => void choose(i)}
          >
            <PersonRow person={person} />
          </li>
        ))}
        <li
          id={optionId(matches.length)}
          role="option"
          className="create"
          aria-selected={options.active === matches.length}
          onPointerMove={() => options.setActive(matches.length)}
          onClick={() => void choose(matches.length)}
        >
          + {name ? strings.addCreateNamed(name) : strings.addCreate}
        </li>
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
