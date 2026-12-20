/**
 * Moving and sizing the square around a face. Spots are in fractions of the photo's width and
 * height; the square is square on screen, so its width and height differ as fractions of a photo
 * that is not square itself.
 */
import type { PhotoSpot } from '../../data/types'

export interface Size {
  width: number
  height: number
}

export type Corner = 'nw' | 'ne' | 'sw' | 'se'
export const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se']

/** The smallest square, as a share of the photo's shorter side: a face further away is not worth naming. */
export const MIN_SIDE = 0.04
/** A new square drawn by hand, when no faces were found to measure it by. */
export const NEW_SIDE = 0.18

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high)

/** The side of the square, in the photo's pixels. */
export const sideOf = (spot: PhotoSpot, size: Size) => spot.w * size.width

/** The biggest square that fits, and the smallest worth having, in pixels. */
const limits = (size: Size) => {
  const short = Math.min(size.width, size.height)
  return { min: short * MIN_SIDE, max: short }
}

/** A square of this many pixels a side, centred on a point (in fractions) and kept inside the photo. */
export function squareAt(cx: number, cy: number, side: number, size: Size): PhotoSpot {
  const { min, max } = limits(size)
  const s = clamp(side, min, max)
  const [w, h] = [s / size.width, s / size.height]
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h }
}

/** The square moved by this much (in fractions), stopping at the edges of the photo. */
export function moveSpot(spot: PhotoSpot, dx: number, dy: number): PhotoSpot {
  return { ...spot, x: clamp(spot.x + dx, 0, 1 - spot.w), y: clamp(spot.y + dy, 0, 1 - spot.h) }
}

/**
 * The square with one corner dragged by this much (in fractions), the opposite corner staying
 * where it is. It stays square: it follows whichever way the pointer went further.
 */
export function resizeSpot(spot: PhotoSpot, corner: Corner, dx: number, dy: number, size: Size): PhotoSpot {
  const west = corner === 'nw' || corner === 'sw'
  const north = corner === 'nw' || corner === 'ne'
  const side = sideOf(spot, size)
  // How much each way of dragging would grow the square, in pixels.
  const grow = [(west ? -dx : dx) * size.width, (north ? -dy : dy) * size.height]
  const wanted = side + (Math.abs(grow[0]) > Math.abs(grow[1]) ? grow[0] : grow[1])
  // The fixed corner, in pixels, and the room there is from it to the edges being dragged towards.
  const fixedX = (west ? spot.x + spot.w : spot.x) * size.width
  const fixedY = (north ? spot.y + spot.h : spot.y) * size.height
  const room = Math.min(west ? fixedX : size.width - fixedX, north ? fixedY : size.height - fixedY)
  const { min } = limits(size)
  const s = clamp(wanted, Math.min(min, room), room)
  const x = west ? fixedX - s : fixedX
  const y = north ? fixedY - s : fixedY
  return { x: x / size.width, y: y / size.height, w: s / size.width, h: s / size.height }
}

/** The square made bigger or smaller about its centre (the + and − keys). */
export function scaleSpot(spot: PhotoSpot, factor: number, size: Size): PhotoSpot {
  return squareAt(spot.x + spot.w / 2, spot.y + spot.h / 2, sideOf(spot, size) * factor, size)
}

/** How much two squares overlap: 0 apart, 1 the same. */
export function overlap(a: PhotoSpot, b: PhotoSpot): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  if (w <= 0 || h <= 0) return 0
  return (w * h) / (a.w * a.h + b.w * b.h - w * h)
}

/** Whether the centre of `a` is inside `b`: the same face, framed differently. */
export const centredIn = (a: PhotoSpot, b: PhotoSpot) => {
  const [cx, cy] = [a.x + a.w / 2, a.y + a.h / 2]
  return cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h
}

/** The usual size of the faces found, in pixels: a square drawn by hand starts like them. */
export function usualSide(found: PhotoSpot[], size: Size): number {
  if (!found.length) return Math.min(size.width, size.height) * NEW_SIDE
  const sides = found.map((spot) => sideOf(spot, size)).sort((a, b) => a - b)
  return sides[Math.floor(sides.length / 2)]
}
