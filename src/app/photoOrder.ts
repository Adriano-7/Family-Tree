import { useEffect } from 'react'
import type { Graph } from '../data/graph'
import { prioritise } from '../lib/imageQueue'
import type { Vec3 } from '../scene/layout'
import { asset } from '../ui/format'

/**
 * The faces in the order the visitor will see them: those on show nearest first to the people in
 * `around` (everybody on show when none of them is), then those the filters hide, so they are
 * ready when the view changes.
 *
 * @param positions where everybody on show stands
 */
export function photoOrder(graph: Graph, positions: Map<string, Vec3>, around: string[]): string[] {
  const near = around.map((id) => positions.get(id)).filter((p) => p !== undefined)
  const spots = near.length ? near : [...positions.values()]
  const mean = (axis: 0 | 1) => spots.reduce((sum, p) => sum + p[axis], 0) / (spots.length || 1)
  const [x, y] = [mean(0), mean(1)]

  const shown: { thumb: string; distance: number }[] = []
  const hidden: string[] = []
  for (const p of graph.people) {
    if (!p.thumb) continue
    const at = positions.get(p.id)
    if (at) shown.push({ thumb: p.thumb, distance: Math.hypot(at[0] - x, at[1] - y) })
    else hidden.push(p.thumb)
  }
  shown.sort((a, b) => a.distance - b.distance)
  return [...new Set([...shown.map((s) => s.thumb), ...hidden].map(asset))]
}

/**
 * Asks for the faces, nearest first to where the camera goes: whoever is open, otherwise whoever
 * it starts on. Asked again whenever that changes.
 *
 * @param ready nothing is asked for until then
 */
export function usePhotoOrder(
  graph: Graph,
  positions: Map<string, Vec3>,
  startIds: string[],
  selectedId: string | null,
  ready: boolean,
) {
  useEffect(() => {
    if (ready) prioritise(photoOrder(graph, positions, selectedId ? [selectedId] : startIds))
  }, [graph, positions, startIds, selectedId, ready])
}
