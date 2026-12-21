/**
 * Changes to the family tree, as pure functions: each takes everybody and returns everybody
 * after the change, plus the records that have to be written to the store.
 */
import { TreeError } from './errors'
import { buildGraph, findAncestorLoop, type Graph, lineage, pairKey, parentsOf, siblings } from './graph'
import { isDate } from './dates'
import { emptyPerson, tidyFamilyNames } from './person'
import { type Faces, keepFaces, sameFaces } from './photos'
import type { GalleryImage, Person } from './types'

export interface EditResult {
  /** Everybody, after the change. */
  people: Person[]
  /** The people whose record has to be written. */
  changed: Person[]
}

export type Relative = 'child' | 'partner' | 'parent' | 'sibling' | 'godparent' | 'godchild'

/** The ids without repeats and without the person's own. */
const others = (ids: readonly string[], self: string) => [...new Set(ids)].filter((id) => id !== self)

/** A photo with these people in it besides its owner, and only their squares (and the owner's). */
function withPeople(photo: GalleryImage, owner: string, tagged: string[], faces: Faces | undefined): GalleryImage {
  const { with: _, faces: __, ...rest } = photo
  const kept = keepFaces(faces, (id) => id === owner || tagged.includes(id))
  return { ...rest, with: tagged, ...(kept ? { faces: kept } : {}) }
}

/** Trims the text and drops repeated links and links of a person to themselves. */
function tidy(person: Person): Person {
  return {
    ...person,
    name: person.name.trim(),
    nickname: person.nickname?.trim() || null,
    parents: others(person.parents, person.id),
    spouses: others(person.spouses, person.id),
    // Only somebody who is (or was) a partner can be separated from.
    separated: others(person.separated, person.id).filter((s) => person.spouses.includes(s)),
    godparents: others(person.godparents, person.id),
    families: tidyFamilyNames(person.families),
    gallery: person.gallery.map((g) => withPeople(g, person.id, others(g.with ?? [], person.id), g.faces)),
  }
}

/** Throws a `TreeError` when a tidied record cannot join the others as it is. */
function check(people: Person[], person: Person) {
  if (!person.name) throw new TreeError('name')
  // An impossible date saved long ago does not get in the way of changing something else.
  const before = people.find((p) => p.id === person.id)
  const refused = (key: 'born' | 'died') => person[key] && person[key] !== before?.[key] && !isDate(person[key])
  if (refused('born') || refused('died')) throw new TreeError('date')
  if (findAncestorLoop([...people.filter((p) => p.id !== person.id), person])) throw new TreeError('loop')
}

/** Throws the `TreeError` that `savePerson` would, without changing anything: a form is checked before its photos are uploaded. */
export function checkPerson(people: Person[], person: Person): void {
  check(people, tidy(person))
}

/** Adds or replaces one person and keeps everybody else consistent with them. */
export function savePerson(people: Person[], person: Person): EditResult {
  const saved = tidy(person)
  check(people, saved)

  const changed = [saved]
  const next = people
    .filter((p) => p.id !== saved.id)
    .map((other) => {
      // A former partner must stop pointing back, and a separation taken away on one side goes on the other too.
      const dropPartner = other.spouses.includes(saved.id) && !saved.spouses.includes(other.id)
      const dropSeparation = other.separated.includes(saved.id) && !saved.separated.includes(other.id)
      if (!dropPartner && !dropSeparation) return other
      const updated = {
        ...other,
        spouses: dropPartner ? other.spouses.filter((s) => s !== saved.id) : other.spouses,
        separated: other.separated.filter((s) => s !== saved.id),
      }
      changed.push(updated)
      return updated
    })
  next.push(saved)
  return { people: next, changed }
}

