import type { Person } from '../data/types'
import { fold } from '../lib/text'

export interface SearchHit {
  person: Person
  /** Where the words were found when the name alone does not show it: the nickname, the birthplace or a piece of the story. */
  hint?: string
}

const wordsOf = (query: string) => fold(query).split(/\s+/).filter(Boolean)

/** Markdown marks would only be noise in a one-line excerpt. */
const plain = (text: string) =>
  text
    .normalize('NFC')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** A few words either side of where `word` (folded) appears in `text`, cut at word boundaries. */
function excerpt(text: string, word: string, around = 28) {
  // Folding an NFC text keeps every letter in its place, so positions carry over.
  const at = fold(text).indexOf(word)
  if (at < 0) return undefined
  let start = Math.max(0, at - around)
  let end = Math.min(text.length, at + word.length + around)
  if (start > 0) start = text.indexOf(' ', start) + 1 || start
  if (end < text.length) end = Math.max(text.lastIndexOf(' ', end), at + word.length)
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '')
}

/**
 * Every word typed has to be found, in any order and anywhere in a word: "ana vieira" finds Ana
 * Cristina Magalhães Vieira. The name somebody goes by counts as their name. With `everything`,
 * the birthplace, the years and the story count too, after everybody found by name.
 * With nothing typed, everybody comes back, in alphabetical order.
 */
export function searchPeople(people: Person[], query: string, everything = false): SearchHit[] {
  const wanted = wordsOf(query)
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name))
  if (!wanted.length) return sorted.map((person) => ({ person }))

  const byName: SearchHit[] = []
  const byText: SearchHit[] = []
  for (const person of sorted) {
    const name = fold(person.name)
    const nickname = fold(person.nickname ?? '')
    const missing = wanted.filter((w) => !name.includes(w) && !nickname.includes(w))
    if (!missing.length) {
      // Found by the name they go by: show it, since the full name alone would not explain the match.
      const byNickname = person.nickname && wanted.some((w) => !name.includes(w))
      byName.push(byNickname ? { person, hint: person.nickname! } : { person })
      continue
    }
    if (!everything) continue
    const place = person.birthplace ?? ''
    const story = plain(person.bio)
    const rest = fold([place, person.born ?? '', person.died ?? '', story].join('\n'))
    if (!missing.every((w) => rest.includes(w))) continue
    const inPlace = missing.find((w) => fold(place).includes(w))
    const hint = inPlace ? place : missing.map((w) => excerpt(story, w)).find(Boolean)
    byText.push({ person, hint })
  }
  return [...byName, ...byText]
}

/** The first few people whose name matches what was typed; nobody while nothing is typed. */
export function findPeople(people: Person[], query: string, limit = 8): Person[] {
  if (!query.trim()) return []
  return searchPeople(people, query)
    .slice(0, limit)
    .map((hit) => hit.person)
}
