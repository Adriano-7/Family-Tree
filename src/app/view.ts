/**
 * What part of the tree is on show, as pure functions of the graph and the visitor's choices:
 * a filter (sides, generations), or a closer look at one person or at two.
 */
import {
  buildGraph,
  connected,
  familySides,
  type Filter,
  type Graph,
  household,
  lineage,
  NO_FILTER,
  type Relation,
  relation,
  relatives,
  visiblePeople,
} from '../data/graph'
import { computeLayout, cropLayout, type Layout } from '../scene/layout'
import { type AddressView, sideSlug } from '../ui/address'

/** A closer look that replaces the filters: one person's direct line or whole family, or the way between two people. */
export type Focus = { kind: 'line' | 'family'; id: string } | { kind: 'relation'; from: string; to: string }

export interface ViewState {
  filter: Filter
  focus: Focus | null
  /** The first of two people whose relationship is being asked for; the next person picked is the second. */
  relatingFrom: string | null
}

export const WHOLE_TREE: ViewState = { filter: NO_FILTER, focus: null, relatingFrom: null }

export interface DerivedView {
  /** While relating: who can be picked as the second person (the first one's relatives). */
  relatable: Set<string> | null
  /** For a closer look at two people: the way between them, or null when there is none. */
  relation: Relation | null
  /** Who is on show; null for everybody. */
  visible: Set<string> | null
}

export function deriveView(graph: Graph, { filter, focus, relatingFrom }: ViewState): DerivedView {
  const filtered = () => visiblePeople(graph, filter)

  if (relatingFrom && graph.byId.has(relatingFrom)) {
    const relatable = relatives(graph, relatingFrom)
    // The filters narrow down the choice; the first person always stays in view.
    const allowed = filtered()
    const visible = new Set([relatingFrom, ...[...relatable].filter((id) => allowed?.has(id) ?? true)])
    return { relatable, relation: null, visible }
  }

  if (focus?.kind === 'relation') {
    const found = relation(graph, focus.from, focus.to)
    return { relatable: null, relation: found, visible: found ? found.people : filtered() }
  }
  if (focus) {
    const shown = focus.kind === 'line' ? lineage(graph, focus.id).shown : connected(graph, focus.id)
    return { relatable: null, relation: null, visible: shown.size ? shown : filtered() }
  }
  return { relatable: null, relation: null, visible: filtered() }
}

/** The part of the graph with only these people in it. */
export const subgraph = (graph: Graph, ids: Set<string>) => buildGraph(graph.people.filter((p) => ids.has(p.id)))

/**
 * The chart of who is on show. Hiding the oldest generations must not shuffle the rest (siblings
 * would drift apart once their parents are gone), so the tree is then drawn as if they were
 * there, and they are left out afterwards.
 */
export function layoutFor(graph: Graph, shown: Graph, { filter, focus, relatingFrom }: ViewState): Layout {
  const generations = filter.generations
  if (focus || relatingFrom || !generations || generations[0] === 0) return computeLayout(shown)
  const withElders = visiblePeople(graph, { ...filter, generations: [0, generations[1]] })
  const whole = withElders ? subgraph(graph, withElders) : graph
  return cropLayout(computeLayout(whole), new Set(shown.people.map((p) => p.id)))
}

/**
 * Who the camera starts on: for somebody's line or family, that person and their nearest
 * (parents, siblings, partners, children); for the whole tree, the home household; for any other
 * filtered tree, all of it (an empty list).
 */
export function startingIds(graph: Graph, { focus }: ViewState, visible: Set<string> | null, homeId: string): string[] {
  if (focus?.kind === 'line' || focus?.kind === 'family') {
    const near = [...household(graph, focus.id), ...(graph.spouses.get(focus.id) ?? []), ...(graph.children.get(focus.id) ?? [])]
    return [...new Set(near)].filter((id) => visible?.has(id) ?? true)
  }
  return visible ? [] : [...household(graph, homeId)]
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
