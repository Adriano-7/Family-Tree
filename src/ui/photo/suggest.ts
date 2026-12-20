import { type Graph, type PersonLinks, parentsOf, siblings } from '../../data/graph'
import type { Faces } from '../../data/photos'

/** The people most likely to be in somebody's photos: partners, children, parents, then brothers and sisters. */
export function closeRelatives(graph: Graph<PersonLinks>, id: string): string[] {
  return [
    ...new Set([
      ...(graph.spouses.get(id) ?? []),
      ...(graph.children.get(id) ?? []),
      ...parentsOf(graph, id),
      ...siblings(graph, id),
    ]),
  ]
}

interface InPhoto {
  owner: string
  with: string[]
  faces: Faces
  /** The owner's close relatives (see `closeRelatives`). */
  relatives: string[]
}

/**
 * Who to offer for a face before a name is typed: whoever is in the photo without a square yet
 * (its owner first), then the owner's close relatives. Nobody who has a square already.
 */
export function suggestPeople({ owner, with: tagged, faces, relatives }: InPhoto, limit = 6): string[] {
  return [...new Set([owner, ...tagged, ...relatives])].filter((id) => !(id in faces)).slice(0, limit)
}
