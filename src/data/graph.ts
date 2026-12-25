import type { Person } from './types'

/** What the graph needs of a person: full records, or the bare links the tests build. */
export type PersonLinks = Pick<Person, 'id' | 'name' | 'born' | 'parents' | 'spouses'> &
  Partial<Pick<Person, 'died' | 'families' | 'separated' | 'godparents'>>

/** The same key for A+B and B+A. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}+${b}` : `${b}+${a}`)

export interface Graph<T extends PersonLinks = Person> {
  people: T[]
  byId: Map<string, T>
  /** Oldest first. */
  children: Map<string, string[]>
  /** Symmetric: if A lists B as a partner, B also has A. Includes former partners. */
  spouses: Map<string, string[]>
  /** Couples who separated or divorced, by `pairKey`. */
  separated: Set<string>
  /** The reverse of `godparents`: whose godparent each person is. */
  godchildren: Map<string, string[]>
  /** The row each person is drawn in; 0 is the oldest generation. */
  generation: Map<string, number>
  generationCount: number
}

/** Derives everything the tree needs from the records. Throws when somebody is their own ancestor. */
export function buildGraph<T extends PersonLinks>(people: T[]): Graph<T> {
  const looped = findAncestorLoop(people)
  if (looped) throw new Error(`${looped} is their own ancestor`)

  const byId = new Map(people.map((p) => [p.id, p]))
  const children = new Map<string, string[]>(people.map((p) => [p.id, []]))
  const godchildren = new Map<string, string[]>(people.map((p) => [p.id, []]))
  const partners = new Map<string, Set<string>>(people.map((p) => [p.id, new Set()]))
  const separated = new Set<string>()

  for (const p of people) {
    for (const parent of p.parents) children.get(parent)?.push(p.id)
    for (const godparent of p.godparents ?? []) if (godparent !== p.id) godchildren.get(godparent)?.push(p.id)
    // Somebody listed only as separated from is still a (former) partner.
    for (const partner of [...p.spouses, ...(p.separated ?? [])]) {
      if (!byId.has(partner) || partner === p.id) continue
      partners.get(p.id)!.add(partner)
      partners.get(partner)!.add(p.id)
    }
    for (const partner of p.separated ?? []) if (byId.has(partner) && partner !== p.id) separated.add(pairKey(p.id, partner))
  }

  const byAge = (a: string, b: string) => {
    const [pa, pb] = [byId.get(a)!, byId.get(b)!]
    return (pa.born ?? '9999').localeCompare(pb.born ?? '9999') || pa.name.localeCompare(pb.name)
  }
  for (const list of children.values()) list.sort(byAge)
  for (const list of godchildren.values()) list.sort(byAge)
  const spouses = new Map([...partners].map(([id, set]) => [id, [...set].sort(byAge)]))

  const generation = assignGenerations(people, byId, children, spouses)
  const generationCount = people.length ? Math.max(...generation.values()) + 1 : 0
  return { people, byId, children, spouses, separated, godchildren, generation, generationCount }
}

/**
 * The row of each person: a child sits below their parents and partners share a row. Siblings
 * share a row too: when one of them sits lower (their partner's line has more generations above
 * it), the parents move down to stand right above that child, and the rest of their branch
 * follows. That is skipped where it cannot work out (say, an uncle married to his niece's
 * sister-in-law).
 */
