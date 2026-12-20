/**
 * The page address says what is on show, so any view can be shared as a link:
 *
 *   /machado                        a side of the family
 *   /machado+magalhaes              several sides together
 *   /linhagem/rosa-machado          one person's direct line
 *   /familia/rosa-machado           everybody connected to one person
 *   /parentesco/rosa/adriano        how two people are related
 *   …#/p/rosa-machado               whoever is open, after the #
 */
import { slugify } from '../lib/text'

export type AddressView =
  | { kind: 'sides'; slugs: string[] }
  | { kind: 'line'; id: string }
  | { kind: 'family'; id: string }
  | { kind: 'relation'; from: string; to: string }
  | null

const LINE = 'linhagem'
/** The older name for a direct line, so links sent before the rename still open. */
const OLD_LINE = 'linha'
const FAMILY = 'familia'
const RELATION = 'parentesco'
/** Between the sides of one address; a side's own name never has it (see `sideSlug`). */
const SIDES_JOIN = '+'

/** "Magalhães" -> "magalhaes": how a side of the family is written in an address. */
export const sideSlug = slugify

export const personHref = (id: string) => `#/p/${encodeURIComponent(id)}`

/** Whoever the address opens (#/p/maria-silva), if anybody. */
export function readPersonId(hash: string): string | null {
  const match = /^#\/p\/([^/?#]+)/.exec(hash)
  if (!match) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

export function readAddress(pathname: string): AddressView {
  const parts = pathname
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part).toLowerCase()
      } catch {
        return part.toLowerCase()
      }
    })
  const [first, second, third] = parts
  if (first === LINE || first === OLD_LINE) return second ? { kind: 'line', id: second } : null
  if (first === FAMILY) return second ? { kind: 'family', id: second } : null
  if (first === RELATION) return second && third ? { kind: 'relation', from: second, to: third } : null
  const slugs = first?.split(SIDES_JOIN).filter(Boolean)
  return slugs?.length ? { kind: 'sides', slugs } : null
}

export function addressPath(view: AddressView): string {
  if (!view) return '/'
  const e = encodeURIComponent
  switch (view.kind) {
    case 'line':
      return `/${LINE}/${e(view.id)}`
    case 'family':
      return `/${FAMILY}/${e(view.id)}`
    case 'relation':
      return `/${RELATION}/${e(view.from)}/${e(view.to)}`
    case 'sides':
      return `/${view.slugs.map(e).join(SIDES_JOIN)}`
  }
}

/** Puts this view in the address without adding a step to the history; whoever is open (after the #) stays. */
export function writeAddress(view: AddressView): void {
  const wanted = addressPath(view)
  if (window.location.pathname === wanted) return
  history.replaceState(history.state, '', wanted + window.location.search + window.location.hash)
}
