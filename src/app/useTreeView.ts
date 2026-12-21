import { useEffect, useMemo, useState } from 'react'
import { familySides, type Filter, type Graph, NO_FILTER } from '../data/graph'
import { computeLayout } from '../scene/layout'
import { HOME_DISTANCE, HOME_PERSON } from '../config'
import { readAddress, writeAddress } from '../ui/address'
import {
  addressOf,
  deriveView,
  distanceCenter,
  type Focus,
  homeView,
  startingIds,
  subgraph,
  viewFromAddress,
  type ViewState,
  WHOLE_TREE,
  withFilter,
} from './view'

/**
 * The part of the tree on show, and the choices that decide it. The view also lives in the page
 * address, so it can be shared: a shared address is applied as soon as the people arrive.
 *
 * @param loaded whether the people have arrived (the address is read then)
 * @param selectedId whoever is open: somebody opened from outside the view (by a search or a
 *   link) brings back the whole tree, so they can be seen
 */
export function useTreeView(graph: Graph, loaded: boolean, selectedId: string | null) {
  const [state, setState] = useState<ViewState>(WHOLE_TREE)

  // Adjusting state while rendering, as React recommends, so the first frame already shows it.
  const [addressRead, setAddressRead] = useState(false)
  if (loaded && !addressRead) {
    setAddressRead(true)
    const address = readAddress(window.location.pathname)
    setState(address ? viewFromAddress(address, graph) : homeView(graph, HOME_PERSON, HOME_DISTANCE))
  }

  const derived = useMemo(() => deriveView(graph, state), [graph, state])
  const { visible, relatable } = derived
  if (selectedId && visible && graph.byId.has(selectedId) && !visible.has(selectedId)) setState(WHOLE_TREE)

  useEffect(() => {
    if (loaded) writeAddress(addressOf(state))
  }, [loaded, state])

  const { relatingFrom } = state
  const shown = useMemo(() => (visible ? subgraph(graph, visible) : graph), [graph, visible])
  const layout = useMemo(() => computeLayout(shown), [shown])
  const startIds = useMemo(() => startingIds(graph, state, visible, HOME_PERSON), [graph, state, visible])
  const center = useMemo(() => distanceCenter(graph, state, HOME_PERSON), [graph, state])
  const sides = useMemo(() => familySides(graph), [graph])
  const choosableSides = useMemo(
    () => (relatingFrom ? sides.filter((side) => side.line.has(relatingFrom)) : sides),
    [sides, relatingFrom],
  )
  const searchable = useMemo(
    () => (relatable ? graph.people.filter((p) => relatable.has(p.id)) : graph.people),
    [graph, relatable],
  )

  return {
    ...state,
    ...derived,
    /** The graph of who is on show. */
    shown,
    layout,
    /** Who the camera starts on. */
    startIds,
    /** Who the distance filter counts from. */
    center,
    /** Changes whenever another view is chosen. */
    key: JSON.stringify(state),
    /** Every side of the family. */
    sides,
    /** The sides that can be chosen: while relating, only those the first person belongs to. */
    choosableSides,
    /** Who the search offers: while relating, only who can be picked. */
    searchable,
    canPick: (id: string) => !relatable || relatable.has(id) || id === relatingFrom,

    /** Who a filter would leave on show; null for everybody. */
    afterFilter: (filter: Filter) => deriveView(graph, withFilter(state, filter)).visible,
    setFilter: (filter: Filter) => setState((s) => withFilter(s, filter)),
    showFocus: (focus: Focus) => setState({ filter: NO_FILTER, focus, relatingFrom: null }),
    startRelating: (id: string) => setState({ filter: NO_FILTER, focus: null, relatingFrom: id }),
    // A distance chosen in somebody's family was counted from them: it goes too.
    clearFocus: () => setState((s) => (s.focus ? WHOLE_TREE : { ...s, relatingFrom: null })),
    showWholeTree: () => setState(WHOLE_TREE),
    showHome: () => setState(homeView(graph, HOME_PERSON, HOME_DISTANCE)),
  }
}

export type TreeView = ReturnType<typeof useTreeView>
