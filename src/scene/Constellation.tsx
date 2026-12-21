import { CameraControls, CameraControlsImpl } from '@react-three/drei'
import { addEffect, Canvas, useThree } from '@react-three/fiber'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { type Graph, lineage } from '../data/graph'
import { preload } from '../ui/preload'
import type { Layout } from './layout'
import { Links } from './Links'
import { type Labels, PersonNode } from './PersonNode'
import { useFontsReady } from './useFontsReady'
import { useTrackpadZoom } from './useTrackpadZoom'

/** The visitor asked to see their household again (`home`), or everybody on show (`everyone`). */
export interface CameraRequest {
  target: 'home' | 'everyone'
  /** Counts the requests, so asking twice still moves the camera. */
  seq: number
}

interface Props {
  /** Who is on show. */
  graph: Graph
  layout: Layout
  /** Generations in the complete tree, so a star keeps its colour while others are hidden. */
  generation: Map<string, number>
  generationCount: number
  selectedId: string | null
  onSelect: (id: string) => void
  /** Who the camera starts on; empty to start on everybody on show. */
  startIds: string[]
  /** Who the camera takes in when another view is chosen; empty for everybody on show. */
  changeIds: string[]
  /** Changes when another view is chosen. */
  viewKey: string
  cameraRequest: CameraRequest | null
  /** Pixels at the top and bottom of the view taken by the controls, which the tree should stay clear of. */
  inset: () => { top: number; bottom: number }
  labels: Labels
  reducedMotion: boolean
  /** True when the person panel covers the right side of a wide screen. */
  panelBeside: boolean
}

const SKY = '#000000'
// Like real stars: the oldest burn orange, the youngest blue-white.
const OLDEST = new THREE.Color('#ffb98a')
const MIDDLE = new THREE.Color('#fff3e4')
const YOUNGEST = new THREE.Color('#bcd6ff')
const FOV = 45
/** How far from the person the camera stops when somebody is opened. */
const FOCUS_DISTANCE = 13
/** The closest the camera comes when it frames a group of people. */
const CLOSEST_FRAME = 16
/** Room around the people framed, sideways and up and down. */
const FRAME_MARGIN = { x: 3.5, y: 3.2 }
/** The least room a star needs above it, and below it with its name and years. */
const STAR_ROOM = { above: 1.4, below: 2.4 }
/** How far the person opened is moved left, to stay clear of the panel beside the tree. */
const PANEL_OFFSET = 3
/** A frame that took longer than this followed a pause, and is counted as a usual one. */
const LONGEST_FRAME_MS = 100
const USUAL_FRAME_MS = 1000 / 60
/** How long the pointer rests on somebody before their portrait is fetched. */
const PREFETCH_AFTER_MS = 150

// The tree is a flat chart: dragging slides it, the wheel or a pinch zooms. It never rotates.
const { ACTION } = CameraControlsImpl
const PAN_WITH_MOUSE = { left: ACTION.TRUCK, middle: ACTION.TRUCK, right: ACTION.TRUCK, wheel: ACTION.DOLLY }
const PAN_WITH_TOUCH = { one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_DOLLY_TRUCK, three: ACTION.TOUCH_DOLLY_TRUCK }

/**
 * The sky is only drawn when something moves, so the first frame after a pause would count the
 * whole pause as its time step, and every animation (the camera's too) would jump to its end. A
 * pause counts as a single frame instead.
 */
function useSteadyClock() {
  const clock = useThree((s) => s.clock)
  useEffect(
    () =>
      addEffect(() => {
        const now = performance.now()
        if (now - clock.oldTime > LONGEST_FRAME_MS) clock.oldTime = now - USUAL_FRAME_MS
      }),
    [clock],
  )
}

/** The family tree as a sky of stars. Waits for the fonts the names are painted in. */
export default function Constellation(props: Props) {
  const fontsReady = useFontsReady()
  if (!fontsReady) return null
  return (
    <Canvas
      className="sky"
      // Drawn only when something moves (see useSteadyClock): a still sky costs nothing.
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: FOV, near: 0.1, far: 4000, position: [0, 0, 60] }}
      gl={{ antialias: true }}
      aria-hidden="true"
    >
      <Scene {...props} />
    </Canvas>
  )
}

