import type { Person } from '../../data/types'
import { asset } from '../format'
import { PeoplePicker } from '../PeoplePicker'
import { strings } from '../strings'
import { FileButton } from './fields'
import type { OwnPhoto, SharedPhoto } from './form'

interface Props {
  photos: OwnPhoto[]
  shared: SharedPhoto[]
  /** Who can be marked as appearing in a photo. */
  candidates: Person[]
  onPhotos: (change: (photos: OwnPhoto[]) => OwnPhoto[]) => void
  onShared: (change: (shared: SharedPhoto[]) => SharedPhoto[]) => void
  onAdd: (files: File[]) => void
}

/** The person's own photos, then the ones others keep that they appear in; each with its caption and who else is in it. */
export function PhotoList({ photos, shared, candidates, onPhotos, onShared, onAdd }: Props) {
  const changeOwn = (key: string, change: Partial<OwnPhoto>) =>
    onPhotos((list) => list.map((photo) => (photo.key === key ? { ...photo, ...change } : photo)))
  const changeShared = (target: SharedPhoto, change: Partial<SharedPhoto>) =>
    onShared((list) =>
      list.map((photo) => (photo.owner === target.owner && photo.src === target.src ? { ...photo, ...change } : photo)),
    )
  const present = shared.filter((photo) => photo.present)

  return (
    <div className="field">
      <span className="label">{strings.fieldPhotos}</span>
      {(photos.length > 0 || present.length > 0) && (
        <ul className="photo-list">
          {photos.map((photo) => (
            <PhotoRow
              key={photo.key}
              src={photo.preview}
              caption={photo.caption}
              tagged={photo.with}
              candidates={candidates}
              onCaption={(caption) => changeOwn(photo.key, { caption })}
              onTagged={(ids) => changeOwn(photo.key, { with: ids })}
              onRemove={() => onPhotos((list) => list.filter((other) => other.key !== photo.key))}
            />
          ))}
          {present.map((photo) => (
            <PhotoRow
              key={`${photo.owner}:${photo.src}`}
              src={asset(photo.thumb ?? photo.src)}
              caption={photo.caption}
              tagged={photo.with}
              // Its owner is in it already.
              candidates={candidates.filter((c) => c.id !== photo.owner)}
              onCaption={(caption) => changeShared(photo, { caption })}
              onTagged={(ids) => changeShared(photo, { with: ids })}
              onRemove={() => changeShared(photo, { present: false })}
            />
          ))}
        </ul>
      )}
      <div className="actions">
        <FileButton label={strings.addPhotos} multiple onFiles={onAdd} />
      </div>
    </div>
  )
}

interface PhotoRowProps {
  src: string
  caption: string
  tagged: string[]
  candidates: Person[]
  onCaption: (caption: string) => void
  onTagged: (ids: string[]) => void
  onRemove: () => void
}

function PhotoRow({ src, caption, tagged, candidates, onCaption, onTagged, onRemove }: PhotoRowProps) {
  return (
    <li>
      <img src={src} alt="" />
      <input
        aria-label={strings.caption}
        placeholder={strings.caption}
        value={caption}
        onChange={(e) => onCaption(e.target.value)}
      />
      <button type="button" className="quiet" onClick={onRemove}>
        {strings.removePhoto}
      </button>
      <div className="photo-with">
        <PeoplePicker label={strings.photoWith} candidates={candidates} value={tagged} onChange={onTagged} />
      </div>
    </li>
  )
}
