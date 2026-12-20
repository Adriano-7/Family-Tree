/** The arithmetic of finding faces: which pieces of a photo to look at, and how to put the answers together. */

/** A rectangle in pixels. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** A face found in a piece of the photo, placed back on the whole photo. */
export interface Found extends Rect {
  score: number
}

/**
 * The pieces of a photo to look for faces in. The detector sees a small picture (128 pixels a
 * side) and misses small faces, so besides the whole photo it looks at squares a half, a third and
 * a quarter of its shorter side, overlapping by a third, so every face is whole in one of them.
 */
export function tilesFor(width: number, height: number): Rect[] {
  const tiles: Rect[] = [{ x: 0, y: 0, w: width, h: height }]
  const short = Math.min(width, height)
  for (const share of [0.6, 0.4, 0.27]) {
    const side = Math.round(short * share)
    // Too small a piece only shows the detector blurred pixels.
    if (side < 128) break
    const along = (length: number) => {
      const count = Math.ceil((length - side) / (side * (2 / 3))) + 1
      return Array.from({ length: count }, (_, i) => (count === 1 ? (length - side) / 2 : ((length - side) * i) / (count - 1)))
    }
    for (const y of along(height))
      for (const x of along(width)) tiles.push({ x: Math.round(x), y: Math.round(y), w: side, h: side })
  }
  return tiles
}

const area = (r: Rect) => r.w * r.h

function intersection(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** How much two rectangles overlap: 0 apart, 1 the same. */
export function overlap(a: Rect, b: Rect): number {
  const shared = intersection(a, b)
  return shared ? shared / (area(a) + area(b) - shared) : 0
}

/**
 * One box a face: of boxes that overlap, or that lie mostly inside another (half a face, found at
 * the edge of a piece), the most certain one stays.
 */
export function mergeBoxes(found: Found[]): Found[] {
  const kept: Found[] = []
  for (const box of [...found].sort((a, b) => b.score - a.score)) {
    const same = kept.some((k) => overlap(k, box) > 0.3 || intersection(k, box) / Math.min(area(k), area(box)) > 0.6)
    if (!same) kept.push(box)
  }
  return kept
}

/** Whether a face found in a piece is cut off by one of its edges (and not by the photo's own). */
export function cutOff(box: Rect, tile: Rect, width: number, height: number): boolean {
  const margin = tile.w * 0.02
  return (
    (tile.x > 0 && box.x < tile.x + margin) ||
    (tile.y > 0 && box.y < tile.y + margin) ||
    (tile.x + tile.w < width && box.x + box.w > tile.x + tile.w - margin) ||
    (tile.y + tile.h < height && box.y + box.h > tile.y + tile.h - margin)
  )
}

/**
 * The detector frames the face tightly, from brows to chin: a square around it, a little bigger
 * and a little higher (hair and forehead count), inside the photo.
 */
export function squareAround(face: Rect, width: number, height: number): Rect {
  const side = Math.min(Math.max(face.w, face.h) * 1.4, width, height)
  const cx = face.x + face.w / 2
  const cy = face.y + face.h / 2 - face.h * 0.08
  const x = Math.min(Math.max(cx - side / 2, 0), width - side)
  const y = Math.min(Math.max(cy - side / 2, 0), height - side)
  return { x, y, w: side, h: side }
}
