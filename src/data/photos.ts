import type { GalleryImage, Person, PhotoSpot } from './types'

export interface PersonPhoto extends GalleryImage {
  /** Whose gallery the photo is kept in. */
  owner: string
}

/** A person's own photos, then those kept by other people that they appear in. */
export function photosOf(people: Person[], id: string): PersonPhoto[] {
  const own: PersonPhoto[] = []
  const shared: PersonPhoto[] = []
  for (const p of people)
    for (const g of p.gallery) {
      if (p.id === id) own.push({ ...g, owner: p.id })
      else if (g.with?.includes(id)) shared.push({ ...g, owner: p.id })
    }
  return [...own, ...shared]
}

/** Everybody who appears in a photo: whose gallery it is in, then the others. */
export const peopleIn = (photo: PersonPhoto) => [photo.owner, ...(photo.with ?? []).filter((x) => x !== photo.owner)]

export type Faces = Record<string, PhotoSpot>

/** Who is in a photo besides its owner, and where some of them (the owner too) are. */
export interface PhotoPeople {
  with: string[]
  faces: Faces
}

/** Only the squares of these people. */
export const facesOnly = (faces: Faces, ids: readonly string[]): Faces =>
  Object.fromEntries(Object.entries(faces).filter(([id]) => ids.includes(id)))

const round = (n: number) => Math.round(n * 10000) / 10000

/** To a hundredth of a percent: plenty for a face, and short in the record. */
export const roundSpot = ({ x, y, w, h }: PhotoSpot): PhotoSpot => ({ x: round(x), y: round(y), w: round(w), h: round(h) })

/**
 * The squares of the people still in the photo, rounded; undefined when there are none, so a
 * record never carries an empty field.
 */
export function keepFaces(faces: Faces | undefined, inPhoto: (id: string) => boolean): Faces | undefined {
  const kept = Object.entries(faces ?? {}).filter(([id]) => inPhoto(id))
  return kept.length ? Object.fromEntries(kept.map(([id, spot]) => [id, roundSpot(spot)])) : undefined
}

/** The same people in the same places, whatever order they were written in. */
export function sameFaces(a: Faces | undefined, b: Faces | undefined): boolean {
  const [x, y] = [a ?? {}, b ?? {}]
  const ids = Object.keys(x)
  if (ids.length !== Object.keys(y).length) return false
  return ids.every((id) => {
    const [p, q] = [x[id], y[id]]
    return (
      q !== undefined &&
      round(p.x) === round(q.x) &&
      round(p.y) === round(q.y) &&
      round(p.w) === round(q.w) &&
      round(p.h) === round(q.h)
    )
  })
}
