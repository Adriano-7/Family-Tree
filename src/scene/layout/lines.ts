/** The lines of the chart: from parents down to their children, and between partners. */
import { partnershipEnd } from '../../data/graph'
import type { Household } from './forest'
import { BUS_LIFT, type Chart, type Family, familyKey, FAR_STEP, LAYER_GAP, type Point, type Segment, toVec3 } from './model'

/** A line to a child in another branch costs this much, on top of its length: avoiding one beats any other gain. */
const FAR_LINE_COST = 1000

/**
 * One stem per family, from between the parents down to a row line over the children, and a
 * line between partners. Also what the lines cost the chart (see `Arrangement.cost`).
 *
 * @param busLift how much higher than usual the row line of a family runs, by `familyKey`
 */
export function drawLines(
  { graph, ids, families }: Chart,
  householdOf: Map<string, Household>,
  flat: Map<string, Point>,
  busLift: Map<string, number>,
): { segments: Segment[]; cost: number } {
  const segments: Segment[] = []
  let cost = 0
  const line = (from: Point, to: Point, info: Omit<Segment, 'a' | 'b'>) => {
    segments.push({ a: toVec3(from), b: toVec3(to), ...info })
  }
  const spot = (id: string) => flat.get(id)!

  /** Where a family's stem starts: midway between the parents, level with the lower of them. */
  const anchorOf = (parents: string[]): Point => {
    const spots = parents.map(spot)
    return [spots.reduce((sum, s) => sum + s[0], 0) / spots.length, Math.min(...spots.map((s) => s[1]))]
  }
  const stems = [...families.values()].map((family) => ({
    family,
    at: anchorOf(family.parents),
    down: Math.min(...family.children.map((c) => spot(c)[1])),
  }))

  /** A child who lives in the neighbouring tree joins the family's row line, unless somebody or another stem stands in between. */
  const canJoin = (family: Family, child: string, anchor: Point, local: string[]) => {
    const [u, y] = spot(child)
    const rowY = local.length ? Math.max(...local.map((c) => spot(c)[1])) : y
    const us = [anchor[0], ...local.map((c) => spot(c)[0])]
    const [from, to] = [Math.min(...us), Math.max(...us)]
    if (y !== rowY || y >= anchor[1] || (u >= from && u <= to)) return null
    const [gapFrom, gapTo] = u < from ? [u, from] : [to, u]
    const busY = rowY + LAYER_GAP / 2
    const blocked =
      ids.some((id) => {
        const [ou, oy] = spot(id)
        return oy === rowY && ou > gapFrom && ou < gapTo
      }) || stems.some((s) => s.family !== family && s.at[0] > gapFrom && s.at[0] < gapTo && s.at[1] > busY && s.down < busY)
    return blocked ? null : gapTo - gapFrom
  }

  const farLanes = new Map<number, number>() // row -> lines to far children running above it
  for (const family of families.values()) {
    const { parents, children } = family
    const anchor = anchorOf(parents)
    const home = householdOf.get(parents[0])!
    const hangsHere = (c: string) => householdOf.get(c)!.parent === home
    const local = children.filter(hangsHere)

    // Nearest first: each child who joins makes the row line longer for the next.
    const away = children
      .filter((c) => !hangsHere(c))
      .sort((a, b) => Math.abs(spot(a)[0] - anchor[0]) - Math.abs(spot(b)[0] - anchor[0]))
    for (const child of away) {
      const extra = canJoin(family, child, anchor, local)
      if (extra === null) continue
      local.push(child)
      cost += extra
    }
    local.sort((a, b) => spot(a)[0] - spot(b)[0])

    for (const child of children.filter((c) => !local.includes(c))) {
      const [u, y] = spot(child)
      const info = { kind: 'descent' as const, far: true, parents, children: [child] }
      // A shorter way across is better: it passes over fewer of the other branches.
      cost += FAR_LINE_COST + Math.abs(u - anchor[0])
      if (y >= anchor[1]) {
        line(anchor, [u, y], info)
        continue
      }
      // Down from the parents, along the child's row a little above the other row lines (each
      // such line at its own height, so two never run into one), then down to the child.
      const lanes = farLanes.get(y) ?? 0
      farLanes.set(y, lanes + 1)
      const laneY = Math.min(y + LAYER_GAP / 2 + BUS_LIFT + lanes * FAR_STEP, anchor[1])
      line(anchor, [anchor[0], laneY], info)
      line([anchor[0], laneY], [u, laneY], info)
      line([u, laneY], [u, y], info)
    }
    if (!local.length) continue

    // The stem, the row line in pieces (each knows which children it leads to), and a drop to each child.
    const busY = Math.max(...local.map((c) => spot(c)[1])) + LAYER_GAP / 2 + (busLift.get(familyKey(parents)) ?? 0)
    line(anchor, [anchor[0], busY], { kind: 'descent', parents, children: local })
    const stops = [...new Set([anchor[0], ...local.map((c) => spot(c)[0])])].sort((a, b) => a - b)
    for (let i = 0; i + 1 < stops.length; i++) {
      const leftOfStem = stops[i + 1] <= anchor[0]
      const served = local.filter((c) => (leftOfStem ? spot(c)[0] <= stops[i] : spot(c)[0] >= stops[i + 1]))
      line([stops[i], busY], [stops[i + 1], busY], { kind: 'descent', parents, children: served })
    }
    for (const child of local) line([spot(child)[0], busY], spot(child), { kind: 'descent', parents, children: [child] })
  }

  for (const id of ids) {
    for (const partner of graph.spouses.get(id)!) {
      if (id >= partner) continue // once per couple
      line(spot(id), spot(partner), {
        kind: 'partner',
        parents: [id, partner],
        // The couple's children: their line drops from the middle of this one.
        children: families.get(familyKey([id, partner]))?.children ?? [],
        ended: partnershipEnd(graph, id, partner) ?? undefined,
      })
    }
  }
  return { segments, cost }
}
