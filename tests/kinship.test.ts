import { describe, expect, it } from 'vitest'
import { buildGraph, type Move, relation } from '../src/data/graph'
import { kinshipLinks, kinshipName } from '../src/ui/kinship'

const times = (move: Move, n: number): Move[] => Array.from({ length: n }, () => move)
const blood = (up: number, down: number, half = false) => kinshipName([...times('up', up), ...times('down', down)], { half })

const MOVES: Record<string, Move> = { U: 'up', D: 'down', P: 'partner' }
/** The name for a way written as letters: U up to a parent, D down to a child, P across to a partner. */
const way = (letters: string, ended = false) =>
  kinshipName(
    [...letters].map((letter) => MOVES[letter]),
    { ended },
  )

describe('kinshipName', () => {
  it('names the close family', () => {
    expect(blood(2, 0)).toBe('avô/avó')
    expect(blood(0, 3)).toBe('bisneto(a)')
    expect(blood(1, 1)).toBe('irmão/irmã')
    expect(blood(1, 1, true)).toBe('meio-irmão/meia-irmã')
    expect(blood(2, 1)).toBe('tio(a)')
    expect(blood(1, 2)).toBe('sobrinho(a)')
  })

  it('counts the degree of cousins', () => {
    expect(blood(2, 2)).toBe('primo(a) direito(a)')
    expect(blood(2, 3)).toBe('primo(a) em segundo grau')
    expect(blood(3, 2)).toBe('primo(a) em segundo grau')
    expect(blood(3, 3)).toBe('primo(a) em segundo grau')
    expect(blood(4, 4)).toBe('primo(a) em terceiro grau')
    expect(blood(11, 2)).toBe('primo(a) em 10.º grau')
  })

  it('names the family by marriage', () => {
    expect(way('P')).toBe('companheiro(a)')
    expect(way('PU')).toBe('sogro/sogra')
    expect(way('DP')).toBe('genro/nora')
    expect(way('PUD')).toBe('cunhado(a)')
    expect(way('UDP')).toBe('cunhado(a)')
    expect(way('PUDP')).toBe('concunhado(a)')
    expect(way('UP')).toBe('padrasto/madrasta')
    expect(way('PD')).toBe('enteado(a)')
    expect(way('UUDP')).toBe('tio(a) por afinidade')
    expect(way('PUDD')).toBe('sobrinho(a) por afinidade')
  })

  it('says when the couple between them separated', () => {
    expect(way('P', true)).toBe('ex-companheiro(a)')
    expect(way('PU', true)).toBe('ex-sogro/ex-sogra')
    expect(way('UDP', true)).toBe('ex-cunhado(a)')
    expect(way('UUDP', true)).toBeNull()
  })

  it('has no short name for a way that turns twice', () => {
    expect(way('')).toBeNull()
    expect(way('DU')).toBeNull()
    expect(way('UPD')).toBeNull()
    expect(way('PUUDP')).toBeNull()
  })
})

describe('kinshipLinks', () => {
  const person = (id: string, parents: string[] = [], spouses: string[] = [], separated: string[] = []) => ({
    id,
    name: id,
    born: null,
    parents,
    spouses,
    separated,
  })
  const graph = buildGraph([
    person('avo'),
    person('mae', ['avo']),
    person('tio', ['avo']),
    person('eu', ['mae']),
    person('primo', ['tio'], ['nora']),
    person('sogra'),
    person('nora', ['sogra']),
    person('irma', ['mae'], ['ex'], ['ex']),
    person('meio', ['mae', 'padrasto']),
    person('padrasto'),
    person('ex', ['consogro']),
    person('consogro'),
  ])
  const says = (from: string, to: string) =>
    kinshipLinks(graph, relation(graph, from, to)!).map(({ kin, of }) => `${kin} de ${of}`)

  it('uses the one name when there is one', () => {
    expect(says('eu', 'primo')).toEqual(['primo(a) direito(a) de eu'])
    expect(says('eu', 'nora')).toEqual(['primo(a) direito(a) por afinidade de eu'])
    expect(says('primo', 'sogra')).toEqual(['sogro/sogra de primo'])
    expect(says('eu', 'meio')).toEqual(['meio-irmão/meia-irmã de eu'])
  })

  it('goes through the people between them when there is none, the second person first', () => {
    expect(says('eu', 'sogra')).toEqual(['sogro/sogra de primo', 'primo(a) direito(a) de eu'])
    expect(says('sogra', 'eu')).toEqual(['primo(a) direito(a) de primo', 'genro/nora de sogra'])
  })

  it('follows couples who separated', () => {
    expect(says('irma', 'ex')).toEqual(['ex-companheiro(a) de irma'])
    expect(says('eu', 'ex')).toEqual(['ex-cunhado(a) de eu'])
    expect(says('irma', 'consogro')).toEqual(['ex-sogro/ex-sogra de irma'])
  })
})
