/** One way of setting the trees side by side: who stands where, and the lines between them. */
import type { Forest, Household } from './forest'
import { drawLines } from './lines'
import {
  BUS_LIFT,
  type Chart,
  familyKey,
  GROUP_GAP,
  LAYER_GAP,
  type Point,
  type Segment,
  SLOT,
  TREE_GAP,
  UNIT_GAP,
} from './model'

/** A child whose parent belongs to another tree (they married into this one). */
export interface Crossing {
  child: string
  parentTree: number
}

export interface Arrangement {
  flat: Map<string, Point>
  segments: Segment[]
  width: number
  /** Lower is better: lines that cut across the chart count most, then long row lines, then width. */
  cost: number
}

/** A household as it stands in one arrangement. */
interface Unit {
  readonly generation: number
  readonly tree: number
  readonly via: string
  readonly parent: Unit | null
  members: string[]
  children: Unit[]
  /** Which side this branch should lean to, to be near another tree it is linked to. */
  lean: number
  /** Starts a new group of children (those of a different partner). */
  newGroup: boolean
  /** With children by several partners: [index of the shared parent, number of children in the first group]. */
  split: [hub: number, firstGroup: number] | null
  width: number
  /** Where along the row its middle stands. */
  u: number
}

/**
 * Lays the chart out with the trees in the order of `row`. A branch leans towards the tree that one
 * of its people comes from, except the people in `loose`, so it stands next to it.
 */
export function arrange(chart: Chart, forest: Forest, crossings: Crossing[], row: number[], loose: Set<string>): Arrangement {
  const { units, unitOf } = unitsOf(forest)
  leanTowardsOtherTrees(units, (id) => unitOf.get(forest.householdOf.get(id)!)!, crossings, row, loose)
  const busLift = groupByPartner(units, chart)
  const shift = pack(
    units,
    row.map((t) => unitOf.get(forest.roots[t])!),
    chart,
  )

  // u runs along the rows, centred; y is the generation, the oldest at the top.
  const { graph, ids } = chart
  const top = ((graph.generationCount - 1) * LAYER_GAP) / 2
  const raw = new Map<string, number>()
  for (const unit of units) for (const m of unit.members) raw.set(m, spot(unit, m) + shift.get(unit.tree)!)
  const [leftmost, rightmost] = [Math.min(...raw.values()) - SLOT / 2, Math.max(...raw.values()) + SLOT / 2]
  const width = ids.length ? rightmost - leftmost : 0
  const flat = new Map<string, Point>()
  for (const id of ids) flat.set(id, [raw.get(id)! - (leftmost + rightmost) / 2, top - graph.generation.get(id)! * LAYER_GAP])

  const lines = drawLines(chart, forest.householdOf, flat, busLift)
  return { flat, segments: lines.segments, width, cost: width * 0.01 + lines.cost }
}

/** A fresh copy of every household, to be arranged. */
function unitsOf(forest: Forest) {
  const unitOf = new Map<Household, Unit>()
  const copy = (household: Household, parent: Unit | null): Unit => {
    const unit: Unit = {
      generation: household.generation,
      tree: household.tree,
      via: household.via,
      parent,
      members: [...household.members],
      children: [],
      lean: 0,
      newGroup: false,
      split: null,
      width: 0,
      u: 0,
    }
    unitOf.set(household, unit)
    unit.children = household.children.map((child) => copy(child, unit))
    return unit
  }
  forest.roots.forEach((root) => copy(root, null))
  return { units: forest.households.map((h) => unitOf.get(h)!), unitOf }
}

/**
 * Someone who married into another tree pulls their branch, all the way up, towards the tree they
 * come from, and stands on that side of their partner. Within each household, the children whose
 * branches lean left go first and those leaning right last.
 */
function leanTowardsOtherTrees(
  units: Unit[],
  unitOf: (id: string) => Unit,
  crossings: Crossing[],
  row: number[],
  loose: Set<string>,
) {
  const rank = new Map(row.map((t, i) => [t, i]))
  for (const { child, parentTree } of crossings) {
    if (loose.has(child)) continue
    const unit = unitOf(child)
    const side = Math.sign(rank.get(parentTree)! - rank.get(unit.tree)!)
    for (let u: Unit | null = unit; u; u = u.parent) u.lean += side
    unit.members = unit.members.filter((m) => m !== child)
    if (side > 0) unit.members.push(child)
    else unit.members.unshift(child)
  }
  for (const unit of units) {
    const before = new Map(unit.children.map((c, i) => [c, i]))
    unit.children.sort((a, b) => Math.sign(a.lean) - Math.sign(b.lean) || before.get(a)! - before.get(b)!)
  }
}

/**
 * Somebody with children by several partners: each partner's children stay together, the shared
 * parent stands between the first partner and the others, and right above the gap between the groups.
 * Returns how much higher than usual the row line of each family runs, by `familyKey`.
 */
