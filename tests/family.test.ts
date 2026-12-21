import { describe, expect, it } from 'vitest'
import { buildGraph } from '../src/data/graph'
import { emptyPerson } from '../src/data/person'
import type { Person } from '../src/data/types'
import { familyHint } from '../src/ui/family'

const person = (id: string, name: string, more: Partial<Person> = {}): Person => ({ ...emptyPerson(), id, name, ...more })
const graph = buildGraph([
  person('a', 'António da Silva Machado', { spouses: ['c'] }),
  person('c', 'Carla Santos'),
  person('p', 'Pedro Machado', { parents: ['a', 'c'], spouses: ['x', 'y'], separated: ['x'] }),
  person('x', 'Xana Lima'),
  person('y', 'Yara Reis'),
  person('z', 'Zé'),
])
const hint = (id: string) => familyHint(graph, graph.byId.get(id)!)

describe('familyHint', () => {
  it('says whose child somebody is, or else whose partner', () => {
    expect(hint('p')).toBe('filho(a) de António Machado e Carla Santos')
    expect(hint('c')).toBe('companheiro(a) de António Machado')
    expect(hint('x')).toBe('ex-companheiro(a) de Pedro Machado')
    expect(hint('z')).toBeUndefined()
  })
})