function assignGenerations(
  people: PersonLinks[],
  byId: Map<string, PersonLinks>,
  children: Map<string, string[]>,
  spouses: Map<string, string[]>,
): Map<string, number> {
  let generation = new Map<string, number>(people.map((p) => [p.id, 0]))

  // Pushes people down until every child is below their parents and every couple shares a row.
  const settle = () => {
    for (let pass = 0, changed = true; changed && pass <= people.length + 1; pass++) {
      changed = false
      for (const p of people) {
        let row = generation.get(p.id)!
        for (const parent of p.parents) if (byId.has(parent)) row = Math.max(row, generation.get(parent)! + 1)
        for (const partner of spouses.get(p.id)!) row = Math.max(row, generation.get(partner)!)
        if (row > generation.get(p.id)!) {
          generation.set(p.id, row)
          changed = true
        }
      }
    }
  }

  settle()
  for (let round = 0, moved = true; moved && round <= people.length; round++) {
    moved = false
    for (const p of people) {
      const kids = children.get(p.id)!
      if (!kids.length) continue
      const target = Math.max(...kids.map((c) => generation.get(c)!)) - 1
      if (target <= generation.get(p.id)!) continue
      const before = new Map(generation)
      generation.set(p.id, target)
      settle()
      if (kids.every((c) => generation.get(c) === target + 1)) moved = true
      else generation = before
    }
  }
  return generation
}

/** Somebody who is their own ancestor, when the parent links go round in a circle; otherwise null. */
export function findAncestorLoop(people: readonly PersonLinks[]): string | null {
  const byId = new Map(people.map((p) => [p.id, p]))
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (id: string): string | null => {
    if (state.get(id) === 'done') return null
    if (state.get(id) === 'visiting') return id
    state.set(id, 'visiting')
    for (const parent of byId.get(id)!.parents) {
      const looped = byId.has(parent) ? visit(parent) : null
      if (looped) return looped
    }
    state.set(id, 'done')
    return null
  }
  for (const p of people) {
    const looped = visit(p.id)
    if (looped) return looped
  }
  return null
}

// ---- who is who ------------------------------------------------------------------

/** A person's parents who are in the tree (a record may still name somebody who was deleted). */
export function parentsOf(graph: Graph<PersonLinks>, id: string): string[] {
  return graph.byId.get(id)?.parents.filter((p) => graph.byId.has(p)) ?? []
}

/** Adds to `found` everybody reached from `from` by following `next` again and again. */
function walk(from: string, next: (id: string) => readonly string[], found: Set<string>): Set<string> {
  for (const other of next(from)) {
    if (found.has(other)) continue
    found.add(other)
    walk(other, next, found)
  }
  return found
}

/** The people in `ids` and their partners. */
function withPartners(graph: Graph<PersonLinks>, ids: Set<string>): Set<string> {
  const out = new Set(ids)
  for (const id of ids) for (const partner of graph.spouses.get(id) ?? []) out.add(partner)
  return out
}

const up = (graph: Graph<PersonLinks>) => (id: string) => parentsOf(graph, id)
const down = (graph: Graph<PersonLinks>) => (id: string) => graph.children.get(id) ?? []

/** The person plus their parents, partners and children. */
export function closeFamily(graph: Graph<PersonLinks>, id: string): Set<string> {
  if (!graph.byId.has(id)) return new Set()
  return new Set([id, ...parentsOf(graph, id), ...(graph.spouses.get(id) ?? []), ...(graph.children.get(id) ?? [])])
}

/** Siblings, full or half: everybody who shares a parent with the person. */
export function siblings(graph: Graph<PersonLinks>, id: string): string[] {
  const out = new Set<string>()
  for (const parent of graph.byId.get(id)?.parents ?? []) for (const child of graph.children.get(parent) ?? []) out.add(child)
  out.delete(id)
  return [...out]
}

/** The person with their parents and siblings. */
export function household(graph: Graph<PersonLinks>, id: string): Set<string> {
  if (!graph.byId.has(id)) return new Set()
  return new Set([id, ...parentsOf(graph, id), ...siblings(graph, id)])
}

/**
 * A person's direct line: `line` is their ancestors, themselves and their descendants; `shown`
 * adds the partners of the person and of their descendants. An ancestor's other partner is not
 * part of the line, so ancestors' partners are only shown when they are ancestors too.
 */
