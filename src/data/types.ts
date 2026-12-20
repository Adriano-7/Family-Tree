/** Where somebody is in a photo: a square around their face, in fractions (0–1) of the photo's width and height, so it fits every copy of the photo. */
export interface PhotoSpot {
  x: number
  y: number
  w: number
  h: number
}

export interface GalleryImage {
  src: string
  /** A small copy for the grid of photos; older photos have none, and show `src` there too. */
  thumb?: string
  caption: string
  width: number
  height: number
  /** Other people who appear in it: it shows in their photos too, without uploading it again. */
  with?: string[]
  /** Where some of the people in it are, by id: whose gallery it is in, or one of `with`. */
  faces?: Record<string, PhotoSpot>
}

export interface Person {
  id: string
  name: string
  /** The name this person goes by, when it is not the first one ("Hugo" for Adalberto Hugo). */
  nickname?: string | null
  /** "1938", "1938-04" or "1938-04-12" */
  born: string | null
  died: string | null
  birthplace: string | null
  parents: string[]
  spouses: string[]
  /** Partners (from `spouses`) this person separated or divorced from. Either of the two may list it. */
  separated: string[]
  /** This person's godparents (padrinho, madrinha). Godchildren follow from it, as children do from `parents`. */
  godparents: string[]
  /** The family sides that start with this person ("Machado"); their descendants belong to them too. */
  families: string[]
  thumb: string | null
  portrait: string | null
  gallery: GalleryImage[]
  /** The story, as Markdown text. */
  bio: string
}
