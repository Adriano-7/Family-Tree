import { type Layout, SLOT, type Vec3 } from './model'

/** A margin for comparing positions, which went through arithmetic. */
const SLACK = 0.01

/**
 * The same chart with only some of its people: everybody stays where they stood, so brothers and
 * sisters whose parents are hidden keep their place in the row, and the line that joins them.
 */
export function cropLayout(layout: Layout, keep: Set<string>): Layout {
  const kept = [...layout.positions].filter(([id]) => keep.has(id))
  if (!kept.length) return { positions: new Map(), segments: [], width: 0, height: 0 }
  const xs = kept.map(([, p]) => p[0])
  const ys = kept.map(([, p]) => p[1])
  const [dx, dy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  const move = ([x, y, z]: Vec3): Vec3 => [x - dx, y - dy, z]

  // Brothers and sisters whose parents are hidden: the stretch of the row they still share.
  const shared = new Map<string, [from: number, to: number]>()
  for (const s of layout.segments) {
    if (s.kind !== 'descent') continue
    const key = s.parents.join('+')
    for (const child of s.children) {
      if (!keep.has(child)) continue
      const x = layout.positions.get(child)![0]
      const span = shared.get(key)
      shared.set(key, span ? [Math.min(span[0], x), Math.max(span[1], x)] : [x, x])
    }
  }

  const segments = layout.segments
    .filter((s) => {
      const parentsKept = s.parents.every((p) => keep.has(p))
      if (s.kind === 'partner') return parentsKept
      if (parentsKept) return s.children.some((c) => keep.has(c))
      // Without the parents, only the line that joins the children is left: nothing up to the
      // parents' row, nothing running on to where they stood, and nothing over an only child.
      const [from, to] = shared.get(s.parents.join('+')) ?? [0, 0]
      const parentRow = Math.min(...s.parents.map((p) => layout.positions.get(p)![1]))
      return (
        to > from &&
        s.children.some((c) => keep.has(c)) &&
        Math.max(s.a[1], s.b[1]) < parentRow - SLACK &&
        Math.min(s.a[0], s.b[0]) > from - SLACK &&
        Math.max(s.a[0], s.b[0]) < to + SLACK
      )
    })
    .map((s) => ({ ...s, a: move(s.a), b: move(s.b) }))

  return {
    positions: new Map(kept.map(([id, p]) => [id, move(p)])),
    segments,
    width: Math.max(...xs) - Math.min(...xs) + SLOT,
    height: Math.max(...ys) - Math.min(...ys),
  }
}
