/**
 * A tidy tree: partners sit side by side, their children fan out below them and every branch keeps
 * its own stretch of the row. Built in steps:
 *
 * 1. forest.ts   people grouped into households, hung under their parents' households into trees;
 * 2. rowOrder.ts the trees set side by side, in the order that reads best;
 * 3. arrange.ts  for one order: each tree measured, placed and packed against the others;
 * 4. lines.ts    the lines from parents to children and between partners, and what they cost.
 */
import type { Graph, PersonLinks } from '../../data/graph'
import { buildForest } from './forest'
import { type Chart, type Family, familyKey, LAYER_GAP, type Layout, toVec3 } from './model'
import { bestArrangement } from './rowOrder'

export { cropLayout } from './crop'
export { LAYER_GAP, type Layout, type Segment, type Vec3 } from './model'

export function computeLayout(graph: Graph<PersonLinks>): Layout {
  const chart = chartOf(graph)
  const best = bestArrangement(chart, buildForest(chart))
  return {
    positions: new Map(chart.ids.map((id) => [id, toVec3(best.flat.get(id)!)])),
    segments: best.segments,
    width: best.width,
    height: (graph.generationCount - 1) * LAYER_GAP,
  }
}

function chartOf(graph: Graph<PersonLinks>): Chart {
  const ids = graph.people.map((p) => p.id).sort()
  const parentsOf = (id: string) => graph.byId.get(id)!.parents.filter((p) => graph.byId.has(p))
  const families = new Map<string, Family>()
  for (const id of ids) {
    const parents = parentsOf(id).sort()
    if (!parents.length) continue
    const key = familyKey(parents)
    if (!families.has(key)) families.set(key, { parents, children: [] })
    families.get(key)!.children.push(id)
  }
  return { graph, ids, parentsOf, families }
}
