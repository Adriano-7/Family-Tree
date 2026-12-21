/** What the person form holds, and how it becomes a record: pure functions, apart from the uploads. */
import { parseDate, typedDate } from '../../data/dates'
import type { PhotoEdit } from '../../data/edit'
import { type Graph, pairKey } from '../../data/graph'
import { tidyFamilyNames } from '../../data/person'
import { type Faces, facesOnly, type PhotoPeople, photosOf } from '../../data/photos'
import type { ImageKind } from '../../data/store'
import type { GalleryImage, Person } from '../../data/types'
import { asset } from '../format'

/** The person being edited, among the people in their own photos: a new person has no id until saved. */
export const SELF = '@self'

const renameFace = (faces: Faces | undefined, from: string, to: string): Faces =>
  Object.fromEntries(Object.entries(faces ?? {}).map(([id, spot]) => [id === from ? to : id, spot]))

/** A picture waiting to be uploaded, or the address it was stored at. Once uploaded it is not uploaded again. */
export type PendingImage = Blob | string

/** A photo in the person's own gallery. */
export interface OwnPhoto {
  key: string
  image: PendingImage
  /** Its small copy, for the grid of photos; null for an older photo stored without one. */
  thumb: PendingImage | null
  /** Where to show it from in the form. */
  preview: string
  /** Where to show it from at its full size, to name the people in it. */
  view: string
  caption: string
  width: number
  height: number
  /** Other people who appear in it. */
  with: string[]
  /** Where some of the people in it are; the person being edited is `SELF`. */
  faces: Faces
}

/** A photo somebody else keeps that this person appears in: its caption and the people in it can be changed here too. */
export interface SharedPhoto {
  owner: string
  src: string
  /** Its small copy, when it has one. */
  thumb?: string
  caption: string
  width: number
  height: number
  /** Everybody else in it, besides its owner and this person. */
  with: string[]
  /** Whether this person is still in it. */
  present: boolean
  /** Where some of the people in it are, by id (this person's own). */
  faces: Faces
}

/** Changes who else is in one of the person's own photos: whoever is taken out loses their square too. */
export const tagOwn = (photo: OwnPhoto, ids: string[]): Partial<OwnPhoto> => ({
  with: ids,
  faces: facesOnly(photo.faces, [SELF, ...ids]),
})

/** The same for a photo somebody else keeps; its owner keeps their square, and so does this person while in it. */
export const tagShared = (photo: SharedPhoto, ids: string[], self: string): Partial<SharedPhoto> => ({
  with: ids,
  faces: facesOnly(photo.faces, [photo.owner, ...(photo.present ? [self] : []), ...ids]),
})

/** A shared photo as the face tagger sees it: everybody in it besides its owner, this person too while they are in it. */
export const sharedPeople = (photo: SharedPhoto, self: string): PhotoPeople => ({
  with: photo.present ? [...photo.with, self] : photo.with,
  faces: photo.faces,
})

/** And back: taking this person's square away takes them out of it, naming them puts them back. */
export const fromSharedPeople = (people: PhotoPeople, self: string): Partial<SharedPhoto> => ({
  with: people.with.filter((id) => id !== self),
  present: people.with.includes(self),
  faces: people.faces,
})

export type PortraitChange =
  { kind: 'keep' } | { kind: 'remove' } | { kind: 'new'; thumb: PendingImage; full: PendingImage; preview: string }

export interface PersonForm {
  name: string
  nickname: string
  born: string
  died: string
  birthplace: string
  bio: string
  parents: string[]
  partners: string[]
  /** Partners this person separated from. */
  separated: string[]
  godparents: string[]
  families: string[]
  /** A side of the family being typed, not yet added. */
  familyDraft: string
  portrait: PortraitChange
  photos: OwnPhoto[]
  shared: SharedPhoto[]
}

/** The addresses of the pictures, once uploaded. */
export interface Pictures {
  thumb: string | null
  portrait: string | null
  gallery: GalleryImage[]
}

export const NO_PICTURES: Pictures = { thumb: null, portrait: null, gallery: [] }

let lastKey = 0
export const photoKey = () => `photo-${++lastKey}`

