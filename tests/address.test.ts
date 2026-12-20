import { describe, expect, it } from 'vitest'
import { addressPath, personHref, readAddress, readPersonId, sideSlug } from '../src/ui/address'

describe('sideSlug', () => {
  it('writes a side of the family as a plain link', () => {
    expect(sideSlug('Machado')).toBe('machado')
    expect(sideSlug('Magalhães')).toBe('magalhaes')
    expect(sideSlug(' Santos  Silva ')).toBe('santos-silva')
  })
})

describe('shareable addresses', () => {
  it('reads sides, a direct line and a relationship', () => {
    expect(readAddress('/')).toBeNull()
    expect(readAddress('/Machado/')).toEqual({ kind: 'sides', slugs: ['machado'] })
    expect(readAddress('/machado+magalhaes')).toEqual({ kind: 'sides', slugs: ['machado', 'magalhaes'] })
    expect(readAddress('/machado%2Bmagalhaes')).toEqual({ kind: 'sides', slugs: ['machado', 'magalhaes'] })
    expect(readAddress('/+machado+')).toEqual({ kind: 'sides', slugs: ['machado'] })
    expect(readAddress('/linhagem/rosa-machado')).toEqual({ kind: 'line', id: 'rosa-machado' })
    expect(readAddress('/linha/rosa-machado')).toEqual({ kind: 'line', id: 'rosa-machado' })
    expect(readAddress('/familia/rosa-machado')).toEqual({ kind: 'family', id: 'rosa-machado' })
    expect(readAddress('/parentesco/rosa-machado/adriano-alexandre-machado/')).toEqual({
      kind: 'relation',
      from: 'rosa-machado',
      to: 'adriano-alexandre-machado',
    })
  })

  it('ignores an unfinished line or relationship', () => {
    expect(readAddress('/linhagem')).toBeNull()
    expect(readAddress('/parentesco/rosa-machado')).toBeNull()
  })

  it('writes back what it reads', () => {
    for (const path of [
      '/',
      '/machado',
      '/machado+magalhaes',
      '/linhagem/rosa-machado',
      '/familia/rosa-machado',
      '/parentesco/rosa-machado/adriano-alexandre-machado',
    ])
      expect(addressPath(readAddress(path))).toBe(path)
  })
})

describe('readPersonId', () => {
  it('reads the person an address opens, and survives a broken one', () => {
    expect(readPersonId(personHref('joão-silva'))).toBe('joão-silva')
    expect(readPersonId('#/p/maria%')).toBe('maria%')
    expect(readPersonId('#/outra')).toBeNull()
    expect(readPersonId('')).toBeNull()
  })
})
