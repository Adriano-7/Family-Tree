import { useContext } from 'react'
import type { Person } from '../data/types'
import { Avatar } from './Avatar'
import { FamilyContext, familyHint } from './family'
import { lifeYears } from './format'

interface Props {
  person: Person
  /** Why they were found, when the name does not show it. */
  hint?: string
  /** Where there is little room: without whose child they are. */
  compact?: boolean
}

/** One person in a list of suggestions: face, name, years, and why they were found or else whose child they are. */
export function PersonRow({ person, hint, compact = false }: Props) {
  const graph = useContext(FamilyContext)
  const about = hint ?? (graph && !compact ? familyHint(graph, person) : undefined)
  return (
    <>
      <Avatar person={person} />
      <span className="who">
        {person.name}
        {about && <small>{about}</small>}
      </span>
      <span className="years">{lifeYears(person)}</span>
    </>
  )
}