export function lineage(graph: Graph<PersonLinks>, id: string): { line: Set<string>; shown: Set<string> } {
  if (!graph.byId.has(id)) return { line: new Set(), shown: new Set() }
  const descent = walk(id, down(graph), new Set([id]))
  const ancestors = walk(id, up(graph), new Set())
  return {
    line: new Set([...descent, ...ancestors]),
    shown: new Set([...withPartners(graph, descent), ...ancestors]),
  }
}

/**
 * Who counts as related to this person: blood relatives (anybody who shares an ancestor with
 * them) and their partners; not their partners' own families. Not including the person.
 */
export function relatives(graph: Graph<PersonLinks>, id: string): Set<string> {
  if (!graph.byId.has(id)) return new Set()
  const ancestors = walk(id, up(graph), new Set([id]))
  const out = new Set<string>()
  for (const ancestor of ancestors) {
    out.add(ancestor)
    walk(ancestor, down(graph), out)
  }
  for (const partner of graph.spouses.get(id) ?? []) out.add(partner)
  out.delete(id)
  return out
}

/**
 * Everybody connected to this person, to show them their family: the person, their blood
 * relatives and the partners of all of those. Partners' own families are left out, as with a
 * side of the family.
 */
export function connected(graph: Graph<PersonLinks>, id: string): Set<string> {
  if (!graph.byId.has(id)) return new Set()
  const blood = relatives(graph, id)
  for (const partner of graph.spouses.get(id) ?? []) blood.delete(partner)
  blood.add(id)
  return withPartners(graph, blood)
}

/**
 * How a couple's partnership ended, if it did: they separated or divorced, or one of them has
 * died and the other lives on. When both have died the couple is simply shown together.
 */
export function partnershipEnd(graph: Graph<PersonLinks>, a: string, b: string): 'separated' | 'widowed' | null {
  if (graph.separated.has(pairKey(a, b))) return 'separated'
  if (!graph.byId.get(a)?.died !== !graph.byId.get(b)?.died) return 'widowed'
  return null
}

// ---- sides of the family and filters ---------------------------------------------

export interface FamilySide {
  name: string
  /** The people the side starts with, and all their descendants. */
  line: Set<string>
  /** `line` plus the partners of those people. */
  shown: Set<string>
}

