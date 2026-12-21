import { useEffect, useId, useRef } from 'react'
import { useEscapeKey } from '../hooks'
import { strings } from '../strings'

/** Takes the place of the save bar to ask before throwing changes away. Escape goes back to the form. */
export function DiscardQuestion({ onDiscard, onKeep }: { onDiscard: () => void; onKeep: () => void }) {
  const questionId = useId()
  const keepButton = useRef<HTMLButtonElement>(null)

  // The safe answer has the keyboard; going back to the form returns it to the field it came from.
  useEffect(() => {
    const before = document.activeElement
    keepButton.current?.focus()
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  useEscapeKey(onKeep)

  return (
    <div className="actions save-bar" role="alertdialog" aria-labelledby={questionId}>
      <p id={questionId}>{strings.discardConfirm}</p>
      <button ref={keepButton} type="button" className="primary" onClick={onKeep}>
        {strings.keepEditing}
      </button>
      <button type="button" className="button" onClick={onDiscard}>
        {strings.discardYes}
      </button>
    </div>
  )
}
