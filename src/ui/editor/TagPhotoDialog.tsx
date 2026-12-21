import { useEffect, useRef } from 'react'
import type { PhotoPeople } from '../../data/photos'
import type { Person } from '../../data/types'
import { PhotoFaces } from '../photo/PhotoFaces'
import { strings } from '../strings'

interface Props {
  src: string
  /** A small copy already loaded, shown until the photo arrives. */
  placeholder?: string
  width: number
  height: number
  caption: string
  owner: string
  value: PhotoPeople
  everyone: Person[]
  relatives: string[]
  onChange: (next: PhotoPeople) => void
  onClose: () => void
}

/**
 * Naming the people in a photo from the person form, before it is saved (a new photo is not even
 * uploaded yet): the photo viewer's look, with the changes going into the form.
 */
export function TagPhotoDialog({
  src,
  placeholder,
  width,
  height,
  caption,
  owner,
  value,
  everyone,
  relatives,
  onChange,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="lightbox"
      onClose={onClose}
      // Escape closes this, not the form behind it (which would throw the changes away).
      onKeyDown={(e) => e.key === 'Escape' && e.stopPropagation()}
    >
      <figure>
        <PhotoFaces
          src={src}
          placeholder={placeholder}
          width={width}
          height={height}
          alt={caption}
          owner={owner}
          value={value}
          everyone={everyone}
          relatives={relatives}
          tagging
          onChange={(next) => onChange(next)}
        />
        <p className="tag-help">{strings.tagHelp}</p>
        <div className="photo-actions">
          <button type="button" className="primary" onClick={() => dialog.current?.close()}>
            {strings.done}
          </button>
        </div>
      </figure>
    </dialog>
  )
}
