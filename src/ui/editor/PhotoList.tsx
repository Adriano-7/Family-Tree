import { useState } from 'react'
import type { Person } from '../../data/types'
import { asset } from '../format'
import { IdentifyIcon } from '../icons'
import { PeoplePicker } from '../PeoplePicker'
import { strings } from '../strings'
import { FileButton } from './fields'
import { fromSharedPeople, type OwnPhoto, SELF, type SharedPhoto, sharedPeople, tagOwn, tagShared } from './form'
import { TagPhotoDialog } from './TagPhotoDialog'

interface Props {
  photos: OwnPhoto[]
  shared: SharedPhoto[]
  /** Who can be marked as appearing in a photo. */
  candidates: Person[]
  /** The person being edited, as the form describes them now (their id is `SELF` in their own photos). */
  self: Person
  /** Their id: empty for somebody new. */
  selfId: string
  /** The close relatives of a photo's owner, offered first for a face. */
  relativesOf: (owner: string) => string[]
  onPhotos: (change: (photos: OwnPhoto[]) => OwnPhoto[]) => void
  onShared: (change: (shared: SharedPhoto[]) => SharedPhoto[]) => void
  onAdd: (files: File[]) => void
}

/** Those of these people who have a square in the photo. */
const placedIn = (photo: OwnPhoto | SharedPhoto, people: Person[]) => people.filter((p) => p.id in photo.faces)

const sharedKey = (photo: SharedPhoto) => `${photo.owner}:${photo.src}`

/** The person's own photos, then the ones others keep that they appear in; each with its caption and who is in it. */
export function PhotoList({ photos, shared, candidates, self, selfId, relativesOf, onPhotos, onShared, onAdd }: Props) {
  /** The photo whose people are being named: an own photo's key, or a shared photo's owner and address. */
  const [tagging, setTagging] = useState<string | null>(null)
  const changeOwn = (key: string, change: Partial<OwnPhoto>) =>
    onPhotos((list) => list.map((photo) => (photo.key === key ? { ...photo, ...change } : photo)))
  const changeShared = (target: SharedPhoto, change: Partial<SharedPhoto>) =>
    onShared((list) =>
      list.map((photo) => (photo.owner === target.owner && photo.src === target.src ? { ...photo, ...change } : photo)),
    )
  const present = shared.filter((photo) => photo.present)
  const asSelf = (id: string) => ({ ...self, id })

  const ownTagged = photos.find((photo) => photo.key === tagging)
  // Looked for among them all: taking this person out of it in the dialog must not close it.
  const sharedTagged = shared.find((photo) => sharedKey(photo) === tagging)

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
              fixed={placedIn(photo, [asSelf(SELF)])}
              placed={Object.keys(photo.faces).length}
              candidates={candidates}
              onCaption={(caption) => changeOwn(photo.key, { caption })}
              onTagged={(ids) => changeOwn(photo.key, tagOwn(photo, ids))}
              onIdentify={() => setTagging(photo.key)}
              onRemove={() => onPhotos((list) => list.filter((other) => other.key !== photo.key))}
            />
          ))}
          {present.map((photo) => (
            <PhotoRow
              key={sharedKey(photo)}
              src={asset(photo.thumb ?? photo.src)}
              caption={photo.caption}
              tagged={photo.with}
              fixed={placedIn(photo, [...candidates.filter((c) => c.id === photo.owner), asSelf(selfId)])}
              placed={Object.keys(photo.faces).length}
              // Its owner is in it already.
              candidates={candidates.filter((c) => c.id !== photo.owner)}
              onCaption={(caption) => changeShared(photo, { caption })}
              onTagged={(ids) => changeShared(photo, tagShared(photo, ids, selfId))}
              onIdentify={() => setTagging(sharedKey(photo))}
              onRemove={() => changeShared(photo, { present: false })}
            />
          ))}
        </ul>
      )}
      <div className="actions">
        <FileButton label={strings.addPhotos} multiple onFiles={onAdd} />
      </div>

      {ownTagged && (
        <TagPhotoDialog
          src={ownTagged.view}
          placeholder={ownTagged.preview}
          width={ownTagged.width}
          height={ownTagged.height}
          caption={ownTagged.caption}
          owner={SELF}
          value={{ with: ownTagged.with, faces: ownTagged.faces }}
          everyone={[asSelf(SELF), ...candidates]}
          relatives={relativesOf(SELF)}
          onChange={(next) => changeOwn(ownTagged.key, next)}
          onClose={() => setTagging(null)}
        />
      )}
      {sharedTagged && (
        <TagPhotoDialog
          src={asset(sharedTagged.src)}
          placeholder={sharedTagged.thumb ? asset(sharedTagged.thumb) : undefined}
          width={sharedTagged.width}
          height={sharedTagged.height}
          caption={sharedTagged.caption}
          owner={sharedTagged.owner}
          value={sharedPeople(sharedTagged, selfId)}
          everyone={[asSelf(selfId), ...candidates]}
          relatives={relativesOf(sharedTagged.owner)}
          onChange={(next) => changeShared(sharedTagged, fromSharedPeople(next, selfId))}
          onClose={() => setTagging(null)}
        />
      )}
    </div>
  )
}

interface PhotoRowProps {
  src: string
  caption: string
  tagged: string[]
  /** The photo's owner and the person being edited, once they have a square: they leave with the photo, not from the list. */
  fixed: Person[]
  /** How many people in it have a square. */
  placed: number
  candidates: Person[]
  onCaption: (caption: string) => void
  onTagged: (ids: string[]) => void
  onIdentify: () => void
  onRemove: () => void
}

function PhotoRow({ src, caption, tagged, fixed, placed, candidates, onCaption, onTagged, onIdentify, onRemove }: PhotoRowProps) {
  return (
    <li>
      <button type="button" className="photo-thumb" onClick={onIdentify} aria-label={strings.identifyPeople}>
        <img src={src} alt="" />
      </button>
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
        <PeoplePicker label={strings.photoWith} candidates={candidates} value={tagged} fixed={fixed} onChange={onTagged} />
        <p className="photo-identify">
          <button type="button" className="quiet" onClick={onIdentify}>
            <IdentifyIcon />
            {strings.identifyPeople}
          </button>
          {placed > 0 && <span>{strings.peopleTagged(placed)}</span>}
        </p>
      </div>
    </li>
  )
}
