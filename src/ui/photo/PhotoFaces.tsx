import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { type PhotoPeople, roundSpot } from '../../data/photos'
import type { Person, PhotoSpot } from '../../data/types'
import { findFaces } from '../../lib/faces/detect'
import { personHref } from '../address'
import { strings } from '../strings'
import { centredIn, CORNERS, type Corner, moveSpot, overlap, resizeSpot, scaleSpot, squareAt, usualSide } from './spot'
import { suggestPeople } from './suggest'
import { type Anchor, WhoIsThis } from './WhoIsThis'

interface Props {
  src: string
  /** A small copy already loaded, shown until the photo arrives. */
  placeholder?: string
  width: number
  height: number
  alt: string
  owner: string
  value: PhotoPeople
  /** Everybody who could be named; the squares show their names. */
  everyone: Person[]
  /** The owner's close relatives, offered among the first for a face. */
  relatives: string[]
  tagging: boolean
  /** Somebody to pick out, because their name is pointed at elsewhere (the list under the photo). */
  highlight?: string | null
  /** Who is in it, or where, changed; `removed` is whoever was just taken out of it. */
  onChange?: (next: PhotoPeople, removed?: string) => void
  /** A named face was followed to its person (outside tagging). */
  onOpen?: (id: string) => void
}

/** The square being named, moved or resized: somebody's, or a new one nobody's yet (`id` null). */
interface Active {
  spot: PhotoSpot
  id: string | null
}

interface Drag {
  pointer: number
  x: number
  y: number
  from: PhotoSpot
  /** The corner being pulled, or none when the whole square is moved. */
  corner: Corner | null
  spot: PhotoSpot
  moved: boolean
}

const percent = (n: number) => `${n * 100}%`
const spotStyle = (spot: PhotoSpot): CSSProperties => ({
  left: percent(spot.x),
  top: percent(spot.y),
  width: percent(spot.w),
  height: percent(spot.h),
})

/** The room the "Quem é?" card takes, in pixels, before it is first measured: its box and six people. */
const CARD_ROOM = 340
/** The least room the card is given, in pixels: past its box, the people in it scroll. */
const CARD_MIN = 160
/** The space kept between the card and the square, and between the card and the edge of the window. */
const CARD_GAP = 20

/** How long keyboard moves wait before they are saved: a few presses in a row are one change. */
const KEY_MOVE_SAVE = 700

/**
 * A photo with the people in it: a square around each face that is known, with their name. Out
 * of tagging the squares show only under the pointer (or after a tap, on a touch screen) and lead
 * to the person; in tagging, faces are looked for, and squares can be named, drawn, moved and
 * resized.
 */