function Scene({
  graph,
  layout,
  generation,
  generationCount,
  selectedId,
  onSelect,
  startIds,
  changeIds,
  viewKey,
  cameraRequest,
  inset,
  labels,
  reducedMotion,
  panelBeside,
}: Props) {
  const controls = useRef<CameraControlsImpl>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const size = useThree((s) => s.size)
  const canvas = useThree((s) => s.gl.domElement)
  const { positions } = layout
  useTrackpadZoom(canvas)
  useSteadyClock()

  /** How far the tree reaches from the middle: for the fog and how far out the camera may go. */
  const radius = useMemo(() => {
    let r = 8
    for (const [x, y, z] of positions.values()) r = Math.max(r, Math.hypot(x, y, z))
    return r + 4
  }, [positions])

  const tints = useMemo(() => {
    const last = Math.max(1, generationCount - 1)
    return Array.from({ length: generationCount }, (_, g) => {
      const t = g / last
      return t < 0.5 ? OLDEST.clone().lerp(MIDDLE, t * 2) : MIDDLE.clone().lerp(YOUNGEST, t * 2 - 1)
    })
  }, [generationCount])

  // Somebody no longer on show (the tree changed under the pointer) is no longer hovered.
  const hovered = hoverId && graph.byId.has(hoverId) ? hoverId : null
  const focusId = hovered ?? selectedId
  const focus = useMemo(() => (focusId ? lineage(graph, focusId) : null), [graph, focusId])

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : ''
    return () => void (document.body.style.cursor = '')
  }, [hovered])

  // Somebody pointed at for a moment may well be opened next: their portrait is fetched meanwhile.
  useEffect(() => {
    const portrait = hovered ? graph.byId.get(hovered)?.portrait : null
    if (!portrait) return
    const timer = setTimeout(() => preload(portrait), PREFETCH_AFTER_MS)
    return () => clearTimeout(timer)
  }, [graph, hovered])

  // ---- camera ----------------------------------------------------------------------

  /** The people last framed, until the visitor moves the view or opens somebody: kept framed as the window changes size. */
  const framed = useRef<string[] | null>(null)

  /** Faces these people (everybody on show when none are given) from just far enough to see them all. */
  const frame = useEffectEvent((ids: string[], animate: boolean) => {
    framed.current = ids
    const spots = ids.map((id) => positions.get(id)).filter((p) => p !== undefined)
    const all = spots.length ? spots : [...positions.values()]
    if (!all.length) return
    const xs = all.map((p) => p[0])
    const ys = all.map((p) => p[1])
    const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    // The people go in the part of the view that the controls leave free.
    const { width, height } = size
    const covered = inset()
    const free = Math.max(0.4, 1 - (covered.top + covered.bottom) / height)
    const distance = Math.max(
      CLOSEST_FRAME,
      ((right - left) / 2 + FRAME_MARGIN.x) / (tan * (width / height)),
      ((top - bottom) / 2 + FRAME_MARGIN.y) / (tan * free),
    )
    const x = (left + right) / 2
    // Whoever stands just above them would be cut by the controls at the top: when there is room to
    // spare, the people framed go lower, so the row above is seen whole too.
    const half = distance * tan * free
    const reach = distance * tan * (width / height)
    const above = Math.min(...[...positions.values()].filter((p) => p[1] > top && Math.abs(p[0] - x) < reach).map((p) => p[1]))
    const lowest = bottom - STAR_ROOM.below + half
    const wanted = above + STAR_ROOM.above - half
    const middle = wanted <= lowest ? Math.max((top + bottom) / 2, wanted) : (top + bottom) / 2
    const y = middle + ((covered.top - covered.bottom) / height) * distance * tan
    void controls.current?.setLookAt(x, y, distance, x, y, 0, animate)
  })
  const frameStart = useEffectEvent((animate: boolean) => frame(startIds, animate))
  const frameChange = useEffectEvent((animate: boolean) => frame(changeIds, animate))

  // The household the visit starts on, on arrival; the household or everybody on request; the new
  // tree when another view is chosen. Whoever is opened, the camera flies to them.
  const started = useRef(false)
  const last = useRef({ cameraRequest, viewKey })
  useEffect(() => {
    const camera = controls.current
    if (!camera) return
    const arriving = !started.current
    const animate = !arriving && !reducedMotion
    // On arrival, one made before the sky was ready still counts.
    const requested = arriving || last.current.cameraRequest !== cameraRequest ? cameraRequest : null
    const viewChanged = last.current.viewKey !== viewKey
    last.current = { cameraRequest, viewKey }
    const target = selectedId ? positions.get(selectedId) : undefined

    if (target) {
      framed.current = null
      // Straight on, never from above: a tilted camera makes the upright lines lean. The middle of
      // the view is a little below the person, to leave room for their name.
      const [x, y, z] = target
      const middle = y - 0.6
      void camera.setLookAt(x, middle, z + FOCUS_DISTANCE, x, middle, z, animate)
      void camera.setFocalOffset(panelBeside ? PANEL_OFFSET : 0, 0, 0, animate)
    } else {
      if (requested ? requested.target === 'home' : arriving) frameStart(animate)
      else if (requested) frame([], animate)
      else if (viewChanged) frameChange(animate)
      void camera.setFocalOffset(0, 0, 0, animate)
    }
    started.current = true
  }, [selectedId, positions, reducedMotion, panelBeside, cameraRequest, viewKey])

  // The framing depends on the size of the window (measured a moment after arrival, and on every resize).
  useEffect(
    () => {
      if (framed.current) frame(framed.current, false)
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- runs again whenever the size changes
    [size.width, size.height],
  )

  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, radius * 2.2, radius * 7]} />
      <Links segments={layout.segments} line={focus?.line ?? null} shown={focus?.shown ?? null} />
      {graph.people.map((p) => (
        <PersonNode
          key={p.id}
          person={p}
          position={positions.get(p.id)!}
          tint={tints[generation.get(p.id) ?? 0]}
          emphasis={!focus ? 'normal' : focus.shown.has(p.id) ? 'lit' : 'dim'}
          active={p.id === focusId}
          labels={labels}
          onHover={setHoverId}
          onSelect={onSelect}
        />
      ))}
      <CameraControls
        ref={controls}
        makeDefault
        minDistance={4}
        maxDistance={radius * 4}
        smoothTime={0.35}
        draggingSmoothTime={0.08}
        dollyToCursor
        onControlStart={() => (framed.current = null)}
        mouseButtons={PAN_WITH_MOUSE}
        touches={PAN_WITH_TOUCH}
      />
    </>
  )
}
