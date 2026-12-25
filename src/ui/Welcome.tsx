import { useEffect, useId, useMemo, useRef, useState } from 'react'
import photo from '../assets/welcome.webp'
import type { Graph } from '../data/graph'
import type { Person } from '../data/types'
import { useMediaQuery } from './hooks'
import { HomeFilledIcon, SearchIcon } from './icons'
import { PersonRow } from './PersonRow'
import { findPeople } from './search'
import { strings } from './strings'
import { useActiveOption } from './useActiveOption'

/** A short list: a longer name narrows it down. */
const MOST_FOUND = 5

interface Props {
  graph: Graph
  /** Makes the tree start at somebody, and goes there. */
  onStart: (id: string) => void
  onClose: () => void
}

/**
 * The welcome, over the tree: an old photo of the family, how to get about, and who to start at. The question can be left
 * unanswered: the button, Escape and a click on the tree around the card all go straight to the tree.
 */
export function Welcome({ graph, onStart, onClose }: Props) {
  const { people, generationCount } = graph
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const touch = useMediaQuery('(hover: none)')
  const [query, setQuery] = useState('')
  const found = useMemo(() => findPeople(people, query, MOST_FOUND), [people, query])
  const typed = query.trim() !== ''

  useEffect(() => {
    const d = dialog.current
    if (!d || d.open) return
    d.showModal()
    // Ready to type; but not on a touch screen, where the keyboard would come up over the tree.
    const start = window.matchMedia('(hover: none)').matches ? title.current : input.current
    start?.focus({ preventScroll: true })
  }, [])

  // An iPhone's keyboard covers the page without making it shorter: the card keeps to what is left
  // in sight, so everybody found can be scrolled to.
  useEffect(() => {
    const seen = window.visualViewport
    if (!seen) return
    const fit = () => dialog.current?.style.setProperty('--in-sight', `${seen.height}px`)
    fit()
    seen.addEventListener('resize', fit)
    return () => seen.removeEventListener('resize', fit)
  }, [])

  // Closed the browser's way, which gives the keyboard back to whatever opened it. Not left to its
  // `close` event, which can come late: somebody who then leaves at once would be welcomed again.
  const close = () => {
    dialog.current?.close()
    onClose()
  }
  const choose = (person: Person) => {
    onStart(person.id)
    close()
  }
  const options = useActiveOption(found.length, (i) => choose(found[i]))
  const optionId = (person: Person) => `${id}-${person.id}`

  return (
    <dialog
      ref={dialog}
      className="welcome"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-help`}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        // Not for the panel behind. One step at a time: first the name typed, then the card.
        e.stopPropagation()
        if (!query) return
        e.preventDefault()
        setQuery('')
      }}
    >
      <div className={typed ? 'welcome-card searching' : 'welcome-card'}>
        <div className="welcome-photo">
          <img src={photo} alt={strings.welcomePhoto} width={1100} height={562} />
        </div>
        <h2 id={`${id}-title`} ref={title} tabIndex={-1}>
          {strings.welcome}
        </h2>
        <p id={`${id}-help`}>{strings.welcomeHelp(people.length, generationCount, touch)}</p>
        <label htmlFor={`${id}-name`}>
          <HomeFilledIcon />
          {strings.welcomeStart}
        </label>
        <div className="welcome-search">
          <SearchIcon />
          <input
            ref={input}
            id={`${id}-name`}
            type="text"
            role="combobox"
            aria-expanded={typed}
            aria-controls={`${id}-list`}
            aria-activedescendant={found[options.active] ? optionId(found[options.active]) : undefined}
            aria-autocomplete="list"
            aria-describedby={`${id}-note`}
            autoComplete="off"
            spellCheck={false}
            placeholder={strings.welcomeSearch}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              options.reset()
            }}
            onKeyDown={options.onKeyDown}
          />
        </div>
        {typed ? (
          <ul id={`${id}-list`} className="welcome-list" role="listbox" aria-label={strings.welcomeStart}>
            {found.map((person, i) => (
              <li
                key={person.id}
                id={optionId(person)}
                role="option"
                aria-selected={i === options.active}
                onPointerMove={() => options.setActive(i)}
                onClick={() => choose(person)}
              >
                <PersonRow person={person} />
              </li>
            ))}
            {found.length === 0 && <li className="none">{strings.searchNoResults}</li>}
          </ul>
        ) : (
          <p id={`${id}-note`} className="welcome-note">
            {strings.welcomeNote}
          </p>
        )}
        <button type="button" className="button" onClick={close}>
          {strings.welcomeSkip}
        </button>
      </div>
    </dialog>
  )
}
