/** How names, dates and pictures of people are written on the page. */
import type { Person } from '../data/types'
import { fold } from '../lib/text'

const MONTH_YEAR = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const FULL_DATE = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long', timeZone: 'UTC' })

/** "1938", "1938-04" or "1938-04-12", in words. */
export function formatDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number)
  if (!month) return String(year)
  const date = new Date(Date.UTC(year, month - 1, day || 1))
  return day ? FULL_DATE.format(date) : MONTH_YEAR.format(date)
}

const yearOf = (value: string) => value.slice(0, 4)

/** "1938–2015", "1938" or "†2015". */
export function lifeYears(p: Pick<Person, 'born' | 'died'>): string {
  if (p.born && p.died) return `${yearOf(p.born)}–${yearOf(p.died)}`
  if (p.born) return yearOf(p.born)
  if (p.died) return `†${yearOf(p.died)}`
  return ''
}

/** The same with the whole dates, in words. */
export function lifeDates(p: Pick<Person, 'born' | 'died'>): string {
  if (p.born && p.died) return `${formatDate(p.born)} – ${formatDate(p.died)}`
  if (p.born) return formatDate(p.born)
  if (p.died) return `† ${formatDate(p.died)}`
  return ''
}

/** Photos from the project are relative paths; uploaded ones are complete addresses. */
export const asset = (path: string) => (/^(https?:|data:|blob:)/.test(path) ? path : import.meta.env.BASE_URL + path)

const words = (name: string) => name.trim().split(/\s+/)

/** What to call somebody in a few letters: the name they go by, otherwise their first name. */
export const callName = (p: Pick<Person, 'name' | 'nickname'>) => p.nickname?.trim() || words(p.name)[0] || p.name

/** The name under a star: first (or preferred) and last name, short enough not to cover the neighbours. */
export function labelName(p: Pick<Person, 'name' | 'nickname'>): string {
  const all = words(p.name)
  const last = all.length > 1 ? all[all.length - 1] : ''
  const first = callName(p)
  // A preferred name of several words, or one that already ends in the surname, stands by itself.
  if (!last || (p.nickname && (/\s/.test(first) || fold(first) === fold(last)))) return first
  return `${first} ${last}`
}

/** The little words between names ("Maria da Silva"), which tell nobody apart. */
const LINKS = new Set(['da', 'das', 'de', 'do', 'dos', 'e'])

const middleNames = (p: Pick<Person, 'name'>) =>
  words(p.name)
    .slice(1, -1)
    .filter((w) => !LINKS.has(fold(w)))

/** The first (or preferred) name, the first `n` middle names and the last name. */
const nameWith = (p: Pick<Person, 'name' | 'nickname'>, n: number) =>
  [callName(p), ...middleNames(p).slice(0, n), words(p.name).at(-1)].join(' ')

/**
 * Short names for people seen together, as under the stars, by id. Two whose short names would be
 * the same get their middle names too, one at a time, until they read differently.
 */
export function namesTogether(people: Pick<Person, 'id' | 'name' | 'nickname'>[]): Map<string, string> {
  const short = people.map(labelName)
  return new Map(
    people.map((person, i) => {
      const alike = people.filter((other, j) => other !== person && short[j] === short[i])
      if (alike.length === 0) return [person.id, short[i]]
      for (let n = 1; n <= middleNames(person).length; n++) {
        const name = nameWith(person, n)
        if (!alike.some((other) => nameWith(other, n) === name)) return [person.id, name]
      }
      return [person.id, person.name]
    }),
  )
}

/** "Maria da Silva" -> "MS": stands in for somebody's photo. */
export function initialsOf(name: string): string {
  const all = words(name)
  const first = all[0]?.[0] ?? ''
  const last = all.length > 1 ? all[all.length - 1][0] : ''
  return (first + last).toUpperCase()
}
