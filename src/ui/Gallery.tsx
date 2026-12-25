import { useEffect, useMemo, useRef, useState } from 'react'
import type { PhotoEdit } from '../data/edit'
import type { Graph } from '../data/graph'
import type { PersonPhoto, PhotoPeople } from '../data/photos'
import { personHref } from './address'
import { errorMessage } from './errors'
import { asset, namesTogether } from './format'
import { CloseIcon, IdentifyIcon } from './icons'
import { PhotoFaces } from './photo/PhotoFaces'
import { closeRelatives } from './photo/suggest'
import { preload } from './preload'
import { strings } from './strings'
import { useSwipe } from './useSwipe'

const keyOf = (photo: PersonPhoto) => `${photo.owner}:${photo.src}`
const peopleOf = (photo: PersonPhoto): PhotoPeople => ({ with: photo.with ?? [], faces: photo.faces ?? {} })

/** How long "Desfazer" is offered after somebody is taken out of a photo. */
const UNDO_FOR = 6000

interface Props {
  images: PersonPhoto[]
  graph: Graph
  /** Saves who is in a photo and where. Without it the photos can only be looked at. */
  onEditPhoto?: (edit: PhotoEdit) => Promise<void>
}

/** The grid of a person's photos, and the viewer they open in, where the people in them can be named. */
export function Gallery({ images, graph, onEditPhoto }: Props) {
  /**
   * The open photo, followed by its owner and address rather than its place: naming somebody in it
   * can take it out of this person's photos, and it stays on show until the viewer moves on.
   */
  const [open, setOpen] = useState<{ key: string; photo: PersonPhoto; index: number } | null>(null)
  const index = open ? images.findIndex((img) => keyOf(img) === open.key) : -1
  if (open && index >= 0 && (images[index] !== open.photo || index !== open.index))
    setOpen({ key: open.key, photo: images[index], index })
  const current = open ? (index >= 0 ? images[index] : open.photo) : null

  const [tagging, setTagging] = useState(false)
  /** Changes on their way to the store, shown already. */
  const [pending, setPending] = useState<ReadonlyMap<string, PhotoPeople>>(new Map())
  const [error, setError] = useState('')
  const [undo, setUndo] = useState<{ photo: PersonPhoto; before: PhotoPeople; name: string } | null>(null)
  /** The pointer is on the offer to undo: it stays while it is read. */
  const [keepUndo, setKeepUndo] = useState(false)
  /** Somebody whose name under the photo is pointed at: their face is picked out. */
  const [highlight, setHighlight] = useState<string | null>(null)
  /** A photo swiped to comes in from the side it was pulled towards. */
  const [entering, setEntering] = useState<'next' | 'previous' | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (current && !d.open) d.showModal()
    if (!current && d.open) d.close()
  }, [current])

  // While the viewer is open, Escape is for it, even when the keyboard's place fell out of it (with a
  // button that went away, such as Concluído): one step back, never the person panel behind.
  const isOpen = current !== null
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || dialog.current?.contains(e.target as Node)) return
      e.preventDefault()
      e.stopPropagation()
      if (tagging) setTagging(false)
      else dialog.current?.close()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [isOpen, tagging])

  useEffect(() => {
    if (!undo || keepUndo) return
    const timer = setTimeout(() => setUndo(null), UNDO_FOR)
    return () => clearTimeout(timer)
  }, [undo, keepUndo])

  // With a photo open, the ones on either side are fetched, so the arrows show them at once.
  useEffect(() => {
    if (index < 0 || images.length < 2) return
    preload(images[(index + 1) % images.length].src)
    preload(images[(index - 1 + images.length) % images.length].src)
  }, [index, images])

  const owner = current?.owner
  const relatives = useMemo(() => (owner ? closeRelatives(graph, owner) : []), [graph, owner])

  const openAt = (i: number, from: typeof entering = null) => {
    setOpen({ key: keyOf(images[i]), photo: images[i], index: i })
    setHighlight(null)
    setError('')
    setEntering(from)
  }
  const close = () => {
    setOpen(null)
    setTagging(false)
    setUndo(null)
    setError('')
  }
  const step = (by: number, swiped = false) => {
    if (!open || !images.length) return
    // When the open photo has left the list, the one that took its place comes next.
    const from = index >= 0 ? index : by > 0 ? open.index - 1 : open.index
    openAt((((from + by) % images.length) + images.length) % images.length, swiped ? (by > 0 ? 'next' : 'previous') : null)
  }
  // On a phone, as in its own gallery. Not while naming people: dragging there moves a square.
  useSwipe(dialog, isOpen && !tagging && images.length > 1, (by) => step(by, true))

  const shown = (photo: PersonPhoto) => pending.get(keyOf(photo)) ?? peopleOf(photo)

  const change = async (photo: PersonPhoto, next: PhotoPeople, removed?: string) => {
    if (!onEditPhoto) return
    const key = keyOf(photo)
    const before = shown(photo)
    setPending((map) => new Map(map).set(key, next))
    setError('')
    setUndo(removed ? { photo, before, name: graph.byId.get(removed)?.name ?? '' } : null)
    try {
      await onEditPhoto({ owner: photo.owner, src: photo.src, caption: photo.caption, with: next.with, faces: next.faces })
      // A photo that left this person's photos stays on screen from its copy: the copy learns the change too.
      setOpen((o) => (o?.key === key ? { ...o, photo: { ...o.photo, with: next.with, faces: next.faces } } : o))
    } catch (e) {
      setError(errorMessage(e))
      setUndo(null)
    } finally {
      // Saved (or not): the photo itself shows how it is now, unless a later change is still on its way.
      setPending((map) => {
        if (map.get(key) !== next) return map
        const rest = new Map(map)
        rest.delete(key)
        return rest
      })
    }
  }

  const people = current ? shown(current) : null
  const inPhoto = current && people ? [current.owner, ...people.with.filter((x) => x !== current.owner)] : []
  const peopleInPhoto = inPhoto.map((id) => graph.byId.get(id)).filter((p) => p !== undefined)
  const shortNames = namesTogether(peopleInPhoto)

  return (
    <>
      {images.length > 0 && (
        <section>
          <h3>{strings.photos}</h3>
          <ul className="gallery">
            {images.map((img, i) => (
              <li key={keyOf(img)}>
                <button
                  type="button"
                  onClick={() => openAt(i)}
                  // About to be opened: the whole photo is fetched meanwhile (the grid shows its small copy).
                  onPointerEnter={() => preload(img.src)}
                  onFocus={() => preload(img.src)}
                  aria-label={`${strings.openPhoto}: ${img.caption || i + 1}`}
                >
                  <img src={asset(img.thumb ?? img.src)} alt={img.caption} width={img.width} height={img.height} loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <dialog
        ref={dialog}
        className="lightbox"
        onClose={close}
        onCancel={(e) => {
          // Escape while naming people only leaves the naming: the photo stays open.
          if (!tagging) return
          e.preventDefault()
          setTagging(false)
        }}
        // A click on the dark space around the photo closes it (not while naming: it was aimed at a face).
        onClick={(e) => {
          const target = e.target as Element
          const around = e.target === e.currentTarget || target.tagName === 'FIGURE' || target.classList.contains('photo-stage')
          if (around && !tagging) close()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // Keep Escape from also closing the person panel behind the photo.
            e.stopPropagation()
            if (tagging) {
              e.preventDefault()
              setTagging(false)
            }
            return
          }
          if (e.target instanceof HTMLInputElement) return
          if (e.key === 'ArrowRight') step(1)
          if (e.key === 'ArrowLeft') step(-1)
        }}
      >
        {current && people && (
          <figure
            data-enter={entering ?? undefined}
            onAnimationEnd={(e) => (e.target as Element).classList.contains('photo-stage') && setEntering(null)}
          >
            <PhotoFaces
              key={keyOf(current)}
              src={asset(current.src)}
              placeholder={current.thumb ? asset(current.thumb) : undefined}
              width={current.width}
              height={current.height}
              alt={current.caption}
              owner={current.owner}
              value={people}
              everyone={graph.people}
              relatives={relatives}
              tagging={tagging}
              highlight={highlight}
              onChange={(next, removed) => void change(current, next, removed)}
              onOpen={close}
            />
            {tagging ? (
              <p className="tag-help">{strings.tagHelp}</p>
            ) : (
              current.caption && <p className="photo-title">{current.caption}</p>
            )}
            {peopleInPhoto.length > 1 && (
              <ul className="in-photo" aria-label={strings.inPhoto}>
                {peopleInPhoto.map(({ id, name }) => (
                  <li key={id}>
                    <a
                      href={personHref(id)}
                      title={name}
                      onClick={close}
                      onPointerEnter={() => setHighlight(id)}
                      onPointerLeave={() => setHighlight(null)}
                      onFocus={() => setHighlight(id)}
                      onBlur={() => setHighlight(null)}
                    >
                      {shortNames.get(id)}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {error && (
              <p className="photo-error" role="alert">
                {error}
              </p>
            )}
            <div className="photo-actions">
              {images.length > 1 && (
                <button type="button" className="previous" onClick={() => step(-1)} aria-label={strings.previousPhoto}>
                  ‹
                </button>
              )}
              {onEditPhoto &&
                (tagging ? (
                  <button type="button" className="primary" onClick={() => setTagging(false)}>
                    {strings.done}
                  </button>
                ) : (
                  <button type="button" className="identify" title={strings.identifyHelp} onClick={() => setTagging(true)}>
                    <IdentifyIcon />
                    {strings.identify}
                  </button>
                ))}
              {images.length > 1 && (
                <button type="button" className="next" onClick={() => step(1)} aria-label={strings.nextPhoto}>
                  ›
                </button>
              )}
            </div>
            {!tagging && (
              <button type="button" className="close-photo" aria-label={strings.close} onClick={close}>
                <CloseIcon />
              </button>
            )}
            {undo && (
              <div
                className="undo-toast"
                role="status"
                onPointerEnter={() => setKeepUndo(true)}
                onPointerLeave={() => setKeepUndo(false)}
              >
                <span>{strings.leftPhoto(undo.name)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setUndo(null)
                    setKeepUndo(false)
                    void change(undo.photo, undo.before)
                  }}
                >
                  {strings.undo}
                </button>
              </div>
            )}
          </figure>
        )}
      </dialog>
    </>
  )
}
