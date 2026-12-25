import { useEffect, useMemo, useState } from 'react'
import { HOME_DISTANCE } from '../config'
import { familySides, type Graph, NO_FILTER } from '../data/graph'
import { computeLayout } from '../scene/layout'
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
  withoutFocus,
} from './view'

/**
 * The part of the tree on show, and the choices that decide it. The view also lives in the page
 * address, so it can be shared: a shared address is applied as soon as the people arrive.
 *
 * @param loaded whether the people have arrived (the address is read then)
 * @param selectedId whoever is open: somebody opened from outside the view (by a search or a
 *   link) brings back the whole tree, so they can be seen
 * @param homeId who the visit starts at, and Início goes back to
 */
export function useTreeView(graph: Graph, loaded: boolean, selectedId: string | null, homeId: string) {
  const [state, setState] = useState<ViewState>(WHOLE_TREE)

  // Adjusting state while rendering, as React recommends, so the first frame already shows it.
  const [addressRead, setAddressRead] = useState(false)
  if (loaded && !addressRead) {
    setAddressRead(true)
    const address = readAddress(window.location.pathname)
    setState(address ? viewFromAddress(address, graph) : homeView(graph, homeId, HOME_DISTANCE))
  }

  const derived = useMemo(() => deriveView(graph, state), [graph, state])
  const { visible } = derived
  if (selectedId && visible && graph.byId.has(selectedId) && !visible.has(selectedId)) setState(WHOLE_TREE)

  useEffect(() => {
    if (loaded) writeAddress(addressOf(state))
  }, [loaded, state])

  const shown = useMemo(() => (visible ? subgraph(graph, visible) : graph), [graph, visible])
  const layout = useMemo(() => computeLayout(shown), [shown])
  const startIds = useMemo(() => startingIds(graph, state, visible, homeId), [graph, state, visible, homeId])
  const center = useMemo(() => distanceCenter(graph, state, homeId), [graph, state, homeId])
  const sides = useMemo(() => familySides(graph), [graph])

  return {
    /** The choices behind the view, to work out the next one from. */
    state,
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

    show: setState,
    showFocus: (focus: Focus) => setState({ filter: NO_FILTER, focus, relatingFrom: null }),
    startRelating: (id: string) => setState({ filter: NO_FILTER, focus: null, relatingFrom: id }),
    clearFocus: () => setState(withoutFocus),
    showWholeTree: () => setState(WHOLE_TREE),
    /** The people near who the visit starts at (or near somebody who has just been made that). */
    showHome: (id = homeId) => setState(homeView(graph, id, HOME_DISTANCE)),
  }
}

export type TreeView = ReturnType<typeof useTreeView>
