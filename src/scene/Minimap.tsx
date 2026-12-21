import { type CSSProperties, type PointerEvent, type Ref, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { starSize, TAN, type View } from './framing'
import type { Layout } from './layout'

export interface MinimapHandle {
  /** Marks the part of the tree being looked at. Called for every frame drawn, so it goes past React. */
  mark: (view: View, width: number, height: number) => void
  /** Where the map begins, in pixels from the top of the window. */
  top: () => number
}

interface Props {
  ref: Ref<MinimapHandle>
  layout: Layout
  /** Whoever the view is about: marked on the map. */
  aroundId: string | null
  /** Looks at another part of the tree. `jump` when it was tapped rather than dragged to. */
  onMove: (x: number, y: number, jump: boolean) => void
}

/** Room around the tree on the map. */
const EDGE = 3
/** With stars bigger than this (in pixels) somebody is being looked at closely: the map steps aside. */
const CLOSE_UP = 40
/** How long the map stays once the view is still, in milliseconds: long enough to reach for it. */
const LINGER = 2000

/**
 * The whole tree in small, for one too big to be seen at once: shows which part is on screen, and
 * goes to another when tapped or dragged. It comes up as the view moves and fades once that is still,
 * leaving the people behind it to be seen and tapped. An extra for the pointer: the search does the same by keyboard.
 */
export function Minimap({ ref, layout, aroundId, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const drawing = useRef<SVGSVGElement>(null)
  const frame = useRef<SVGRectElement>(null)
  /** The view last marked: frames are also drawn while it is still, as when a star lights up. */
  const seen = useRef('')
  /** Whether the mouse is over the map, or a finger on it. */
  const held = useRef(false)
  const fading = useRef<ReturnType<typeof setTimeout>>(undefined)

  /** Fades the map in a while, counting again from now. */
  const fadeLater = () => {
    clearTimeout(fading.current)
    fading.current = setTimeout(() => {
      if (!held.current) box.current?.removeAttribute('data-shown')
    }, LINGER)
  }
  useEffect(() => () => clearTimeout(fading.current), [])

  const { positions, segments } = layout
  // The page counts down from the top, the chart up from the bottom: heights change sign.
  const map = useMemo(() => {
    const spots = [...positions.values()]
    const xs = spots.map((p) => p[0])
    const ys = spots.map((p) => -p[1])
    const [x, y] = [Math.min(...xs) - EDGE, Math.min(...ys) - EDGE]
    return {
      x,
      y,
      width: Math.max(...xs) + EDGE - x,
      height: Math.max(...ys) + EDGE - y,
      stars: spots.map((p) => `M${p[0]} ${-p[1]}h0`).join(''),
      lines: segments.map(({ a, b }) => `M${a[0]} ${-a[1]}L${b[0]} ${-b[1]}`).join(''),
    }
  }, [positions, segments])

  useImperativeHandle(
    ref,
    () => ({
      top: () => box.current?.getBoundingClientRect().top ?? window.innerHeight,
      mark: ({ x, y, distance }, width, height) => {
        if (!box.current || !frame.current) return
        const now = [x, y, distance, width, height].map((n) => n.toFixed(2)).join()
        const moved = now !== seen.current
        seen.current = now
        const halfHeight = distance * TAN
        const halfWidth = halfHeight * (width / height)
        // Kept inside the map, so its outline is always seen whole.
        const clampX = (at: number) => Math.min(Math.max(at, map.x), map.x + map.width)
        const clampY = (at: number) => Math.min(Math.max(at, map.y), map.y + map.height)
        const [left, right] = [clampX(x - halfWidth), clampX(x + halfWidth)]
        const [top, bottom] = [clampY(-y - halfHeight), clampY(-y + halfHeight)]
        frame.current.setAttribute('x', String(left))
        frame.current.setAttribute('y', String(top))
        frame.current.setAttribute('width', String(right - left))
        frame.current.setAttribute('height', String(bottom - top))
        const allSeen = right - left >= map.width && bottom - top >= map.height
        if (allSeen || starSize(distance, height) >= CLOSE_UP) box.current.removeAttribute('data-shown')
        else if (moved) {
          box.current.setAttribute('data-shown', '')
          fadeLater()
        }
      },
    }),
    [map],
  )

  const goTo = (e: PointerEvent, jump: boolean) => {
    const area = drawing.current!.getBoundingClientRect()
    const x = map.x + ((e.clientX - area.left) / area.width) * map.width
    const y = map.y + ((e.clientY - area.top) / area.height) * map.height
    onMove(x, -y, jump)
  }

  const around = aroundId ? positions.get(aroundId) : undefined
  return (
    <div
      ref={box}
      className="minimap"
      aria-hidden="true"
      style={{ '--shape': map.width / map.height } as CSSProperties}
      // A finger enters as it touches and leaves as it lifts.
      onPointerEnter={() => {
        held.current = true
      }}
      onPointerLeave={() => {
        held.current = false
        fadeLater()
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        goTo(e, true)
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && goTo(e, false)}
    >
      <svg ref={drawing} viewBox={`${map.x} ${map.y} ${map.width} ${map.height}`}>
        <path className="lines" d={map.lines} />
        <path className="stars" d={map.stars} />
        {around && <path className="stars around" d={`M${around[0]} ${-around[1]}h0`} />}
        <rect ref={frame} rx="1" />
      </svg>
    </div>
  )
}
