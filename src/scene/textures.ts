/** Pictures for the stars: faces, and, painted on canvases, their glow, the initials of people without a photo, and names. */
import * as THREE from 'three'
import type { Picture } from '../lib/imageQueue'
import { initialsOf } from '../ui/format'

const DISPLAY_FONT = '"Hanken Grotesk"'
const FALLBACK_FONTS = 'system-ui, sans-serif'
export const LABEL_FONT = `500 40px ${DISPLAY_FONT}`
export const INITIALS_FONT = `500 92px ${DISPLAY_FONT}`

/** Width over height of a name label. */
export const LABEL_ASPECT = 512 / 80

function canvas(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return [c, c.getContext('2d')!] as const
}

function toTexture(c: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

let halo: THREE.Texture | undefined
/** The soft round glow behind every star; one texture shared by all. */
export function haloTexture() {
  if (halo) return halo
  const [c, ctx] = canvas(128, 128)
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)')
  gradient.addColorStop(0.22, 'rgba(255,255,255,0.3)')
  gradient.addColorStop(0.42, 'rgba(255,255,255,0.1)')
  gradient.addColorStop(0.68, 'rgba(255,255,255,0.025)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return (halo = toTexture(c))
}

const photos = new WeakMap<Picture, THREE.Texture>()
/**
 * A face, as a texture made once and kept for the visit (as the picture is): a star hidden by a
 * filter and shown again has its face at once.
 */
export function photoTexture(picture: Picture) {
  let texture = photos.get(picture)
  if (!texture) {
    texture = new THREE.Texture(picture)
    texture.colorSpace = THREE.SRGBColorSpace
    if (typeof ImageBitmap !== 'undefined' && picture instanceof ImageBitmap) {
      // WebGL does not turn bitmaps upside down on the way in, as it does images: the picture is flipped here instead.
      texture.flipY = false
      texture.repeat.set(1, -1)
      texture.offset.set(0, 1)
    }
    texture.needsUpdate = true
    photos.set(picture, texture)
  }
  return texture
}

/** Stands in for the portrait of someone without a photo: their initials on a disc in their generation's colour. */
export function initialsTexture(name: string, tint: THREE.Color) {
  const [c, ctx] = canvas(256, 256)
  const gradient = ctx.createRadialGradient(128, 90, 10, 128, 128, 150)
  gradient.addColorStop(0, `#${tint.clone().multiplyScalar(0.24).getHexString()}`)
  gradient.addColorStop(1, `#${tint.clone().multiplyScalar(0.07).getHexString()}`)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = `#${tint.clone().lerp(new THREE.Color('#ffffff'), 0.35).getHexString()}`
  ctx.font = `${INITIALS_FONT}, ${FALLBACK_FONTS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(initialsOf(name), 128, 134)
  return toTexture(c)
}

/** A name to write under a star; shrunk to fit. `muted`: smaller and greyer, for the years under a name. */
export function labelTexture(text: string, muted = false) {
  const [c, ctx] = canvas(512, 80)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = muted ? 32 : 40
  do {
    ctx.font = `500 ${size}px ${DISPLAY_FONT}, ${FALLBACK_FONTS}`
    size -= 2
  } while (ctx.measureText(text).width > 496 && size > 18)
  ctx.shadowColor = 'rgba(0,0,0,0.95)'
  ctx.shadowBlur = 8
  ctx.fillStyle = muted ? '#a3a5ad' : '#f2efe9'
  // Painted twice: the shadow doubles up into a dark halo that keeps the name readable over lines.
  ctx.fillText(text, 256, 42)
  ctx.fillText(text, 256, 42)
  return toTexture(c)
}