/** The form for this person (a new one has an empty id), with every link either of two people wrote down. */
export function initialForm(graph: Graph, person: Person): PersonForm {
  const isNew = !person.id
  const known = (id: string) => graph.byId.has(id)
  return {
    name: person.name,
    nickname: person.nickname ?? '',
    born: typedDate(person.born ?? ''),
    died: typedDate(person.died ?? ''),
    birthplace: person.birthplace ?? '',
    bio: person.bio,
    parents: person.parents.filter(known),
    partners: isNew ? person.spouses : [...new Set([...(graph.spouses.get(person.id) ?? []), ...person.spouses])],
    separated: (graph.spouses.get(person.id) ?? person.spouses).filter((s) => graph.separated.has(pairKey(person.id, s))),
    godparents: person.godparents.filter(known),
    families: person.families,
    familyDraft: '',
    portrait: { kind: 'keep' },
    photos: person.gallery.map((g) => ({
      key: photoKey(),
      image: g.src,
      thumb: g.thumb ?? null,
      preview: asset(g.thumb ?? g.src),
      view: asset(g.src),
      caption: g.caption,
      width: g.width,
      height: g.height,
      with: g.with ?? [],
      faces: renameFace(g.faces, person.id, SELF),
    })),
    shared: isNew
      ? []
      : photosOf(graph.people, person.id)
          .filter((photo) => photo.owner !== person.id)
          .map((photo) => ({
            owner: photo.owner,
            src: photo.src,
            ...(photo.thumb ? { thumb: photo.thumb } : {}),
            caption: photo.caption,
            width: photo.width,
            height: photo.height,
            with: (photo.with ?? []).filter((id) => id !== person.id && id !== photo.owner),
            present: true,
            faces: photo.faces ?? {},
          })),
  }
}

/** A date typed in the form as it is kept. One that cannot be read stays as it is, to be refused on saving. */
export const dateFrom = (text: string): string | null => parseDate(text) ?? (text.trim() || null)

/** The record the form describes. */
export function formToPerson(form: PersonForm, id: string, pictures: Pictures): Person {
  return {
    id,
    name: form.name,
    nickname: form.nickname.trim() || null,
    born: dateFrom(form.born),
    died: dateFrom(form.died),
    birthplace: form.birthplace.trim() || null,
    parents: form.parents,
    spouses: form.partners,
    separated: form.separated.filter((s) => form.partners.includes(s)),
    godparents: form.godparents,
    // A side typed but not yet confirmed with Enter still counts.
    families: tidyFamilyNames([...form.families, form.familyDraft]),
    thumb: pictures.thumb,
    portrait: pictures.portrait,
    // The person's own squares get their id, which a new person only has now.
    gallery: pictures.gallery.map((g) => (g.faces ? { ...g, faces: renameFace(g.faces, SELF, id) } : g)),
    bio: form.bio.trim(),
  }
}

/** The changes to photos other people keep, for the person saved with this id. */
export function photoEditsOf(form: PersonForm, id: string): PhotoEdit[] {
  return form.shared.map((photo) => ({
    owner: photo.owner,
    src: photo.src,
    caption: photo.caption,
    with: photo.present ? [...photo.with, id] : photo.with,
    faces: photo.faces,
  }))
}

/**
 * Uploads the pictures that are not stored yet (all at once), and returns the form with their
 * addresses in place of the files, and the addresses for the record.
 *
 * @param stored the person's pictures as they are now, kept when the portrait is not changed
 */
export async function uploadPictures(
  form: PersonForm,
  stored: Pick<Person, 'thumb' | 'portrait'>,
  upload: (kind: ImageKind, blob: Blob) => Promise<string>,
): Promise<{ form: PersonForm; pictures: Pictures }> {
  const store = async (image: PendingImage, kind: ImageKind) => (typeof image === 'string' ? image : upload(kind, image))
  const { portrait } = form
  const [newPortrait, photos] = await Promise.all([
    portrait.kind === 'new' ? Promise.all([store(portrait.thumb, 'thumb'), store(portrait.full, 'portrait')]) : null,
    Promise.all(
      form.photos.map(async (photo) => {
        const [image, thumb] = await Promise.all([
          store(photo.image, 'photo'),
          photo.thumb === null ? null : store(photo.thumb, 'photoThumb'),
        ])
        return { ...photo, image, thumb }
      }),
    ),
  ])
  const [thumb, full] = newPortrait ?? (portrait.kind === 'keep' ? [stored.thumb, stored.portrait] : [null, null])
  return {
    form: {
      ...form,
      portrait: portrait.kind === 'new' && newPortrait ? { ...portrait, thumb: newPortrait[0], full: newPortrait[1] } : portrait,
      photos,
    },
    pictures: {
      thumb,
      portrait: full,
      gallery: photos.map((photo) => ({
        src: photo.image,
        ...(photo.thumb ? { thumb: photo.thumb } : {}),
        caption: photo.caption.trim(),
        width: photo.width,
        height: photo.height,
        ...(photo.with.length ? { with: photo.with } : {}),
        ...(Object.keys(photo.faces).length ? { faces: photo.faces } : {}),
      })),
    },
  }
}

/** `current` with the addresses of the pictures uploaded from `before`, which became `after`: the form may have changed meanwhile. */
export function keepUploads(current: PersonForm, before: PersonForm, after: PersonForm): PersonForm {
  const uploaded = new Map(after.photos.map((photo) => [photo.key, photo]))
  return {
    ...current,
    portrait: current.portrait === before.portrait ? after.portrait : current.portrait,
    photos: current.photos.map((photo) => {
      const stored = uploaded.get(photo.key)
      return stored ? { ...photo, image: stored.image, thumb: stored.thumb } : photo
    }),
  }
}