/** Removes one person and every mention of them. */
export function deletePerson(people: Person[], id: string): EditResult {
  const changed: Person[] = []
  const next = people
    .filter((p) => p.id !== id)
    .map((other) => {
      const inPhotos = other.gallery.some((g) => g.with?.includes(id) || (g.faces && id in g.faces))
      const linked = [other.parents, other.spouses, other.separated, other.godparents].some((ids) => ids.includes(id))
      if (!linked && !inPhotos) return other
      const without = (ids: string[]) => ids.filter((x) => x !== id)
      const updated = {
        ...other,
        parents: without(other.parents),
        spouses: without(other.spouses),
        separated: without(other.separated),
        godparents: without(other.godparents),
        gallery: inPhotos
          ? other.gallery.map((g) => {
              if (!g.with && !g.faces) return g
              const { faces, ...rest } = g
              const kept = keepFaces(faces, (x) => x !== id)
              return { ...rest, ...(g.with ? { with: without(g.with) } : {}), ...(kept ? { faces: kept } : {}) }
            })
          : other.gallery,
      }
      changed.push(updated)
      return updated
    })
  return { people: next, changed }
}

/**
 * Who could be linked to this person as that relative without breaking the tree: not themselves,
 * not their own ancestors or descendants (for a child, parent or sibling), nobody already linked
 * that way, and nobody who already has two parents (as a child) or other parents (as a sibling).
 */
export function linkCandidates(graph: Graph, id: string, relative: Relative): Person[] {
  const me = graph.byId.get(id)
  if (!me) return []
  const line = lineage(graph, id).line
  const partners = new Set(graph.spouses.get(id) ?? [])
  const children = new Set(graph.children.get(id) ?? [])
  const brothers = new Set(siblings(graph, id))
  const parentCount = (p: Person) => parentsOf(graph, p.id).length
  return graph.people.filter((p) => {
    if (p.id === id) return false
    switch (relative) {
      case 'partner':
        return !partners.has(p.id)
      case 'godparent':
        return !me.godparents.includes(p.id)
      case 'godchild':
        return !p.godparents.includes(id)
      case 'child':
        return !line.has(p.id) && !children.has(p.id) && parentCount(p) < 2
      case 'parent':
        return !line.has(p.id) && parentCount(me) < 2
      case 'sibling':
        return !line.has(p.id) && !brothers.has(p.id) && parentCount(p) === 0
    }
  })
}

/**
 * A record with every partner and separation written on it, including those only the other
 * person wrote down. `savePerson` reads a record's partners as the complete list, so a record
 * changed for another reason must carry them all, or the missing ones would be dropped.
 */
export function withAllPartners(graph: Graph, p: Person): Person {
  const spouses = [...new Set([...p.spouses, ...(graph.spouses.get(p.id) ?? [])])]
  return { ...p, spouses, separated: spouses.filter((s) => graph.separated.has(pairKey(p.id, s))) }
}

/** The one record to change so that `theirs` becomes this relative of `mine`. */
export function linkExisting(graph: Graph, mine: Person, relative: Relative, theirs: Person): Person {
  const me = withAllPartners(graph, mine)
  const other = withAllPartners(graph, theirs)
  switch (relative) {
    case 'partner':
      return { ...me, spouses: [...me.spouses, other.id] }
    case 'parent':
      return { ...me, parents: [...me.parents, other.id] }
    case 'godparent':
      return { ...me, godparents: [...me.godparents, other.id] }
    case 'godchild':
      return { ...other, godparents: [...other.godparents, me.id] }
    case 'sibling':
      return { ...other, parents: parentsOf(graph, me.id) }
    case 'child': {
      // A child with no parents yet gets this person's partner too, as a new child would, when there is only one.
      const partners = graph.spouses.get(me.id) ?? []
      const known = parentsOf(graph, other.id)
      return { ...other, parents: known.length === 0 && partners.length === 1 ? [me.id, partners[0]] : [...known, me.id] }
    }
  }
}

/** Makes somebody already in the tree this relative of a person; null when either is missing. */
export function linkRelative(graph: Graph, id: string, relative: Relative, otherId: string): EditResult | null {
  const [me, other] = [graph.byId.get(id), graph.byId.get(otherId)]
  if (!me || !other) return null
  return savePerson(graph.people, linkExisting(graph, me, relative, other))
}

// ---- the person form ---------------------------------------------------------

/** Who to link a new person to once they are saved, when they were added as somebody's parent or godparent. */
export interface DraftLinks {
  /** Add the saved person as a parent of this child. */
  parentOf?: string
  /** Add the saved person as a godparent of this godchild. */
  godparentOf?: string
}

