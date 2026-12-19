/** Which tree stands where in the row: chosen by trying the orders out. */
import { arrange, type Arrangement, type Crossing } from './arrange'
import type { Forest } from './forest'
import type { Chart } from './model'

/** Rounds of trying to move each tree elsewhere in the row. */
const MAX_PASSES = 4
/** Costs closer than this are the same. */
const EPSILON = 1e-6

/**
 * Which tree stands where decides who can stand next to their own parents. Starting from the trees
 * most linked by marriage side by side, a tree moves wherever the lines come out cleaner.
 */
export function bestArrangement(chart: Chart, forest: Forest): Arrangement {
  const { crossings, firstRow } = linkTrees(chart, forest)
  const arrangeRow = (row: number[]) => arrangeLeaning(chart, forest, crossings, row)

  let best = arrangeRow(firstRow)
  let bestRow = firstRow
  for (let improved = forest.roots.length > 1, pass = 0; improved && pass < MAX_PASSES; pass++) {
    improved = false
    for (const t of bestRow) {
      const rest = bestRow.filter((r) => r !== t)
      for (let i = 0; i <= rest.length; i++) {
        const row = [...rest.slice(0, i), t, ...rest.slice(i)]
        if (row.every((r, j) => r === bestRow[j])) continue
        const tried = arrangeRow(row)
        if (tried.cost < best.cost - EPSILON) [best, bestRow, improved] = [tried, row, true]
      }
    }
  }
  return best
}

/**
 * The children who married into another tree, and a first order for the trees: the one most linked
 * to those already placed goes next, on alternate sides, so linked trees end up side by side.
 */
function linkTrees({ ids, parentsOf }: Chart, { householdOf, roots, households }: Forest) {
  const links = roots.map(() => roots.map(() => 0))
  const crossings: Crossing[] = []
  for (const id of ids) {
    const tree = householdOf.get(id)!.tree
    for (const parent of parentsOf(id)) {
      const parentTree = householdOf.get(parent)!.tree
      if (parentTree === tree) continue
      links[tree][parentTree]++
      links[parentTree][tree]++
      crossings.push({ child: id, parentTree })
    }
  }

  const treeSize = roots.map((_, t) => households.filter((h) => h.tree === t).reduce((n, h) => n + h.members.length, 0))
  const firstRow: number[] = []
  const waiting = new Set(roots.map((_, t) => t))
  while (waiting.size) {
    const score = (t: number) => firstRow.reduce((n, r) => n + links[t][r], 0)
    const next = [...waiting].sort((a, b) => score(b) - score(a) || treeSize[b] - treeSize[a] || a - b)[0]
    waiting.delete(next)
    if (firstRow.length % 2) firstRow.push(next)
    else firstRow.unshift(next)
  }
  return { crossings, firstRow }
}

/**
 * A branch leans towards the tree one of its people comes from, to stand next to it. When that
 * person ends up with a long line across the chart anyway, the leaning only got in the way of the
 * others in the branch: tries again without it, for each such person and for all of them.
 */
function arrangeLeaning(chart: Chart, forest: Forest, crossings: Crossing[], row: number[]): Arrangement {
  let best = arrange(chart, forest, crossings, row, new Set())
  const far = [...new Set(best.segments.filter((s) => s.far).flatMap((s) => s.children))]
  const tries = far.length > 1 ? [far, ...far.map((id) => [id])] : far.length ? [far] : []
  for (const loose of tries) {
    const tried = arrange(chart, forest, crossings, row, new Set(loose))
    if (tried.cost < best.cost - EPSILON) best = tried
  }
  return best
}
