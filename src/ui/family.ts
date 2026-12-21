import { createContext } from 'react'
import { type Graph, pairKey, parentsOf } from '../data/graph'
import type { Person } from '../data/types'
import { labelName } from './format'
import { strings } from './strings'

/** The whole family, for telling apart the people in lists of suggestions. */
export const FamilyContext = createContext<Graph | null>(null)

/** Whose child somebody is, or else whose partner: tells apart two people of the same name. Undefined when neither is known. */
export function familyHint(graph: Graph, person: Pick<Person, 'id'>): string | undefined {
  const names = (ids: string[]) => ids.map((id) => labelName(graph.byId.get(id)!))
  const parents = names(parentsOf(graph, person.id))
  if (parents.length) return strings.childOf(parents)
  const partners = graph.spouses.get(person.id) ?? []
  const current = partners.find((id) => !graph.separated.has(pairKey(person.id, id)))
  if (current) return strings.partnerOf(names([current])[0])
  return partners.length ? strings.exPartnerOf(names(partners)[0]) : undefined
}