function groupByPartner(units: Unit[], { parentsOf }: Chart): Map<string, number> {
  const busLift = new Map<string, number>()
  for (const unit of units) {
    const keyOf = (c: Unit) => familyKey(parentsOf(c.via))
    const keys = [...new Set(unit.children.map(keyOf))]
    if (keys.length < 2) continue
    const groups = keys.map((key) => ({
      key,
      parents: key.split('+'),
      children: unit.children.filter((c) => keyOf(c) === key),
    }))
    type Group = (typeof groups)[number]
    const hub = unit.members.find((m) => groups.every((g) => g.parents.includes(m)))
    const seat = (g: Group) =>
      Math.min(...g.parents.filter((p) => p !== hub).map((p) => unit.members.indexOf(p)), unit.members.length)
    const lean = (g: Group) => Math.sign(g.children.reduce((n, c) => n + Math.sign(c.lean), 0))
    groups.sort((a, b) => lean(a) - lean(b) || seat(a) - seat(b))
    if (hub) {
      const partnerOf = (g: Group) => g.parents.filter((p) => p !== hub && unit.members.includes(p))
      const left = partnerOf(groups[0])
      const right = groups.slice(1).flatMap(partnerOf)
      const rest = unit.members.filter((m) => m !== hub && !left.includes(m) && !right.includes(m))
      unit.members = [...left, hub, ...right, ...rest]
      unit.split = [left.length, groups[0].children.length]
    }
    unit.children = groups.flatMap((g) => g.children)
    groups.forEach((g, i) => {
      if (i > 0) g.children[0].newGroup = true
      if (i > 1) busLift.set(g.key, (i - 1) * BUS_LIFT)
    })
  }
  return busLift
}

// ---- measuring and placing a tree ----------------------------------------------------

const gapBefore = (child: Unit, i: number) => (i === 0 ? 0 : child.newGroup ? GROUP_GAP : UNIT_GAP)
const childrenWidth = (unit: Unit) => unit.children.reduce((w, c, i) => w + c.width + gapBefore(c, i), 0)

/** Every branch gets the room its people or its children need, whichever is more. */
function measure(unit: Unit): number {
  unit.children.forEach(measure)
  return (unit.width = Math.max(unit.members.length * SLOT, childrenWidth(unit)))
}

/** Where a member of the household stands along the row. */
const spot = (unit: Unit, member: string) => unit.u + (unit.members.indexOf(member) - (unit.members.length - 1) / 2) * SLOT

/** Places a branch with its left edge at `left`: the children side by side, the parents above them. */
function place(unit: Unit, left: number) {
  unit.u = left + unit.width / 2
  const own = unit.members.length * SLOT
  const within = (u: number) => Math.min(Math.max(u, left + own / 2), left + unit.width - own / 2)
  let x = left + (unit.width - childrenWidth(unit)) / 2
  let hubAt: number | null = null
  unit.children.forEach((child, i) => {
    x += gapBefore(child, i)
    // The shared parent stands exactly above the gap between the two groups of children.
    if (unit.split && i === unit.split[1]) hubAt = x - GROUP_GAP / 2 - (unit.split[0] - (unit.members.length - 1) / 2) * SLOT
    place(child, x)
    x += child.width
  })
  if (hubAt !== null) unit.u = within(hubAt)
  // Otherwise the parents stand above the middle of their children, wherever those stand in their own households.
  else if (unit.children.length) {
    const [first, last] = [unit.children[0], unit.children[unit.children.length - 1]]
    unit.u = within((spot(first, first.via) + spot(last, last.via)) / 2)
  }
}

/**
 * Each tree is laid out on its own, then pushed against the ones before it row by row: a small tree
 * (somebody's parents and their brothers and sisters) fits above a neighbour's descendants.
 * Returns how far along the row each tree is moved.
 */
function pack(units: Unit[], roots: Unit[], { graph }: Chart): Map<number, number> {
  const generationOf = (id: string) => graph.generation.get(id)!
  const shift = new Map<number, number>()
  const edge = new Map<number, number>() // generation -> how far right the trees so far reach
  for (const root of roots) {
    measure(root)
    place(root, 0)
    const reach = new Map<number, [from: number, to: number]>()
    const cover = (generation: number, from: number, to: number) => {
      const r = reach.get(generation)
      reach.set(generation, r ? [Math.min(r[0], from), Math.max(r[1], to)] : [from, to])
    }
    for (const unit of units) {
      if (unit.tree !== root.tree) continue
      for (const m of unit.members) cover(generationOf(m), spot(unit, m) - SLOT / 2, spot(unit, m) + SLOT / 2)
      // The lines down to the children need their stretch of every row they pass.
      for (const child of unit.children) {
        const [a, b] = [unit.u, spot(child, child.via)]
        for (let g = unit.generation + 1; g <= generationOf(child.via); g++) cover(g, Math.min(a, b), Math.max(a, b))
      }
    }
    let by = -Infinity
    for (const [g, [from]] of reach) if (edge.has(g)) by = Math.max(by, edge.get(g)! + TREE_GAP - from)
    // Nothing shares a row with the trees before: it simply goes after them.
    if (by === -Infinity)
      by = edge.size ? Math.max(...edge.values()) + TREE_GAP - Math.min(...[...reach.values()].map((r) => r[0])) : 0
    shift.set(root.tree, by)
    for (const [g, [, to]] of reach) edge.set(g, Math.max(edge.get(g) ?? -Infinity, to + by))
  }
  return shift
}
