import { Billboard } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { type Ref, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import type { Person } from '../data/types'
import { pictureOf, subscribe } from '../lib/imageQueue'
import { asset, callName, labelName, lifeYears } from '../ui/format'
import type { Vec3 } from './layout'
import { haloTexture, initialsTexture, LABEL_ASPECT, labelTexture, photoTexture } from './textures'

/** `lit`: part of the line in focus. `dim`: outside it. `normal`: nobody is in focus. */
export type NodeEmphasis = 'normal' | 'lit' | 'dim'

/** What is written under each star besides the first name. */
export interface Labels {
  surname: boolean
  years: boolean
}

interface Props {
  person: Person
  position: Vec3
  tint: THREE.Color
  emphasis: NodeEmphasis
  /** Hovered or selected: drawn larger, with the full name. */
  active: boolean
  labels: Labels
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
}

const RADIUS = 0.9
const LABEL_HEIGHT = 0.62
/** Beyond this distance names stop shrinking with distance (up to GROW_MAX times their size). */
const GROW_FROM = 26
const GROW_MAX = 2.7
/** Where somebody can be pointed at: the disc and the name under it, stopping short of the next person in the row. */
const TOUCH = { width: 2.9, height: 3.6, y: -0.6 }
/** A click that dragged further than this (in pixels) was a pan, not a choice. */
const CLICK_SLOP = 6
/** Closer than this to where it is going, a fading or growing star has arrived: no more frames are drawn for it. */
const SETTLED = 0.002
const scratch = new THREE.Vector3()

/** One person: a disc with their photo or initials, a glow in their generation's colour, and their name. */
export function PersonNode({ person, position, tint, emphasis, active, labels, onHover, onSelect }: Props) {
  const group = useRef<THREE.Group>(null)
  const nameGroup = useRef<THREE.Group>(null)
  const disc = useRef<THREE.MeshBasicMaterial>(null)
  const ring = useRef<THREE.MeshBasicMaterial>(null)
  const glow = useRef<THREE.MeshBasicMaterial>(null)
  const fullName = useRef<THREE.MeshBasicMaterial>(null)
  const firstName = useRef<THREE.MeshBasicMaterial>(null)
  const yearsLine = useRef<THREE.MeshBasicMaterial>(null)
  /**
   * Dimming darkens the disc instead of fading it: on the black sky it looks the same, but it stays
   * opaque, so the lines behind it do not show through.
   */
  const brightness = useRef(1)

  const full = labelName(person)
  const first = callName(person)
  const years = labels.years ? lifeYears(person) : ''
  const initials = useMemo(() => initialsTexture(person.name, tint), [person.name, tint])
  const fullTexture = useMemo(() => labelTexture(full), [full])
  const firstTexture = useMemo(() => labelTexture(first), [first])
  const yearsTexture = useMemo(() => (years ? labelTexture(years, true) : null), [years])
  const photo = usePhotoTexture(person.thumb)

  useEffect(() => () => initials.dispose(), [initials])
  useEffect(() => () => fullTexture.dispose(), [fullTexture])
  useEffect(() => () => firstTexture.dispose(), [firstTexture])
  useEffect(() => () => yearsTexture?.dispose(), [yearsTexture])

  // The sky is drawn only when something moves: a change here starts the easing below, which asks
  // for frames until it is done.
  const invalidate = useThree((s) => s.invalidate)
  useEffect(
    () => invalidate(),
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- runs again whenever what the easing aims for changes
    [invalidate, emphasis, active, labels, tint],
  )

  useFrame(({ camera }, delta) => {
    if (!group.current || !nameGroup.current || !disc.current || !ring.current || !glow.current) return
    if (!fullName.current || !firstName.current) return
    // Eases every change over a few frames, at the same pace whatever the frame rate.
    const k = 1 - Math.exp(-delta * 9)
    let moving = false
    const approach = (from: number, to: number) => {
      const next = from + (to - from) * k
      if (Math.abs(to - next) > SETTLED) moving = true
      return next
    }
    const dim = emphasis === 'dim'

    const scale = active ? 1.3 : emphasis === 'lit' ? 1.08 : 1
    group.current.scale.setScalar(approach(group.current.scale.x, scale))
    brightness.current = approach(brightness.current, dim ? 0.22 : 1)
    disc.current.color.setScalar(brightness.current)
    ring.current.color.copy(tint).multiplyScalar(brightness.current ** 1.25) // 1 → 1, 0.22 → 0.15
    glow.current.opacity = approach(glow.current.opacity, dim ? 0.04 : active ? 0.5 : emphasis === 'lit' ? 0.4 : 0.3)

    // Names: the first name under every star; first and last name for the one in focus (or all, if asked).
    const distance = camera.position.distanceTo(group.current.getWorldPosition(scratch))
    const grow = THREE.MathUtils.clamp(distance / GROW_FROM, 1, GROW_MAX)
    nameGroup.current.scale.setScalar(grow)
    nameGroup.current.position.y = -RADIUS - 0.18 - (LABEL_HEIGHT / 2) * grow
    const showFull = active || labels.surname ? 1 : 0
    const strength = dim ? 0.22 : 1
    fullName.current.opacity = approach(fullName.current.opacity, showFull * strength)
    firstName.current.opacity = approach(firstName.current.opacity, (1 - showFull) * strength)
    if (yearsLine.current) yearsLine.current.opacity = approach(yearsLine.current.opacity, strength)
    if (moving) invalidate()
  })

  return (
    <Billboard position={position}>
      <group ref={group}>
        <mesh position-z={-0.05} renderOrder={1}>
          <planeGeometry args={[RADIUS * 5, RADIUS * 5]} />
          <meshBasicMaterial
            ref={glow}
            map={haloTexture()}
            color={tint}
            transparent
            opacity={0.3}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
            fog={false}
          />
        </mesh>
        <mesh renderOrder={2}>
          <ringGeometry args={[RADIUS, RADIUS + 0.07, 64]} />
          <meshBasicMaterial ref={ring} color={tint} toneMapped={false} />
        </mesh>
        <mesh renderOrder={2}>
          <circleGeometry args={[RADIUS, 48]} />
          <meshBasicMaterial ref={disc} map={photo ?? initials} toneMapped={false} />
        </mesh>
        {/* Never drawn, only felt: a small disc is hard to hit with a finger. */}
        <mesh
          position-y={TOUCH.y}
          onPointerOver={(e) => {
            e.stopPropagation()
            onHover(person.id)
          }}
          onPointerOut={() => onHover(null)}
          onClick={(e) => {
            e.stopPropagation()
            if (e.delta < CLICK_SLOP) onSelect(person.id)
          }}
        >
          <planeGeometry args={[TOUCH.width, TOUCH.height]} />
          <meshBasicMaterial visible={false} />
        </mesh>
        <group ref={nameGroup}>
          <LabelPlane material={fullName} texture={fullTexture} />
          <LabelPlane material={firstName} texture={firstTexture} />
          {yearsTexture && <LabelPlane material={yearsLine} texture={yearsTexture} y={-LABEL_HEIGHT * 0.82} />}
        </group>
      </group>
    </Billboard>
  )
}

/** A line of text under a star, faded in and out by its material's opacity. Always drawn on top. */
function LabelPlane({
  material,
  texture,
  y = 0,
}: {
  material: Ref<THREE.MeshBasicMaterial>
  texture: THREE.Texture
  y?: number
}) {
  return (
    <mesh renderOrder={3} position-y={y}>
      <planeGeometry args={[LABEL_HEIGHT * LABEL_ASPECT, LABEL_HEIGHT]} />
      <meshBasicMaterial
        ref={material}
        map={texture}
        transparent
        opacity={0}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
        fog={false}
      />
    </mesh>
  )
}

/** The person's photo as a texture, once it has loaded (see `usePhotoOrder`); null until then, or when there is none. */
function usePhotoTexture(thumb: string | null): THREE.Texture | null {
  const url = thumb ? asset(thumb) : null
  const listen = useCallback((onLoad: () => void) => (url ? subscribe(url, onLoad) : () => {}), [url])
  const picture = useSyncExternalStore(listen, () => (url ? pictureOf(url) : undefined))
  return picture ? photoTexture(picture) : null
}
