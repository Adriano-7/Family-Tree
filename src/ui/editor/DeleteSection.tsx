import { useState } from 'react'
import { strings } from '../strings'

/** Deleting the person, after asking once more. */
export function DeleteSection({ name, busy, onConfirm }: { name: string; busy: boolean; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="danger">
      {confirming ? (
        <>
          <p>{strings.deleteConfirm(name)}</p>
          <div className="actions">
            <button type="button" className="button" disabled={busy} onClick={onConfirm}>
              {strings.deleteYes}
            </button>
            <button type="button" className="quiet" onClick={() => setConfirming(false)}>
              {strings.cancel}
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="quiet" onClick={() => setConfirming(true)}>
          {strings.deletePerson}
        </button>
      )}
    </div>
  )
}
