import { describe, expect, it } from 'vitest'
import {
  addressOf,
  deriveView,
  distanceCenter,
  homeView,
  startingIds,
  viewFromAddress,
  WHOLE_TREE,
  withDistance,
  withoutFocus,
  withSides,
} from '../src/app/view'
import { buildGraph, NO_FILTER } from '../src/data/graph'
import { emptyPerson } from '../src/data/person'
import type { Person } from '../src/data/types'
import type { AddressView } from '../src/ui/address'

const person = (id: string, more: Partial<Person> = {}): Person => ({ ...emptyPerson(), id, name: id, ...more })

// Two sides joined by a marriage, and somebody unrelated.
const graph = buildGraph([
  person('avo', { families: ['Machado'] }),
  person('mae', { parents: ['avo'], spouses: ['pai'] }),
  person('pai', { spouses: ['mae'], families: ['Silva'] }),
  person('filho', { parents: ['mae', 'pai'] }),
  person('tio', { parents: ['avo'] }),
  person('vizinho'),
])
const ids = (set: Set<string> | null) => (set ? [...set].sort() : null)

describe('deriveView', () => {
  it('shows everybody when nothing is chosen', () => {
    expect(deriveView(graph, WHOLE_TREE)).toEqual({ relation: null, visible: null })
  })

  it('while relating, offers everybody, narrowed by the filters', () => {
    const relating = { ...WHOLE_TREE, relatingFrom: 'tio' }
    expect(deriveView(graph, relating).visible).toBeNull()
    // The Silva side is pai, his son, and mae as his partner. The first person stays in view even
    // though the side leaves them out.
    const narrowed = deriveView(graph, { ...relating, filter: { ...NO_FILTER, sides: ['Silva'] } })
    expect(ids(narrowed.visible)).toEqual(['filho', 'mae', 'pai', 'tio'])
  })

  it('shows the way between two people, or the tree when there is none', () => {
    const found = deriveView(graph, { ...WHOLE_TREE, focus: { kind: 'relation', from: 'pai', to: 'tio' } })
    expect(ids(found.visible)).toEqual(['avo', 'mae', 'pai', 'tio'])
    const none = deriveView(graph, { ...WHOLE_TREE, focus: { kind: 'relation', from: 'pai', to: 'vizinho' } })
    expect(none).toEqual({ relation: null, visible: null })
  })
})

describe('the distance in somebody’s family', () => {
  const family = { ...WHOLE_TREE, focus: { kind: 'family' as const, id: 'tio' } }

  it('is counted from them, as far as their family goes, and otherwise from home', () => {
    // To his sister 2, to her son and her husband 3.
    expect(distanceCenter(graph, family, 'pai')).toMatchObject({ person: { id: 'tio' }, furthest: 3 })
    const line = { ...WHOLE_TREE, focus: { kind: 'line' as const, id: 'tio' } }
    expect(distanceCenter(graph, line, 'pai')).toMatchObject({ person: { id: 'tio' }, furthest: 1 })
    expect(distanceCenter(graph, WHOLE_TREE, 'filho')).toMatchObject({ person: { id: 'filho' }, furthest: 3 })
    expect(distanceCenter(graph, WHOLE_TREE, 'ninguem')).toBeNull()
  })

  it('keeps counting from the person of the distance on show when the visit is set to start at somebody else', () => {
    const nearFilho = homeView(graph, 'filho', 1)
    expect(distanceCenter(graph, nearFilho, 'tio')).toMatchObject({ person: { id: 'filho' } })
    // Somebody no longer in the tree counts for nothing.
    const gone = { ...WHOLE_TREE, filter: { ...nearFilho.filter, within: { of: 'ninguem', steps: 1 } } }
    expect(distanceCenter(graph, gone, 'tio')).toMatchObject({ person: { id: 'tio' } })
  })

  it('narrows the family without leaving it, and is dropped with it', () => {
    const near = withDistance(family, { of: 'tio', steps: 2 })
    expect(near.focus).toEqual(family.focus)
    expect(ids(deriveView(graph, near).visible)).toEqual(['avo', 'mae', 'tio'])
    expect(withSides(near, ['Silva'])).toEqual({ ...WHOLE_TREE, filter: { sides: ['Silva'], within: null } })
  })

  it('gives way to the tree when it was the way between two people on show', () => {
    const relation = { ...WHOLE_TREE, focus: { kind: 'relation' as const, from: 'pai', to: 'tio' } }
    const within = { of: 'filho', steps: 1 }
    expect(withDistance(relation, within)).toEqual({ ...WHOLE_TREE, filter: { sides: [], within } })
  })
})

