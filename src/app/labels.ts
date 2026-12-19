import type { Labels } from '../scene/PersonNode'
import { useStoredState } from '../ui/hooks'

export type { Labels }

function revive(stored: unknown): Labels {
  const saved = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Labels>
  return { surname: saved.surname === true, years: saved.years !== false }
}

/** What is written under each star besides the first name; remembered in this browser. */
export const useLabels = () => useStoredState('family-tree-labels', revive)
