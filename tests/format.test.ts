import { describe, expect, it } from 'vitest'
import { namesTogether } from '../src/ui/format'

const person = (id: string, name: string, nickname: string | null = null) => ({ id, name, nickname })

describe('the names of people seen together', () => {
  it('are short: first (or preferred) and last name', () => {
    const names = namesTogether([
      person('a', 'Ana Ermelinda da Silva Vasques Pacheco'),
      person('b', 'Rui da Silva Santos', 'Ruizinho'),
    ])
    expect(names).toEqual(
      new Map([
        ['a', 'Ana Pacheco'],
        ['b', 'Ruizinho Santos'],
      ]),
    )
  })

  it('take middle names, without "da" or "dos", until two that read the same differ', () => {
    const names = namesTogether([
      person('silva', 'Adriano da Silva Santos'),
      person('verissimo', 'Adriano Veríssimo Teixeira dos Santos'),
      person('ana', 'Ana Santos'),
    ])
    expect(names.get('silva')).toBe('Adriano Silva Santos')
    expect(names.get('verissimo')).toBe('Adriano Veríssimo Santos')
    expect(names.get('ana')).toBe('Ana Santos')
  })

  it('go on to the next middle name when the first is the same too', () => {
    const names = namesTogether([person('a', 'José Maria Costa Lopes'), person('b', 'José Maria Pinto Lopes')])
    expect(names.get('a')).toBe('José Maria Costa Lopes')
    expect(names.get('b')).toBe('José Maria Pinto Lopes')
  })

  it('are given in full when nothing else tells them apart', () => {
    const names = namesTogether([person('a', 'Maria Santos'), person('b', 'Maria Santos')])
    expect(names.get('a')).toBe('Maria Santos')
  })
})