describe('the distance while choosing a second person', () => {
  const relating = { ...WHOLE_TREE, relatingFrom: 'tio' }

  it('is counted from the first one, as far as anybody they are connected to', () => {
    // To his sister 2, to her son and her husband 3.
    expect(distanceCenter(graph, relating, 'pai')).toMatchObject({ person: { id: 'tio' }, furthest: 3 })
    expect(distanceCenter(graph, { ...WHOLE_TREE, relatingFrom: 'vizinho' }, 'pai')).toMatchObject({ furthest: 0 })
    const near = withDistance(relating, { of: 'tio', steps: 2 })
    expect(ids(deriveView(graph, near).visible)).toEqual(['avo', 'mae', 'tio'])
  })

  it('is dropped on going back to the tree, which keeps the sides chosen', () => {
    const near = withDistance(withSides(relating, ['Machado']), { of: 'tio', steps: 1 })
    expect(near.relatingFrom).toBe('tio')
    expect(withoutFocus(near)).toEqual({ ...WHOLE_TREE, filter: { sides: ['Machado'], within: null } })
  })
})

describe('choosing a side of the family', () => {
  it('shows all of it, whatever the distance was, and can then be narrowed down', () => {
    const side = withSides(homeView(graph, 'filho', 1), ['Machado'])
    expect(side.filter).toEqual({ sides: ['Machado'], within: null })
    const near = withDistance(side, { of: 'filho', steps: 1 })
    expect(near.filter).toEqual({ sides: ['Machado'], within: { of: 'filho', steps: 1 } })
  })
})

describe('shared addresses', () => {
  it('opens sides, a line and a relationship, and goes back to the same address', () => {
    for (const address of [
      { kind: 'sides', slugs: ['machado'] },
      { kind: 'sides', slugs: ['machado', 'silva'] },
      { kind: 'line', id: 'mae' },
      { kind: 'family', id: 'mae' },
      { kind: 'relation', from: 'pai', to: 'tio' },
    ] satisfies AddressView[]) {
      expect(addressOf(viewFromAddress(address, graph))).toEqual(address)
    }
  })

  it('ignores whatever it names that is not in the tree', () => {
    expect(viewFromAddress({ kind: 'sides', slugs: ['santos'] }, graph)).toBe(WHOLE_TREE)
    expect(viewFromAddress({ kind: 'sides', slugs: ['santos', 'silva'] }, graph).filter.sides).toEqual(['Silva'])
    expect(viewFromAddress({ kind: 'line', id: 'ninguem' }, graph)).toBe(WHOLE_TREE)
    expect(viewFromAddress({ kind: 'relation', from: 'pai', to: 'pai' }, graph)).toBe(WHOLE_TREE)
  })

  it('does not share the choice of a second person', () => {
    expect(addressOf({ ...WHOLE_TREE, relatingFrom: 'mae' })).toBeNull()
  })
})

describe('startingIds', () => {
  it('starts on the home household for the whole tree, and on everybody for a filtered one', () => {
    expect(startingIds(graph, WHOLE_TREE, null, 'filho').sort()).toEqual(['filho', 'mae', 'pai'])
    expect(startingIds(graph, WHOLE_TREE, new Set(['pai']), 'filho')).toEqual([])
  })

  it('starts on the home person first, with their partner and children as well', () => {
    const starting = startingIds(graph, WHOLE_TREE, null, 'mae')
    expect(starting[0]).toBe('mae')
    expect(starting.sort()).toEqual(['avo', 'filho', 'mae', 'pai', 'tio'])
  })

  it('starts on the home household among the people near home, unless they are filtered further', () => {
    const home = homeView(graph, 'filho', 2)
    const { visible } = deriveView(graph, home)
    expect(ids(visible)).toEqual(['avo', 'filho', 'mae', 'pai'])
    expect(startingIds(graph, home, visible, 'filho').sort()).toEqual(['filho', 'mae', 'pai'])
    expect(startingIds(graph, { ...home, filter: { ...home.filter, sides: ['Silva'] } }, visible, 'filho')).toEqual([])
    expect(homeView(graph, 'ninguem', 2)).toBe(WHOLE_TREE)
  })

  it('starts on a person and their nearest for a closer look at them', () => {
    const state = { ...WHOLE_TREE, focus: { kind: 'line' as const, id: 'mae' } }
    expect(startingIds(graph, state, null, 'filho').sort()).toEqual(['avo', 'filho', 'mae', 'pai', 'tio'])
  })

  it('starts around the first person while choosing a second, until the choice is narrowed down', () => {
    const state = { ...WHOLE_TREE, relatingFrom: 'tio' }
    expect(startingIds(graph, state, null, 'filho').sort()).toEqual(['avo', 'mae', 'tio'])
    expect(startingIds(graph, state, new Set(['tio', 'pai']), 'filho')).toEqual([])
  })
})
