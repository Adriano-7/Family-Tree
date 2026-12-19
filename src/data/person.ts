import { slugify } from '../lib/text'
import type { Person } from './types'

/** "1938", "1938-04" or "1938-04-12". */
export const DATE_PATTERN = /^\d{4}(-\d{2}(-\d{2})?)?$/

export function emptyPerson(): Person {
  return {
    id: '',
    name: '',
    nickname: null,
    born: null,
    died: null,
    birthplace: null,
    parents: [],
    spouses: [],
    separated: [],
    godparents: [],
    families: [],
    thumb: null,
    portrait: null,
    gallery: [],
    bio: '',
  }
}

/** A record as it may be stored: written by an older version of the site, before some fields existed. */
export type StoredPerson = Pick<Person, 'id' | 'name'> & Partial<Person>

/** A complete record with only the fields of a `Person`: the missing ones are empty. */
export function normalizePerson(stored: StoredPerson): Person {
  return {
    id: stored.id,
    name: stored.name,
    nickname: stored.nickname ?? null,
    born: stored.born ?? null,
    died: stored.died ?? null,
    birthplace: stored.birthplace ?? null,
    parents: stored.parents ?? [],
    spouses: stored.spouses ?? [],
    separated: stored.separated ?? [],
    godparents: stored.godparents ?? [],
    families: stored.families ?? [],
    thumb: stored.thumb ?? null,
    portrait: stored.portrait ?? null,
    gallery: stored.gallery ?? [],
    bio: stored.bio ?? '',
  }
}

/** "Maria da Silva" -> "maria-da-silva", with a number added when somebody already has it. */
export function newPersonId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const base = slugify(name) || 'person'
  let id = base
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`
  return id
}

/** Tidies the names of family sides; "machado" and "Machado" are the same side (the first spelling wins). */
export function tidyFamilyNames(names: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, ' ')
    const key = name.toLocaleLowerCase('pt')
    if (!name || seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out
}
