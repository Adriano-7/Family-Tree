import { useState } from 'react'
import { readAddress, readPersonId } from '../ui/address'
import { useStoredState } from '../ui/hooks'

/**
 * Whether the welcome is on show: by itself on somebody's first visit, once in each browser, and
 * whenever it is asked for. A link to a person or to a part of the tree opens what it says,
 * with nothing in front: the welcome then waits for a visit to the plain address.
 *
 * @param due whether this visitor may still need it (there are people to see, and none of them was chosen to start at)
 */
export function useWelcome(due: boolean) {
  const [seen, setSeen] = useStoredState('family-tree-welcomed', (stored) => stored === true)
  // As it was on arrival: the address changes with what is on show.
  const [plainVisit] = useState(() => !readAddress(window.location.pathname) && !readPersonId(window.location.hash))
  const [asked, setAsked] = useState(false)
  return {
    open: asked || (due && plainVisit && !seen),
    ask: () => setAsked(true),
    close: () => {
      setAsked(false)
      setSeen(true)
    },
  }
}
