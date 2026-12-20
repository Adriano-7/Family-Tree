/** A box on the photo as it is shown, in pixels from its top left corner. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** A name to place: the face it belongs to, and how big the name is. */
export interface Label {
  key: string
  face: Box
  width: number
  height: number
}

/** The space between a name and its face. */
const GAP = 7
/** The space kept between two names, and between a name and the edge of the photo. */
const CLEAR = 3
/** A name may hide this much of somebody else's face, at most; more than that, it waits to be pointed at. */
const MOST_COVERED = 0.3

const area = (b: Box) => b.w * b.h
function common(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}
const grown = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by })

/** The places a name can go, the likeliest first: under the face, over it, then the same pushed to one side. */
function placesFor({ face, width: w, height: h }: Label): Box[] {
  const below = face.y + face.h + GAP
  const above = face.y - GAP - h
  const centre = face.x + face.w / 2 - w / 2
  const start = face.x
  const end = face.x + face.w - w
  return [
    { x: centre, y: below, w, h },
    { x: centre, y: above, w, h },
    { x: start, y: below, w, h },
    { x: end, y: below, w, h },
    { x: start, y: above, w, h },
    { x: end, y: above, w, h },
  ]
}

/**
 * Where each name goes on a photo, so no two are on top of each other and none hides much of
 * somebody's face: the box of each name, or null when there is no room for it. The names given
 * first choose first. `faces` is every square in the photo, the ones without a name too.
 */
export function placeLabels(labels: Label[], faces: Box[], photo: { width: number; height: number }) {
  const placed = new Map<string, Box | null>()
  const taken: Box[] = []
  for (const label of labels) {
    const others = faces.filter((f) => common(f, label.face) < area(f) * 0.9)
    let best: Box | null = null
    let lowest = Infinity
    for (const [i, place] of placesFor(label).entries()) {
      // Kept inside the photo: slid back in from the sides, never past the top or the bottom.
      const x = Math.min(Math.max(place.x, CLEAR), photo.width - CLEAR - place.w)
      const box = { ...place, x }
      if (x < CLEAR || box.y < CLEAR || box.y + box.h > photo.height - CLEAR) continue
      if (taken.some((t) => common(grown(t, CLEAR), box) > 0)) continue
      const covered = others.map((f) => common(f, box) / area(f))
      if (covered.some((c) => c > MOST_COVERED)) continue
      // Hiding less of the faces around comes first; then the likelier place.
      const cost = covered.reduce((sum, c) => sum + c, 0) * 10 + i * 0.1
      if (cost < lowest) [best, lowest] = [box, cost]
    }
    placed.set(label.key, best)
    if (best) taken.push(best)
  }
  return placed
}
