import { useEffect, useMemo, useState } from 'react'
import { familySides, type Filter, type Graph, NO_FILTER } from '../data/graph'
import { HOME_PERSON } from '../config'
import { readAddress, writeAddress } from '../ui/address'
import {
  addressOf,
  deriveView,
  type Focus,
  layoutFor,
  startingIds,
  subgraph,
  viewFromAddress,
  type ViewState,
  WHOLE_TREE,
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
    setState(viewFromAddress(readAddress(window.location.pathname), graph))
  }

  const derived = useMemo(() => deriveView(graph, state), [graph, state])
  const { visible, relatable } = derived
  if (selectedId && visible && graph.byId.has(selectedId) && !visible.has(selectedId)) setState(WHOLE_TREE)

  useEffect(() => {
    if (loaded) writeAddress(addressOf(state))
  }, [loaded, state])

  const { relatingFrom } = state
  const shown = useMemo(() => (visible ? subgraph(graph, visible) : graph), [graph, visible])
  const layout = useMemo(() => layoutFor(graph, shown, state), [graph, shown, state])
  const startIds = useMemo(() => startingIds(graph, state, visible, HOME_PERSON), [graph, state, visible])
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
    /** Changes whenever another view is chosen. */
    key: JSON.stringify(state),
    /** Every side of the family. */
    sides,
    /** The sides that can be chosen: while relating, only those the first person belongs to. */
    choosableSides,
    /** Who the search offers: while relating, only who can be picked. */
    searchable,
    canPick: (id: string) => !relatable || relatable.has(id) || id === relatingFrom,

    setFilter: (filter: Filter) => setState((s) => ({ ...s, filter, focus: null })),
    showFocus: (focus: Focus) => setState({ filter: NO_FILTER, focus, relatingFrom: null }),
    startRelating: (id: string) => setState({ filter: NO_FILTER, focus: null, relatingFrom: id }),
    clearFocus: () => setState((s) => ({ ...s, focus: null, relatingFrom: null })),
    showWholeTree: () => setState(WHOLE_TREE),
  }
}

export type TreeView = ReturnType<typeof useTreeView>
