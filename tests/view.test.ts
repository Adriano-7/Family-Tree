import { describe, expect, it } from 'vitest'
import { addressOf, deriveView, startingIds, viewFromAddress, WHOLE_TREE } from '../src/app/view'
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
    expect(deriveView(graph, WHOLE_TREE)).toEqual({ relatable: null, relation: null, visible: null })
  })

  it('while relating, offers the first person’s relatives, narrowed by the filters', () => {
    const relating = { ...WHOLE_TREE, relatingFrom: 'filho' }
    expect(ids(deriveView(graph, relating).visible)).toEqual(['avo', 'filho', 'mae', 'pai', 'tio'])
    // The Silva side is pai, his son, and mae as his partner. The first person stays in view even
    // though the side leaves them out; pai is not tio's relative, only his sister's husband.
    const narrowed = deriveView(graph, { ...relating, relatingFrom: 'tio', filter: { ...NO_FILTER, sides: ['Silva'] } })
    expect(ids(narrowed.visible)).toEqual(['filho', 'mae', 'tio'])
  })

  it('shows the way between two people, or the tree when there is none', () => {
    const found = deriveView(graph, { ...WHOLE_TREE, focus: { kind: 'relation', from: 'pai', to: 'tio' } })
    expect(ids(found.visible)).toEqual(['avo', 'mae', 'pai', 'tio'])
    const none = deriveView(graph, { ...WHOLE_TREE, focus: { kind: 'relation', from: 'pai', to: 'vizinho' } })
    expect(none).toEqual({ relatable: null, relation: null, visible: null })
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

  it('starts on a person and their nearest for a closer look at them', () => {
    const state = { ...WHOLE_TREE, focus: { kind: 'line' as const, id: 'mae' } }
    expect(startingIds(graph, state, null, 'filho').sort()).toEqual(['avo', 'filho', 'mae', 'pai', 'tio'])
  })
})
