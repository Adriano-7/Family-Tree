import { describe, expect, it } from 'vitest'
import { buildGraph } from '../src/data/graph'
import { emptyPerson } from '../src/data/person'
import { closeRelatives, suggestPeople } from '../src/ui/photo/suggest'

const person = (id: string, more = {}) => ({ ...emptyPerson(), id, name: id, ...more })
const spot = { x: 0, y: 0, w: 0.1, h: 0.1 }

describe('who to offer for a face', () => {
  const graph = buildGraph([
    person('grandma'),
    person('mum', { parents: ['grandma'], spouses: ['dad'] }),
    person('dad'),
    person('me', { parents: ['mum', 'dad'] }),
    person('sis', { parents: ['mum', 'dad'] }),
  ])

  it('knows the close family: partners, children, parents, brothers and sisters', () => {
    expect(closeRelatives(graph, 'mum')).toEqual(['dad', 'me', 'sis', 'grandma'])
    expect(closeRelatives(graph, 'me')).toEqual(['mum', 'dad', 'sis'])
  })

  it('offers whoever is in the photo without a square, its owner first, then the family', () => {
    const relatives = closeRelatives(graph, 'mum')
    expect(suggestPeople({ owner: 'mum', with: ['grandma'], faces: {}, relatives })).toEqual([
      'mum',
      'grandma',
      'dad',
      'me',
      'sis',
    ])
    expect(suggestPeople({ owner: 'mum', with: ['grandma'], faces: { mum: spot, dad: spot }, relatives })).toEqual([
      'grandma',
      'me',
      'sis',
    ])
  })

  it('offers only a few', () => {
    expect(suggestPeople({ owner: 'a', with: ['b', 'c', 'd'], faces: {}, relatives: ['e', 'f', 'g'] }, 4)).toEqual([
      'a',
      'b',
      'c',
      'd',
    ])
  })
})
