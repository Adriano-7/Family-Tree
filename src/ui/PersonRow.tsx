import type { Person } from '../data/types'
import { Avatar } from './Avatar'
import { lifeYears } from './format'

/** One person in a list of suggestions: face, name (with why they were found) and years. */
export function PersonRow({ person, hint }: { person: Person; hint?: string }) {
  return (
    <>
      <Avatar person={person} />
      <span className="who">
        {person.name}
        {hint && <small>{hint}</small>}
      </span>
      <span className="years">{lifeYears(person)}</span>
    </>
  )
}
