import { HOME_PERSON } from '../config'
import type { Graph } from '../data/graph'
import { useStoredState } from '../ui/hooks'

const revive = (stored: unknown) => (typeof stored === 'string' && stored ? stored : null)

/**
 * Who the tree starts at: the person this browser chose with Começar aqui, or the site's own
 * (HOME_PERSON). A choice of somebody no longer in the tree is passed over, and choosing the site's
 * own person again forgets the choice.
 *
 * @returns `home`, who the visit starts at; `chosen`, whether this browser chose them; and `choose`
 */
export function useStart(graph: Graph) {
  const [stored, setStored] = useStoredState('family-tree-start', revive)
  const chosen = stored !== null && stored !== HOME_PERSON && graph.byId.has(stored)
  return {
    home: chosen ? stored : HOME_PERSON,
    chosen,
    choose: (id: string) => setStored(id === HOME_PERSON ? null : id),
  }
}