/** The named sides of the family, in alphabetical order. A person can belong to several. */
export function familySides(graph: Graph<PersonLinks>): FamilySide[] {
  // "machado" and "Machado" are one side; the first spelling met is the one shown.
  const found = new Map<string, { name: string; line: Set<string> }>()
  for (const p of graph.people) {
    for (const raw of p.families ?? []) {
      const name = raw.trim()
      const key = name.toLocaleLowerCase('pt')
      if (!key) continue
      if (!found.has(key)) found.set(key, { name, line: new Set() })
      const { line } = found.get(key)!
      if (line.has(p.id)) continue
      line.add(p.id)
      walk(p.id, down(graph), line)
    }
  }
  return [...found.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'))
    .map(({ name, line }) => ({ name, line, shown: withPartners(graph, line) }))
}

/** How much further than their steps somebody is who is neither this person's family nor their partner's. */
const NOT_FAMILY = 2

/**
 * How many steps away from this person everybody connected to them is (they are at 0). A step is
 * one line of the tree: to a parent, a child or a partner. So a brother is at 2 and a first cousin at 4.
 * Their own family and their partner's come first: the family of anybody else who married in, like
 * the parents of a brother's wife, counts as further away.
 */
export function distancesFrom(graph: Graph<PersonLinks>, id: string): Map<string, number> {
  const distances = new Map<string, number>()
  let reached = graph.byId.has(id) ? [id] : []
  for (let steps = 0; reached.length; steps++) {
    for (const at of reached) distances.set(at, steps)
    const next = reached.flatMap((at) => [...closeFamily(graph, at)])
    reached = [...new Set(next)].filter((other) => !distances.has(other))
  }
  const family = new Set([id, ...(graph.spouses.get(id) ?? [])].flatMap((one) => [...connected(graph, one)]))
  for (const [other, steps] of distances) if (!family.has(other)) distances.set(other, steps + NOT_FAMILY)
  return distances
}

export interface Filter {
  /** Names of the family sides to show; empty shows every side. */
  sides: string[]
  /**
   * Only the people at most this many steps from somebody (see `distancesFrom`); null for any
   * distance. Steps that reach everybody connected to them hide nobody, not even the unconnected.
   */
  within: { of: string; steps: number } | null
}

export const NO_FILTER: Filter = { sides: [], within: null }

/** The people in both sets, in the order of the first. */
export const intersect = (a: Set<string>, b: Set<string>) => new Set([...a].filter((id) => b.has(id)))

/** The people a filter leaves on show, or null when it hides nobody. */
export function visiblePeople(graph: Graph<PersonLinks>, filter: Filter): Set<string> | null {
  let visible: Set<string> | null = null
  if (filter.sides.length) {
    visible = new Set()
    for (const side of familySides(graph)) if (filter.sides.includes(side.name)) for (const id of side.shown) visible.add(id)
  }
  if (filter.within) {
    const { of, steps } = filter.within
    const distances = distancesFrom(graph, of)
    const near = new Set([...distances.keys()].filter((id) => distances.get(id)! <= steps))
    if (near.size < distances.size) visible = visible ? intersect(visible, near) : near
  }
  return visible && visible.size < graph.people.length ? visible : null
}

// ---- how two people are related --------------------------------------------------

/** A step from one person to the next: up to a parent, down to a child, or across to a partner. */
export type Move = 'up' | 'down' | 'partner'

export interface Relation {
  /** Everybody to show for the way from one person to the other: those on it, and both parents of brothers and sisters. */
  people: Set<string>
  /** The people on the way, in order, from the first to the second. */
  path: string[]
  /** The step from each person on the way to the next. */
  moves: Move[]
  /** The parents on the way whose two children there are only half siblings. */
  halves: Set<string>
}

/** The shortest way from one person to another through parents, children and partners; null if there is none. */
export function relation(graph: Graph<PersonLinks>, from: string, to: string): Relation | null {
  if (!graph.byId.has(from) || !graph.byId.has(to) || from === to) return null

  // Breadth first. Blood before marriage: among equally short ways, the one through parents and children wins.
  const next = (id: string): [string, Move][] => [
    ...parentsOf(graph, id).map((p): [string, Move] => [p, 'up']),
    ...(graph.children.get(id) ?? []).map((c): [string, Move] => [c, 'down']),
    ...(graph.spouses.get(id) ?? []).map((s): [string, Move] => [s, 'partner']),
  ]
  const cameFrom = new Map<string, [previous: string, move: Move] | null>([[from, null]])
  const queue = [from]
  while (queue.length && !cameFrom.has(to)) {
    const id = queue.shift()!
    for (const [other, move] of next(id)) {
      if (cameFrom.has(other)) continue
      cameFrom.set(other, [id, move])
      queue.push(other)
    }
  }
  if (!cameFrom.has(to)) return null

  const path = [to]
  const moves: Move[] = []
  for (let at = cameFrom.get(to); at; at = cameFrom.get(at[0])) {
    path.unshift(at[0])
    moves.unshift(at[1])
  }

  // Where the way turns from going up to going down, both parents of the two children belong to
  // it. When the two children have only one parent in common, they are half siblings.
  const people = new Set(path)
  const halves = new Set<string>()
  for (let i = 1; i + 1 < path.length; i++) {
    if (moves[i - 1] !== 'up' || moves[i] !== 'down') continue
    const [a, b] = [parentsOf(graph, path[i - 1]), parentsOf(graph, path[i + 1])]
    const shared = a.filter((p) => b.includes(p))
    for (const p of shared) people.add(p)
    if (shared.length < Math.max(a.length, b.length)) halves.add(path[i])
  }

  return { people, path, moves, halves }
}
