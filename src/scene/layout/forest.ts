/** People grouped into households, and the households hung into trees. */
import type { Chart } from './model'

/**
 * Partners, and two people who had a child together, standing side by side in a row. Every household
 * hangs under the household of one member's parents, so together they make a forest of trees.
 * Fixed once built: each arrangement of the chart works on its own copy (see arrange.ts).
 */
export interface Household {
  /** In the order they stand unless something pulls one of them elsewhere. */
  members: string[]
  /** The row it stands in: the latest generation among its members. */
  generation: number
  /** The household it hangs under, through `via`. */
  parent: Household | null
  /** The member whose parents it hangs under. */
  via: string
  children: Household[]
  /** The tree it belongs to: an index into `Forest.roots`. */
  tree: number
}

export interface Forest {
  households: Household[]
  householdOf: Map<string, Household>
  /** The top household of each tree. */
  roots: Household[]
}

export function buildForest({ graph, ids, parentsOf }: Chart): Forest {
  // Partners stand together, and so do two people who had a child together.
  const mates = new Map<string, Set<string>>(ids.map((id) => [id, new Set(graph.spouses.get(id))]))
  for (const id of ids) {
    const [first, ...others] = parentsOf(id)
    for (const other of others) {
      mates.get(first)!.add(other)
      mates.get(other)!.add(first)
    }
  }

  const householdOf = new Map<string, Household>()
  const households: Household[] = []
  for (const id of ids) {
    if (householdOf.has(id)) continue
    const household: Household = { members: [], generation: 0, parent: null, via: '', children: [], tree: -1 }
    const queue = [id]
    for (let i = 0; i < queue.length; i++) {
      const member = queue[i]
      if (householdOf.has(member)) continue
      householdOf.set(member, household)
      household.members.push(member)
      queue.push(...[...mates.get(member)!].sort())
    }
    household.generation = Math.max(...household.members.map((m) => graph.generation.get(m)!))
    households.push(household)
  }

  const age = (id: string) => `${graph.byId.get(id)!.born ?? '9999'} ${id}`
  const byAge = (a: string, b: string) => age(a).localeCompare(age(b))
  /** `person` stands between their first and second partner, or first if they have one partner at most. */
  const seatAround = (household: Household, person: string) => {
    const partners = [...mates.get(person)!].filter((m) => household.members.includes(m)).sort(byAge)
    const rest = household.members.filter((m) => m !== person && !partners.includes(m))
    household.members =
      partners.length >= 2 ? [partners[0], person, ...partners.slice(1), ...rest] : [person, ...partners, ...rest]
  }

  // Each household hangs under the first household (depth first) holding the parents of one of its members.
  const hung = new Set<Household>()
  const hang = (household: Household, tree: number) => {
    hung.add(household)
    household.tree = tree
    for (const member of household.members) {
      for (const child of graph.children.get(member)!) {
        const below = householdOf.get(child)!
        if (hung.has(below)) continue
        below.parent = household
        below.via = child
        seatAround(below, child)
        household.children.push(below)
        hang(below, tree)
      }
    }
  }

  // Trees grow from the oldest generations down, the largest family first.
  const descendantCount = new Map(households.map((h) => [h, countDescendants(graph, h.members)]))
  const byRank = [...households].sort(
    (a, b) =>
      a.generation - b.generation ||
      descendantCount.get(b)! - descendantCount.get(a)! ||
      a.members[0].localeCompare(b.members[0]),
  )
  const roots: Household[] = []
  for (const household of byRank) {
    if (hung.has(household)) continue
    seatAround(household, [...household.members].sort(byAge)[0])
    hang(household, roots.length)
    roots.push(household)
  }
  return { households, householdOf, roots }
}

/** How many people descend from these. */
function countDescendants(graph: Chart['graph'], ids: string[]): number {
  const seen = new Set<string>()
  const walk = (id: string) => {
    for (const child of graph.children.get(id)!) {
      if (seen.has(child)) continue
      seen.add(child)
      walk(child)
    }
  }
  ids.forEach(walk)
  return seen.size
}
