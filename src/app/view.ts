/**
 * What part of the tree is on show, as pure functions of the graph and the visitor's choices:
 * a filter (sides, distance), or a closer look at one person or at two.
 */
import {
  buildGraph,
  connected,
  distancesFrom,
  familySides,
  type Filter,
  type Graph,
  household,
  intersect,
  lineage,
  NO_FILTER,
  type Relation,
  relation,
  visiblePeople,
} from '../data/graph'
import type { Person } from '../data/types'
import { type AddressView, sideSlug } from '../ui/address'

/** A closer look at one person: their direct line, or their whole family. */
type PersonFocus = { kind: 'line' | 'family'; id: string }

/** A closer look that replaces the filters: at one person, or at the way between two. */
export type Focus = PersonFocus | { kind: 'relation'; from: string; to: string }

export interface ViewState {
  filter: Filter
  focus: Focus | null
  /** The first of two people whose relationship is being asked for; the next person picked is the second. */
  relatingFrom: string | null
}

export const WHOLE_TREE: ViewState = { filter: NO_FILTER, focus: null, relatingFrom: null }

/** Where a visit starts: the people near the home person, or everybody when that person is not in the tree. */
export const homeView = (graph: Graph, homeId: string, steps: number): ViewState =>
  graph.byId.has(homeId) ? { ...WHOLE_TREE, filter: { ...NO_FILTER, within: { of: homeId, steps } } } : WHOLE_TREE

/** Everybody in one person's line or family. */
const peopleOfFocus = (graph: Graph, { kind, id }: PersonFocus) =>
  kind === 'line' ? lineage(graph, id).shown : connected(graph, id)

/** Who distances are counted from, and how many steps away the furthest person they can reach is. */
export interface Center {
  person: Person
  furthest: number
}

/** The one person the view is about, if any, and the people it can show (null for anybody): whoever's line or family, or the first of two being related. */
function subjectOf(graph: Graph, { focus, relatingFrom }: ViewState): { id: string; people: Set<string> | null } | null {
  if (relatingFrom && graph.byId.has(relatingFrom)) return { id: relatingFrom, people: null }
  if (!focus || focus.kind === 'relation' || !graph.byId.has(focus.id)) return null
  return { id: focus.id, people: peopleOfFocus(graph, focus) }
}

/**
 * Distances are counted from the person the view is about (whoever's line or family is on show, or
 * the first of two being related), and reach as far as it goes; otherwise from whoever the distance
 * on show is counted from (the visit may have been set to start at somebody else since), or else
 * from the home person. Null when none of them is in the tree.
 */
export function distanceCenter(graph: Graph, state: ViewState, homeId: string): Center | null {
  const subject = subjectOf(graph, state)
  const person = [subject?.id, state.filter.within?.of, homeId].flatMap((id) => (id && graph.byId.get(id)) || [])[0]
  if (!person) return null
  const distances = distancesFrom(graph, person.id)
  const reached = [...(subject?.people ?? distances.keys())]
  return { person, furthest: Math.max(0, ...reached.map((id) => distances.get(id)!)) }
}

/**
 * The view after choosing sides of the family: the tree, without a closer look or a distance, so
 * the whole of each side is seen. It can be narrowed down afterwards.
 */
export const withSides = (state: ViewState, sides: string[]): ViewState => ({
  ...state,
  filter: { sides, within: null },
  focus: null,
})

/** The view after choosing a distance, which narrows down whatever is on show; only the way between two people gives way to the tree. */
export const withDistance = (state: ViewState, within: Filter['within']): ViewState => ({
  ...state,
  filter: { ...state.filter, within },
  focus: state.focus?.kind === 'relation' ? null : state.focus,
})

/** Back to the tree from a closer look, or from choosing a second person. A distance was counted from that person: it goes too. */
export const withoutFocus = (state: ViewState): ViewState => ({
  filter: { ...state.filter, within: null },
  focus: null,
  relatingFrom: null,
})

export interface DerivedView {
  /** For a closer look at two people: the way between them, or null when there is none. */
  relation: Relation | null
  /** Who is on show; null for everybody. */
  visible: Set<string> | null
}

export function deriveView(graph: Graph, { filter, focus, relatingFrom }: ViewState): DerivedView {
  const filtered = () => visiblePeople(graph, filter)

  if (relatingFrom && graph.byId.has(relatingFrom)) {
    // Anybody can be the second person. The filters narrow down the choice; the first always stays in view.
    const allowed = filtered()
    return { relation: null, visible: allowed && new Set([relatingFrom, ...allowed]) }
  }

  if (focus?.kind === 'relation') {
    const found = relation(graph, focus.from, focus.to)
    return { relation: found, visible: found ? found.people : filtered() }
  }
  const allowed = filtered()
  const looked = focus && graph.byId.has(focus.id) ? peopleOfFocus(graph, focus) : null
  return { relation: null, visible: looked && allowed ? intersect(looked, allowed) : (looked ?? allowed) }
}

/** The part of the graph with only these people in it. */
export const subgraph = (graph: Graph, ids: Set<string>) => buildGraph(graph.people.filter((p) => ids.has(p.id)))

/**
 * Who the camera starts on: for somebody's line or family, that person and their nearest
 * (parents, siblings, partners, children), as for the first of two people being related until
 * the choice is narrowed down; for the whole tree, or the part of it
 * near the home person, the home household; for any other filtered tree, all of it (an empty list).
 */
export function startingIds(
  graph: Graph,
  { filter, focus, relatingFrom }: ViewState,
  visible: Set<string> | null,
  homeId: string,
): string[] {
  const onShow = (id: string) => visible?.has(id) ?? true
  const about = focus?.kind === 'line' || focus?.kind === 'family' ? focus.id : visible ? null : relatingFrom
  if (about) {
    const near = [...household(graph, about), ...(graph.spouses.get(about) ?? []), ...(graph.children.get(about) ?? [])]
    return [...new Set(near)].filter(onShow)
  }
  const nearHome = !focus && !filter.sides.length && filter.within?.of === homeId
  return visible && !nearHome ? [] : [...household(graph, homeId)].filter(onShow)
}

/** What a shared address opens on. Anything it names that is not in the tree is ignored. */
export function viewFromAddress(address: AddressView, graph: Graph): ViewState {
  const known = (id: string) => graph.byId.has(id)
  switch (address?.kind) {
    case 'sides': {
      const sides = familySides(graph)
        .filter((s) => address.slugs.includes(sideSlug(s.name)))
        .map((s) => s.name)
      return sides.length ? { ...WHOLE_TREE, filter: { ...NO_FILTER, sides } } : WHOLE_TREE
    }
    case 'line':
    case 'family':
      return known(address.id) ? { ...WHOLE_TREE, focus: { kind: address.kind, id: address.id } } : WHOLE_TREE
    case 'relation': {
      const { from, to } = address
      return from !== to && known(from) && known(to) ? { ...WHOLE_TREE, focus: { kind: 'relation', from, to } } : WHOLE_TREE
    }
    default:
      return WHOLE_TREE
  }
}

/** The address of a view: a closer look, otherwise the sides on show. Choosing a second person is not shared. */
export function addressOf({ filter, focus }: ViewState): AddressView {
  if (focus) return focus
  return filter.sides.length ? { kind: 'sides', slugs: filter.sides.map(sideSlug) } : null
}
