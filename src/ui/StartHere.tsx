import { useEffect, useRef, useState } from 'react'
import { HomeFilledIcon, HomeIcon } from './icons'
import { strings } from './strings'

interface Props {
  /** What the person is called, for the help. */
  name: string
  /** Whether the tree starts at them: as it does for everybody, by this browser's choice, or not. */
  startsHere: 'usually' | 'chosen' | false
  /** Makes the tree start at this person, in this browser. */
  onStart: () => void
}

/**
 * Where the tree starts, from one person's panel: with the house of Início, outlined to make it
 * start here, filled in where it does. A choice of this browser only, and it says so. To start
 * somewhere else, the same is done from somebody else's panel. Starts afresh for each person.
 */
export function StartHere({ name, startsHere, onStart }: Props) {
  /** Chosen just now: the keyboard goes on to the words that say so, and the house greets it. */
  const [justChosen, setJustChosen] = useState(false)
  const status = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (justChosen) status.current?.focus({ preventScroll: true })
  }, [justChosen])

  if (!startsHere)
    return (
      <button
        type="button"
        className="start-here"
        title={strings.startHereHelp(name)}
        onClick={() => {
          setJustChosen(true)
          onStart()
        }}
      >
        <HomeIcon />
        {strings.startHere}
      </button>
    )

  return (
    <div className={justChosen ? 'starts-here just-chosen' : 'starts-here'}>
      <HomeFilledIcon />
      <p ref={status} tabIndex={-1}>
        {startsHere === 'chosen' ? strings.startsHereChosen : strings.startsHere}
      </p>
    </div>
  )
}
