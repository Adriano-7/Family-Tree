import { describe, expect, it } from 'vitest'
import { photoOrder } from '../src/app/photoOrder'
import { buildGraph } from '../src/data/graph'
import { emptyPerson } from '../src/data/person'
import type { Person } from '../src/data/types'
import type { Vec3 } from '../src/scene/layout'

const person = (id: string, thumb: string | null = `${id}.webp`): Person => ({ ...emptyPerson(), id, name: id, thumb })

const graph = buildGraph([person('far'), person('near'), person('home'), person('hidden'), person('faceless', null)])
// Along a line: home at 0, near at 2, far at 10. `hidden` is not on show.
const positions = new Map<string, Vec3>([
  ['far', [10, 0, 0]],
  ['near', [2, 0, 0]],
  ['home', [0, 0, 0]],
  ['faceless', [1, 0, 0]],
])

describe('photoOrder', () => {
  it('puts the faces nearest the people the camera goes to first, and those not on show last', () => {
    expect(photoOrder(graph, positions, ['home'])).toEqual(['/home.webp', '/near.webp', '/far.webp', '/hidden.webp'])
  })

  it('starts from the middle of everybody on show when nobody is given, or nobody given is on show', () => {
    // The middle of 0, 1, 2 and 10 is 3.25: near (1.25 away), then home (3.25), then far (6.75).
    const order = ['/near.webp', '/home.webp', '/far.webp', '/hidden.webp']
    expect(photoOrder(graph, positions, [])).toEqual(order)
    expect(photoOrder(graph, positions, ['hidden'])).toEqual(order)
  })

  it('asks once for a picture two people share', () => {
    const twins = buildGraph([person('a', 'same.webp'), person('b', 'same.webp')])
    expect(photoOrder(twins, new Map(), [])).toEqual(['/same.webp'])
  })
})