export function PhotoFaces({
  src,
  placeholder,
  width,
  height,
  alt,
  owner,
  value,
  everyone,
  relatives,
  tagging,
  highlight = null,
  onChange,
  onOpen,
}: Props) {
  const size = useMemo(() => ({ width, height }), [width, height])
  const byId = useMemo(() => new Map(everyone.map((p) => [p.id, p])), [everyone])
  const nameOf = (id: string) => byId.get(id)?.name ?? ''
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const fit = useFit(stage, width, height)
  const helpId = useId()

  const [active, setActive] = useState<Active | null>(null)
  // Leaving tagging lets go of the square.
  const [wasTagging, setWasTagging] = useState(tagging)
  if (wasTagging !== tagging) {
    setWasTagging(tagging)
    setActive(null)
  }
  // The card goes under the square when the window has room for it there, otherwise above; and where
  // neither has room, on the roomier side, no taller than that side.
  const [card, setCard] = useState({ above: false, room: 0 })
  useLayoutEffect(() => {
    if (!active || !frame.current) return
    const photo = frame.current.getBoundingClientRect()
    const tall = stage.current?.querySelector('.who-is-this')?.scrollHeight ?? CARD_ROOM
    const above = photo.top + active.spot.y * photo.height - CARD_GAP
    const below = window.innerHeight - (photo.top + (active.spot.y + active.spot.h) * photo.height) - CARD_GAP
    const up = below < tall && above > below
    setCard({ above: up, room: Math.max(CARD_MIN, Math.floor(up ? above : below)) })
  }, [active])
  const [hovered, setHovered] = useState<string | null>(null)
  /** On a touch screen, where nothing is under a pointer: the names shown after a tap. */
  const [showAll, setShowAll] = useState(false)
  /** Who was just named: their square settles with a little pulse. */
  const [named, setNamed] = useState<string | null>(null)
  useEffect(() => {
    if (!named) return
    const timer = setTimeout(() => setNamed(null), 700)
    return () => clearTimeout(timer)
  }, [named])

  // Faces found in the photo, offered to be named.
  const [found, setFound] = useState<{ src: string; spots: PhotoSpot[] } | null>(null)
  useEffect(() => {
    if (!tagging) return
    let live = true
    findFaces(src).then(
      (spots) => live && setFound({ src, spots }),
      (error: unknown) => {
        // Without them, squares can still be drawn by hand.
        console.warn('Could not look for faces', error)
        if (live) setFound({ src, spots: [] })
      },
    )
    return () => {
      live = false
    }
  }, [tagging, src])
  const detecting = tagging && found?.src !== src
  const spotsFound = useMemo(() => (found?.src === src ? found.spots : []), [found, src])

  // Saving reads the latest people, also from a timer or as the photo goes.
  const latest = useRef({ value, onChange })
  useLayoutEffect(() => {
    latest.current = { value, onChange }
  })
  const drag = useRef<Drag | null>(null)

  // A square picked takes the keyboard, so the arrows move it at once; unless its card's box took it.
  const activeSquare = useRef<HTMLButtonElement>(null)
  const picked = active ? (active.id ?? 'new') : null
  useLayoutEffect(() => {
    if (!picked || stage.current?.querySelector('.who-is-this')?.contains(document.activeElement)) return
    activeSquare.current?.focus({ preventScroll: true })
  }, [picked])

  // On a phone the card is a sheet over the bottom of the screen: the photo moves up out of its way, so
  // the face being named stays in sight. It stays put while a square is dragged, under the finger.
  const [lift, setLift] = useState(0)
  useLayoutEffect(() => {
    const sheet = stage.current?.querySelector<HTMLElement>('.who-is-this')
    if (!active || !frame.current || !sheet || drag.current) return
    if (getComputedStyle(sheet).position !== 'fixed') return setLift(0)
    const photo = frame.current.getBoundingClientRect()
    const at = photo.top - (parseFloat(getComputedStyle(frame.current).top) || 0)
    const top = at + active.spot.y * photo.height
    const bottom = at + (active.spot.y + active.spot.h) * photo.height
    const sheetTop = window.innerHeight - sheet.offsetHeight
    setLift(Math.max(0, Math.min(bottom + 16 - sheetTop, top - 12)))
  }, [active])

  const keyMove = useRef<{ id: string; spot: PhotoSpot; timer: ReturnType<typeof setTimeout> } | null>(null)

  const saveSpot = (id: string, spot: PhotoSpot) => {
    const { value: now, onChange: change } = latest.current
    if (now.faces[id]) change?.({ with: now.with, faces: { ...now.faces, [id]: roundSpot(spot) } })
  }
  const flushKeyMove = () => {
    const pending = keyMove.current
    if (!pending) return
    clearTimeout(pending.timer)
    keyMove.current = null
    saveSpot(pending.id, pending.spot)
  }
  const dropKeyMove = () => {
    if (keyMove.current) clearTimeout(keyMove.current.timer)
    keyMove.current = null
  }
  // A move made with the keyboard is kept when the photo goes before it was saved.
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- reads the refs as they are when the photo goes
  useEffect(() => () => flushKeyMove(), [])

  /** Lets go of the square; the keyboard stays on the photo rather than falling out of the viewer. */
  const letGo = () => {
    setActive(null)
    frame.current?.focus({ preventScroll: true })
  }
  const choose = (next: Active | null) => {
    flushKeyMove()
    if (next) setActive(next)
    else letGo()
  }

  const squares = Object.entries(value.faces).filter(([id]) => byId.has(id))
  const taken = Object.values(value.faces)
  const suggestions = tagging
    ? spotsFound.filter(
        (s) =>
          !taken.some((f) => overlap(f, s) > 0.2 || centredIn(s, f) || centredIn(f, s)) &&
          !(active && overlap(active.spot, s) > 0.4),
      )
    : []
  const candidates = useMemo(() => everyone.filter((p) => !(p.id in value.faces)), [everyone, value.faces])
  const suggested = useMemo(
    () =>
      suggestPeople({ owner, with: value.with, faces: value.faces, relatives })
        .map((id) => byId.get(id))
        .filter((p) => p !== undefined),
    [owner, value, relatives, byId],
  )

  /** A click on the photo itself: a new square there, or letting go of a named one. Out of tagging, on a touch screen, shows or hides the names. */
  const clickPhoto = (e: MouseEvent) => {
    if (!tagging) {
      if (window.matchMedia('(hover: none)').matches) setShowAll((shown) => !shown)
      return
    }
    if (active?.id) return choose(null)
    const rect = frame.current!.getBoundingClientRect()
    const [x, y] = [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height]
    choose({ spot: squareAt(x, y, usualSide(spotsFound, size), size), id: null })
  }

  const name = (id: string) => {
    if (!active || !onChange) return
    dropKeyMove()
    const before = active.id
    const faces = { ...value.faces }
    let tagged = value.with
    // Somebody else's square, now this person's: the one it was taken for is not in the photo after all.
    if (before && before !== id) {
      delete faces[before]
      if (before !== owner) tagged = tagged.filter((x) => x !== before)
    }
    faces[id] = roundSpot(active.spot)
    if (id !== owner && !tagged.includes(id)) tagged = [...tagged, id]
    onChange({ with: tagged, faces }, before && before !== id && before !== owner ? before : undefined)
    letGo()
    setNamed(id)
  }

  const remove = (id: string) => {
    if (!onChange) return
    dropKeyMove()
    const { [id]: _, ...faces } = value.faces
    // The photo is kept in its owner's gallery: they stay in it, without their square.
    if (id === owner) onChange({ with: value.with, faces })
    else onChange({ with: value.with.filter((x) => x !== id), faces }, id)
    letGo()
  }

  const startDrag = (corner: Corner | null) => (e: PointerEvent<HTMLElement>) => {
    if (!active || e.button !== 0) return
    e.stopPropagation()
    flushKeyMove()
    frame.current!.setPointerCapture(e.pointerId)
    drag.current = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      from: active.spot,
      corner,
      spot: active.spot,
      moved: false,
    }
  }
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    d.moved ||= Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3
    if (!d.moved) return
    const rect = frame.current!.getBoundingClientRect()
    const [dx, dy] = [(e.clientX - d.x) / rect.width, (e.clientY - d.y) / rect.height]
    d.spot = d.corner ? resizeSpot(d.from, d.corner, dx, dy, size) : moveSpot(d.from, dx, dy)
    const spot = d.spot
    setActive((a) => a && { ...a, spot })
  }
  const onPointerUp = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    drag.current = null
    if (d.moved && active?.id) saveSpot(active.id, d.spot)
  }

  const onSquareKey = (e: KeyboardEvent<HTMLElement>) => {
    if (!active) return
    const step = e.shiftKey ? 0.05 : 0.01
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    let spot: PhotoSpot
    if (e.key in arrows) spot = moveSpot(active.spot, ...arrows[e.key])
    else if (e.key === '+' || e.key === '=') spot = scaleSpot(active.spot, 1.08, size)
    else if (e.key === '-' || e.key === '_') spot = scaleSpot(active.spot, 1 / 1.08, size)
    else {
      if (e.key === 'Escape') choose(null)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && active.id) remove(active.id)
      else {
        // Typing a name on the square types it into the card: the letter goes along to the box.
        if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey)
          stage.current?.querySelector<HTMLInputElement>('.who-is-this input')?.focus()
        return
      }
      e.preventDefault()
      e.stopPropagation()
      return
    }
    e.preventDefault()
    e.stopPropagation()
    setActive({ ...active, spot })
    const id = active.id
    if (!id) return
    if (keyMove.current) clearTimeout(keyMove.current.timer)
    keyMove.current = {
      id,
      spot,
      timer: setTimeout(() => {
        keyMove.current = null
        saveSpot(id, spot)
      }, KEY_MOVE_SAVE),
    }
  }

  const lit = tagging ? null : (hovered ?? highlight)
  const litSpot = active?.spot ?? (lit ? value.faces[lit] : undefined)

  const frameClass = ['photo-frame', tagging && 'tagging', showAll && 'show-all', litSpot && 'has-lit'].filter(Boolean).join(' ')
  return (
    <div ref={stage} className="photo-stage">
      <div
        ref={frame}
        className={frameClass}
        tabIndex={-1}
        style={
          {
            ...(fit ? { width: fit.width, height: fit.height } : {}),
            '--thumb': placeholder ? `url("${placeholder}")` : 'none',
            top: active ? -lift : 0,
          } as CSSProperties
        }
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <img src={src} alt={alt} width={width} height={height} draggable={false} onClick={clickPhoto} />

        {litSpot && (
          <div className="spotlight" aria-hidden="true">
            <span style={spotStyle(litSpot)} />
          </div>
        )}

        {squares.map(([id, spot]) =>
          id === active?.id ? null : tagging ? (
            <button
              key={id}
              type="button"
              className={named === id ? 'face named' : 'face'}
              style={spotStyle(spot)}
              aria-label={strings.faceOf(nameOf(id))}
              onClick={() => choose({ spot, id })}
            >
              <Pill spot={spot}>{nameOf(id)}</Pill>
            </button>
          ) : (
            <a
              key={id}
              className={lit === id ? 'face lit' : 'face'}
              href={personHref(id)}
              style={spotStyle(spot)}
              onClick={() => onOpen?.(id)}
              onPointerEnter={() => setHovered(id)}
              onPointerLeave={() => setHovered(null)}
              onFocus={() => setHovered(id)}
              onBlur={() => setHovered(null)}
            >
              <Pill spot={spot}>{nameOf(id)}</Pill>
            </a>
          ),
        )}

        {suggestions.map((spot, i) => (
          <button
            key={`${spot.x}:${spot.y}`}
            type="button"
            className="face suggested"
            style={{ ...spotStyle(spot), '--i': i } as CSSProperties}
            aria-label={strings.whoIsThis}
            onClick={() => choose({ spot, id: null })}
          >
            <Pill spot={spot}>{strings.whoIsThis}</Pill>
          </button>
        ))}

        {active && (
          <>
            <button
              ref={activeSquare}
              type="button"
              className="face active"
              style={spotStyle(active.spot)}
              aria-label={active.id ? nameOf(active.id) : strings.newFace}
              aria-describedby={helpId}
              onPointerDown={startDrag(null)}
              onKeyDown={onSquareKey}
            >
              {CORNERS.map((corner) => (
                <span key={corner} className={`handle ${corner}`} onPointerDown={startDrag(corner)} aria-hidden="true" />
              ))}
            </button>
            <p id={helpId} hidden>
              {strings.faceKeys}
            </p>
            <WhoIsThis
              key={active.id ?? 'new'}
              candidates={candidates}
              suggested={suggested}
              current={active.id ? (byId.get(active.id) ?? null) : null}
              currentIsOwner={active.id === owner}
              anchor={anchorOf(active.spot, card.above, card.room)}
              onChoose={name}
              onRemove={() => active.id && remove(active.id)}
              onDismiss={() => choose(null)}
            />
          </>
        )}

        {detecting && (
          <p className="finding-faces" role="status">
            <span className="spinner" aria-hidden="true" />
            {strings.findingFaces}
          </p>
        )}
      </div>
    </div>
  )
}

