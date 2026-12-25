import { TreeError } from './errors'
import { blobToDataUrl } from './images'
import { normalizePerson, type StoredPerson } from './person'
import type { Person } from './types'

export type ImageKind = 'thumb' | 'portrait' | 'photo' | 'photoThumb'

/** Where the family tree is kept. */
export interface Store {
  /** `online`: a shared database everybody edits. `trial`: this browser only. */
  mode: 'online' | 'trial'
  load(): Promise<Person[]>
  /** Adds or replaces these people. */
  save(people: Person[]): Promise<void>
  remove(id: string): Promise<void>
  /** Stores a picture and returns the address to show it from. */
  uploadImage(personId: string, kind: ImageKind, blob: Blob): Promise<string>
  /** Whether this browser keeps changes of its own (only ever in trial mode). */
  hasLocalChanges(): boolean
  /** Throws away the changes kept in this browser (only ever in trial mode). */
  discardLocalChanges(): void
}

export function createStore(): Store {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined
  return url && key ? supabaseStore(url, key) : trialStore()
}

// ---- trial: the people from the project's files, with edits kept in this browser ----

const TRIAL_KEY = 'family-tree-trial-v1'

function trialStore(): Store {
  const readSaved = (): StoredPerson[] | null => {
    try {
      const raw = localStorage.getItem(TRIAL_KEY)
      return raw ? (JSON.parse(raw) as StoredPerson[]) : null
    } catch {
      return null
    }
  }
  // The project's files are only read in trial mode, so the site online does not download them.
  const bundled = async () => (await import('../generated/people.json')).default as StoredPerson[]
  const current = async () => (readSaved() ?? (await bundled())).map(normalizePerson)
  const write = (people: Person[]) => {
    try {
      localStorage.setItem(TRIAL_KEY, JSON.stringify(people))
    } catch (error) {
      throw new TreeError('storage-full', String(error))
    }
  }

  return {
    mode: 'trial',
    load: current,
    save: async (people) => {
      const ids = new Set(people.map((p) => p.id))
      write([...(await current()).filter((p) => !ids.has(p.id)), ...people])
    },
    remove: async (id) => write((await current()).filter((p) => p.id !== id)),
    uploadImage: (_personId, _kind, blob) => blobToDataUrl(blob),
    hasLocalChanges: () => readSaved() !== null,
    discardLocalChanges: () => {
      try {
        localStorage.removeItem(TRIAL_KEY)
      } catch {
        // Without storage nothing was kept, so there is nothing to throw away.
      }
    },
  }
}

// ---- online: a Supabase project (see supabase/setup.sql) -------------------------

const BUCKET = 'photos'

function supabaseStore(projectUrl: string, key: string): Store {
  // Accepts the project address with or without the "/rest/v1/" ending the dashboard shows.
  const url = projectUrl.replace(/\/(rest\/v1)?\/*$/, '')
  const publicPrefix = `${url}/storage/v1/object/public/${BUCKET}/`

  // The database keeps short paths; the page needs complete addresses.
  const toUrl = (path: string) => (/^https?:/.test(path) ? path : publicPrefix + path)
  const toPath = (address: string) => (address.startsWith(publicPrefix) ? address.slice(publicPrefix.length) : address)
  const mapImages = (p: Person, map: (image: string) => string): Person => ({
    ...p,
    thumb: p.thumb && map(p.thumb),
    portrait: p.portrait && map(p.portrait),
    gallery: p.gallery.map((g) => ({ ...g, src: map(g.src), ...(g.thumb ? { thumb: map(g.thumb) } : {}) })),
  })

  const request = async (path: string, init: RequestInit = {}) => {
    let response: Response
    try {
      response = await fetch(url + path, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, ...init.headers } })
    } catch (error) {
      throw new TreeError('unreachable', String(error))
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new TreeError('unreachable', `${response.status} ${detail.slice(0, 200)}`)
    }
    return response
  }

  /** The last answer, and the people read from it. */
  let last: { text: string; people: Person[] } | null = null

  return {
    mode: 'online',
    async load() {
      const text = await (await request('/rest/v1/people?select=*&order=id')).text()
      // The tree is read again whenever the visitor comes back to the page: when nobody changed
      // anything, the very same people come back, and nothing is worked out or drawn again.
      if (text === last?.text) return last.people
      const people = (JSON.parse(text) as StoredPerson[]).map((row) => mapImages(normalizePerson(row), toUrl))
      last = { text, people }
      return people
    },
    async save(people) {
      if (!people.length) return
      await request('/rest/v1/people?on_conflict=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(people.map((p) => mapImages(normalizePerson(p), toPath))),
      })
    },
    async remove(id) {
      await request(`/rest/v1/people?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' })
    },
    async uploadImage(personId, kind, blob) {
      const unique = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
      // WebP, but JPEG from a browser that cannot write WebP (see prepareImage).
      const path = `${personId}/${kind}-${unique}.${blob.type === 'image/jpeg' ? 'jpg' : 'webp'}`
      await request(`/storage/v1/object/${BUCKET}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'image/webp', 'Cache-Control': 'max-age=31536000' },
        body: blob,
      })
      return publicPrefix + path
    },
    hasLocalChanges: () => false,
    discardLocalChanges: () => {},
  }
}