/** What the person form starts with: the record to edit, and the links to make on saving. */
export interface Draft extends DraftLinks {
  person: Person
}

/** A new person's form, already linked to `of` as this relative when one is given. */
export function draftRelative(graph: Graph, of?: Person, relative?: Relative, name = ''): Draft {
  const person = { ...emptyPerson(), name }
  if (!of || !relative) return { person }
  switch (relative) {
    case 'child': {
      // With a single partner, the child is taken to be theirs too.
      const partners = graph.spouses.get(of.id) ?? []
      return { person: { ...person, parents: partners.length === 1 ? [of.id, partners[0]] : [of.id] } }
    }
    case 'partner':
      return { person: { ...person, spouses: [of.id] } }
    case 'sibling':
      return { person: { ...person, parents: parentsOf(graph, of.id) } }
    case 'godchild':
      return { person: { ...person, godparents: [of.id] } }
    case 'parent':
      return { person, parentOf: of.id }
    case 'godparent':
      return { person, godparentOf: of.id }
  }
}

/**
 * Saves what the person form holds: the person, the changes to photos other people keep that
 * they appear in, and the link to the child or godchild they were added for.
 */
export function saveEdit(people: Person[], person: Person, photoEdits: PhotoEdit[] = [], links: DraftLinks = {}): EditResult {
  let result = savePerson(people, person)
  const changed = [...result.changed]
  const then = (next: EditResult) => {
    result = next
    changed.push(...next.changed)
  }
  if (photoEdits.length) then(editPhotos(result.people, photoEdits))

  const linkTo = (id: string | undefined, change: (record: Person) => Partial<Person>) => {
    const record = id && result.people.find((p) => p.id === id)
    if (!record) return
    const complete = withAllPartners(buildGraph(result.people), record)
    then(savePerson(result.people, { ...complete, ...change(complete) }))
  }
  linkTo(links.parentOf, (child) => ({ parents: [...child.parents, person.id] }))
  linkTo(links.godparentOf, (godchild) => ({ godparents: [...godchild.godparents, person.id] }))

  // A record changed twice is written once, as it ended up.
  return { people: result.people, changed: [...new Map(changed.map((p) => [p.id, p])).values()] }
}

// ---- photos kept by somebody else ------------------------------------------------

/** A change to a photo kept in somebody else's gallery, made by somebody who appears in it. */
export interface PhotoEdit {
  /** Whose gallery the photo is kept in. */
  owner: string
  src: string
  caption: string
  /** Everybody in it besides the owner. */
  with: string[]
  /** Where some of them are (the owner included). Left out, the squares stay as they were, for the people still in it. */
  faces?: Faces
}

/** Writes changes to photos into the galleries they are kept in. A photo that did not really change is left alone. */
export function editPhotos(people: Person[], edits: PhotoEdit[]): EditResult {
  const changed: Person[] = []
  const next = people.map((p) => {
    const mine = edits.filter((e) => e.owner === p.id)
    if (!mine.length) return p
    let touched = false
    const gallery = p.gallery.map((photo) => {
      const edit = mine.find((e) => e.src === photo.src)
      if (!edit) return photo
      const caption = edit.caption.trim()
      const tagged = new Set(edit.with.filter((id) => id !== p.id))
      const before = photo.with ?? []
      const sameTags = tagged.size === new Set(before).size && before.every((id) => tagged.has(id))
      const faces = keepFaces(edit.faces ?? photo.faces, (id) => id === p.id || tagged.has(id))
      // The same people in another order is no change: the record is not written again for it.
      if (caption === photo.caption && sameTags && sameFaces(faces, photo.faces)) return photo
      touched = true
      const { with: _, faces: __, ...rest } = photo
      return { ...rest, caption, ...(tagged.size ? { with: [...tagged] } : {}), ...(faces ? { faces } : {}) }
    })
    if (!touched) return p
    const updated = { ...p, gallery }
    changed.push(updated)
    return updated
  })
  return { people: next, changed }
}
