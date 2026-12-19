/**
 * Golden master for the tree layout: the positions and lines computed for a real family tree,
 * whole and filtered in several ways. Any change to the drawing shows up here as a diff.
 * After an intentional change, look at the site, then run `npx vitest run -u` to accept it.
 */
import { describe, expect, it } from 'vitest'
import { buildGraph, familySides, lineage, type PersonLinks, visiblePeople } from '../src/data/graph'
import { computeLayout, cropLayout, type Layout } from '../src/scene/layout'
import tree from './fixtures/tree.json'

const people = tree as PersonLinks[]
const graph = buildGraph(people)

const round = (n: number) => Math.round(n * 1e6) / 1e6 + 0 // `+ 0` turns -0 into 0
const serialize = (layout: Layout) => ({
  width: round(layout.width),
  height: round(layout.height),
  positions: [...layout.positions].sort(([a], [b]) => a.localeCompare(b)).map(([id, p]) => [id, ...p.map(round)]),
  segments: layout.segments.map((s) => ({ ...s, a: s.a.map(round), b: s.b.map(round) })),
})

const subset = (ids: Set<string>) => buildGraph(people.filter((p) => ids.has(p.id)))

/** A small deterministic random number generator (mulberry32), so every run builds the same forests. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A few family trees with marriages between them, remarriages, separations and children by
 * different partners. Parents are always chosen among earlier people, so there is no loop.
 */
function randomForest(seed: number): PersonLinks[] {
  const next = random(seed)
  const pick = <T>(list: T[]) => list[Math.floor(next() * list.length)]
  const out: (PersonLinks & { spouses: string[]; separated: string[] })[] = []
  const count = 18 + Math.floor(next() * 30)
  for (let i = 0; i < count; i++) {
    const id = `p${String(i).padStart(2, '0')}`
    const born = next() < 0.8 ? String(1900 + i * 3 + Math.floor(next() * 5)) : null
    const me = {
      id,
      name: id,
      born,
      died: next() < 0.3 ? '2000' : null,
      parents: [] as string[],
      spouses: [] as string[],
      separated: [] as string[],
    }
    if (i > 2 && next() < 0.75) {
      const first = pick(out)
      me.parents.push(first.id)
      const partner = first.spouses.length ? pick(first.spouses) : null
      if (partner && next() < 0.85) me.parents.push(partner)
    }
    if (out.length && next() < 0.45) {
      const other = pick(out)
      if (!me.parents.includes(other.id)) {
        me.spouses.push(other.id)
        other.spouses.push(id)
        if (next() < 0.2) me.separated.push(other.id)
      }
    }
    out.push(me)
  }
  return out
}

describe('layout golden master', () => {
  it('lays out the whole tree', async () => {
    await expect(JSON.stringify(serialize(computeLayout(graph)), null, 1)).toMatchFileSnapshot(
      './__snapshots__/layout-whole.json',
    )
  })

  it('lays out each side of the family', async () => {
    const out = familySides(graph).map((side) => [side.name, serialize(computeLayout(subset(side.shown)))])
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/layout-sides.json')
  })

  it('lays out a sample of direct lines', async () => {
    const ids = graph.people.map((p) => p.id).filter((_, i) => i % 7 === 0)
    const out = ids.map((id) => [id, serialize(computeLayout(subset(lineage(graph, id).shown)))])
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/layout-lines.json')
  })

  it('lays out random forests (lines to far branches, several partners, separations)', async () => {
    const out = Array.from({ length: 16 }, (_, seed) => {
      const forest = randomForest(seed + 1)
      const g = buildGraph(forest)
      const whole = computeLayout(g)
      const kept = visiblePeople(g, { sides: [], generations: [1, Math.max(1, g.generationCount - 1)] })
      return [seed + 1, serialize(whole), kept ? serialize(cropLayout(whole, kept)) : null]
    })
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/layout-random.json')
  }, 30_000)

  it('crops the tree when the oldest generations are hidden', async () => {
    const whole = computeLayout(graph)
    const out = []
    for (let first = 1; first < graph.generationCount; first++) {
      const kept = visiblePeople(graph, { sides: [], generations: [first, graph.generationCount - 1] })!
      out.push([first, serialize(cropLayout(whole, kept))])
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/layout-cropped.json')
  })
})