/** A name under a square: above it near the bottom of the photo, and kept from running off the sides. */
function Pill({ spot, children }: { spot: PhotoSpot; children: ReactNode }) {
  const centre = spot.x + spot.w / 2
  const place = [spot.y + spot.h > 0.86 && 'above', centre < 0.14 ? 'start' : centre > 0.86 && 'end'].filter(Boolean)
  return <span className={['face-name', ...place].join(' ')}>{children}</span>
}

/** Where the card goes: under the square, or above it. */
const anchorOf = (spot: PhotoSpot, above: boolean, room: number): Anchor => ({
  x: spot.x + spot.w / 2,
  y: above ? spot.y : spot.y + spot.h,
  above,
  room,
})

/**
 * The size the photo is shown at: as big as the space around it allows, without going past its own
 * size, and the same shape, so the squares can be placed in fractions of it.
 */
function useFit(stage: RefObject<HTMLDivElement | null>, width: number, height: number) {
  const [fit, setFit] = useState<{ width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => {
      const scale = Math.min(el.clientWidth / width, el.clientHeight / height, 1)
      setFit((last) => {
        const next = { width: Math.floor(width * scale), height: Math.floor(height * scale) }
        return last && last.width === next.width && last.height === next.height ? last : next
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [stage, width, height])
  return fit
}
