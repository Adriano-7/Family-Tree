import { type KeyboardEvent, useState } from 'react'

/**
 * The highlighted row in a list of suggestions under a text box, as in the ARIA combobox
 * pattern: ↑ and ↓ move it (round the ends), Enter chooses it. Call `reset` as the text changes.
 *
 * @returns `onKeyDown` handles those keys, and reports whether it did
 */
export function useActiveOption(count: number, onChoose: (index: number) => void) {
  const [active, setActive] = useState(0)
  // The list may have become shorter since.
  const current = Math.min(active, Math.max(count - 1, 0))

  const onKeyDown = (e: KeyboardEvent): boolean => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (count) setActive((current + (e.key === 'ArrowDown' ? 1 : -1) + count) % count)
      return true
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (count) onChoose(current)
      return true
    }
    return false
  }

  return { active: current, setActive, reset: () => setActive(0), onKeyDown }
}
