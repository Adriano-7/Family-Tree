import { describe, expect, it } from 'vitest'
import {
  checkPerson,
  deletePerson,
  draftRelative,
  editPhotos,
  linkCandidates,
  linkExisting,
  saveEdit,
  savePerson,
} from '../src/data/edit'
import type { TreeError } from '../src/data/errors'
import { buildGraph } from '../src/data/graph'
import { emptyPerson, newPersonId, normalizePerson } from '../src/data/person'

const person = (id: string, more: Partial<ReturnType<typeof emptyPerson>> = {}) => ({ ...emptyPerson(), id, name: id, ...more })

describe('newPersonId', () => {
  it('makes a plain id from a name', () => {
    expect(newPersonId('  Íris da Conceição ', [])).toBe('iris-da-conceicao')
    expect(newPersonId('???', [])).toBe('person')
  })
  it('adds a number when the id is taken', () => {
    expect(newPersonId('Ana Santos', ['ana-santos', 'ana-santos-2'])).toBe('ana-santos-3')
  })
})

describe('savePerson', () => {
  it('adds a new person and replaces an existing one', () => {
    const start = [person('a')]
    const added = savePerson(start, person('b', { parents: ['a'] }))
    expect(added.people.map((p) => p.id).sort()).toEqual(['a', 'b'])
    expect(added.changed.map((p) => p.id)).toEqual(['b'])
    const renamed = savePerson(added.people, { ...person('b'), name: ' Bea ' })
    expect(renamed.people.find((p) => p.id === 'b')).toMatchObject({ name: 'Bea', parents: [] })
    expect(renamed.people).toHaveLength(2)
  })

  it('removes the link on the other side when a partner is taken away', () => {
    const start = [person('a', { spouses: ['b'] }), person('b', { spouses: ['a'] })]
    const { people, changed } = savePerson(start, person('a', { spouses: [] }))
    expect(people.find((p) => p.id === 'b')!.spouses).toEqual([])
    expect(changed.map((p) => p.id).sort()).toEqual(['a', 'b'])
  })

  it('lets an impossible date saved long ago be, until it is changed', () => {
    const old = person('a', { born: '1919-19-14' })
    expect(() => checkPerson([old], { ...old, nickname: 'Ana' })).not.toThrow()
    expect(() => checkPerson([old], { ...old, born: '1919-20-14' })).toThrow(expect.objectContaining({ reason: 'date' }))
  })

  it('refuses an empty name, a bad date and a person who would be their own ancestor', () => {
    const reason = (run: () => unknown) => {
      try {
        run()
      } catch (e) {
        return (e as TreeError).reason
      }
    }
    expect(reason(() => savePerson([], person('a', { name: '  ' })))).toBe('name')
    expect(reason(() => savePerson([], person('a', { born: '12/04/1938' })))).toBe('date')
    const start = [person('a'), person('b', { parents: ['a'] })]
    expect(reason(() => savePerson(start, person('a', { parents: ['b'] })))).toBe('loop')
  })

  it('never lists someone as their own parent or partner', () => {
    const { people } = savePerson([], person('a', { parents: ['a'], spouses: ['a', 'a'] }))
    expect(people[0]).toMatchObject({ parents: [], spouses: [] })
  })
})

describe('family sides', () => {
  it('tidies the names of the sides that start with a person', () => {
    const { people } = savePerson([], person('a', { families: [' Machado ', 'machado', '', 'Santos  Silva'] }))
    expect(people[0].families).toEqual(['Machado', 'Santos Silva'])
  })
})

describe('separations', () => {
  it('keeps only partners as separated, and clears a separation on both sides', () => {
    const start = [person('a', { spouses: ['b'] }), person('b', { separated: ['a'] })]
    const kept = savePerson(start, person('a', { spouses: ['b'], separated: ['b', 'z'] }))
    expect(kept.people.find((p) => p.id === 'a')!.separated).toEqual(['b'])
    const undone = savePerson(start, person('a', { spouses: ['b'], separated: [] }))
    expect(undone.people.find((p) => p.id === 'b')!.separated).toEqual([])
    expect(undone.changed.map((p) => p.id).sort()).toEqual(['a', 'b'])
  })

  it('forgets a deleted person in separations too', () => {
    const { people } = deletePerson([person('a'), person('b', { separated: ['a'] })], 'a')
    expect(people[0].separated).toEqual([])
  })
})

describe('deletePerson', () => {
  it('removes the person and every mention of them', () => {
    const start = [person('a', { spouses: ['b'] }), person('b'), person('c', { parents: ['a', 'b'] })]
    const { people, changed } = deletePerson(start, 'a')
    expect(people.map((p) => p.id)).toEqual(['b', 'c'])
    expect(people.find((p) => p.id === 'c')!.parents).toEqual(['b'])
    expect(changed.map((p) => p.id)).toEqual(['c'])
  })
})

describe('linking somebody already in the tree', () => {
  const family = () => [
    person('grandma'),
    person('mum', { parents: ['grandma'], spouses: ['dad'] }),
    person('dad'),
    person('me', { parents: ['mum', 'dad'] }),
    person('loner'),
    person('cousin', { parents: ['aunt', 'uncle'] }),
    person('aunt'),
    person('uncle'),
  ]
  const ids = (list: { id: string }[]) => list.map((p) => p.id).sort()

  it('offers only people who fit', () => {
    const g = buildGraph(family())
    // Not an ancestor, not somebody with two parents already.
    expect(ids(linkCandidates(g, 'mum', 'child'))).toEqual(['aunt', 'dad', 'loner', 'uncle'])
    // Not a descendant; and "me" already has two parents, so nobody is offered.
    expect(ids(linkCandidates(g, 'me', 'parent'))).toEqual([])
    expect(ids(linkCandidates(g, 'mum', 'partner'))).not.toContain('dad')
    // A sibling must have no parents of their own yet, and cannot be one of my parents.
    expect(ids(linkCandidates(g, 'me', 'sibling'))).toEqual(['aunt', 'loner', 'uncle'])
  })

  it('changes the one record that makes the link', () => {
    const people = family()
    const g = buildGraph(people)
    const get = (id: string) => people.find((p) => p.id === id)!
    // A child with no parents gets both, when there is just one partner.
    expect(linkExisting(g, get('mum'), 'child', get('loner'))).toMatchObject({ id: 'loner', parents: ['mum', 'dad'] })
    expect(linkExisting(g, get('loner'), 'partner', get('aunt'))).toMatchObject({ id: 'loner', spouses: ['aunt'] })
    expect(linkExisting(g, get('loner'), 'parent', get('aunt'))).toMatchObject({ id: 'loner', parents: ['aunt'] })
    expect(linkExisting(g, get('me'), 'sibling', get('loner'))).toMatchObject({ id: 'loner', parents: ['mum', 'dad'] })
  })

  it('keeps partners only the other person wrote down', () => {
    const people = [person('eliseu'), person('alexandra', { spouses: ['eliseu'], separated: ['eliseu'] }), person('adao')]
    const g = buildGraph(people)
    const get = (id: string) => people.find((p) => p.id === id)!
    const result = savePerson(people, linkExisting(g, get('eliseu'), 'parent', get('adao')))
    expect(result.people.find((p) => p.id === 'eliseu')).toMatchObject({ parents: ['adao'], spouses: ['alexandra'] })
    expect(result.people.find((p) => p.id === 'alexandra')).toMatchObject({ spouses: ['eliseu'], separated: ['eliseu'] })
  })
})

describe('photos shared between people', () => {
  const photo = (src: string, withIds?: string[]) => ({
    src,
    caption: '',
    width: 1,
    height: 1,
    ...(withIds ? { with: withIds } : {}),
  })

  it('shows a photo to everybody tagged in it', async () => {
    const { photosOf, peopleIn } = await import('../src/data/photos')
    const people = [
      person('ana', { gallery: [photo('a.webp', ['rui', 'eva']), photo('b.webp')] }),
      person('rui', { gallery: [photo('r.webp')] }),
      person('eva'),
    ]
    expect(photosOf(people, 'rui').map((p) => [p.owner, p.src])).toEqual([
      ['rui', 'r.webp'],
      ['ana', 'a.webp'],
    ])
    expect(photosOf(people, 'eva').map((p) => p.src)).toEqual(['a.webp'])
    expect(peopleIn(photosOf(people, 'eva')[0])).toEqual(['ana', 'rui', 'eva'])
  })

  it('tidies the tags, and forgets a deleted person in them', () => {
    const saved = savePerson([], person('ana', { gallery: [photo('a.webp', ['rui', 'rui', 'ana'])] }))
    expect(saved.people[0].gallery[0].with).toEqual(['rui'])
    const { people, changed } = deletePerson([person('ana', { gallery: [photo('a.webp', ['rui'])] }), person('rui')], 'rui')
    expect(people[0].gallery[0].with).toEqual([])
    expect(changed.map((p) => p.id)).toEqual(['ana'])
  })

  it('lets somebody in a photo change it in the gallery it is kept in', () => {
    const people = [
      person('ana', { gallery: [photo('a.webp', ['rui']), photo('b.webp', ['rui'])] }),
      person('rui'),
      person('eva'),
    ]
    const { people: next, changed } = editPhotos(people, [
      { owner: 'ana', src: 'a.webp', caption: ' Praia ', with: ['eva', 'rui', 'ana'] },
      { owner: 'ana', src: 'b.webp', caption: '', with: [] },
    ])
    expect(changed.map((p) => p.id)).toEqual(['ana'])
    expect(next[0].gallery).toEqual([{ ...photo('a.webp', ['eva', 'rui']), caption: 'Praia' }, photo('b.webp')])
    expect(editPhotos(people, [{ owner: 'ana', src: 'a.webp', caption: '', with: ['rui'] }]).changed).toEqual([])
  })
})

describe('godparents', () => {
  it('lists godchildren from the godparents written on the godchild', () => {
    const graph = buildGraph([person('a'), person('b', { godparents: ['a'] }), person('c', { godparents: ['a', 'c'] })])
    expect(graph.godchildren.get('a')).toEqual(['b', 'c'])
    expect(graph.godchildren.get('c')).toEqual([])
  })

  it('links somebody already in the tree as a godparent or a godchild', () => {
    const graph = buildGraph([person('a'), person('b'), person('c', { godparents: ['a'] })])
    expect(linkExisting(graph, graph.byId.get('a')!, 'godparent', graph.byId.get('b')!)).toMatchObject({
      id: 'a',
      godparents: ['b'],
    })
    expect(linkExisting(graph, graph.byId.get('b')!, 'godchild', graph.byId.get('c')!)).toMatchObject({
      id: 'c',
      godparents: ['a', 'b'],
    })
    expect(linkCandidates(graph, 'a', 'godchild').map((p) => p.id)).toEqual(['b'])
    expect(linkCandidates(graph, 'c', 'godparent').map((p) => p.id)).toEqual(['b'])
  })

  it('forgets a godparent who is deleted', () => {
    const { people, changed } = deletePerson([person('a'), person('b', { godparents: ['a'] })], 'a')
    expect(people[0].godparents).toEqual([])
    expect(changed.map((p) => p.id)).toEqual(['b'])
  })
})

describe('photos shared between people: no change, no write', () => {
  it('leaves the owner alone when the same people come back in another order', () => {
    const people = [
      person('ana', { gallery: [{ src: 'a.webp', caption: 'Praia', width: 1, height: 1, with: ['rui', 'eva'] }] }),
      person('rui'),
      person('eva'),
    ]
    // The editor sends the people already in the photo, then the person being edited.
    expect(editPhotos(people, [{ owner: 'ana', src: 'a.webp', caption: 'Praia', with: ['eva', 'rui'] }]).changed).toEqual([])
  })
})

describe('checkPerson', () => {
  it('finds the same mistakes as saving, without saving anything', () => {
    const start = [person('a'), person('b', { parents: ['a'] })]
    expect(() => checkPerson(start, person('a', { parents: ['b'] }))).toThrow(expect.objectContaining({ reason: 'loop' }))
    expect(() => checkPerson(start, person('c', { died: 'ontem' }))).toThrow(expect.objectContaining({ reason: 'date' }))
    expect(() => checkPerson(start, person('c', { parents: ['a'] }))).not.toThrow()
  })
})

describe('draftRelative', () => {
  const graph = buildGraph([
    person('mae', { spouses: ['pai'] }),
    person('pai', { spouses: ['mae'] }),
    person('filha', { parents: ['mae', 'pai'] }),
    person('solteiro'),
  ])
  const draft = (of: string, relative: Parameters<typeof draftRelative>[2]) =>
    draftRelative(graph, graph.byId.get(of), relative, 'Nova')

  it('starts an empty person when nobody is chosen', () => {
    expect(draftRelative(graph)).toEqual({ person: { ...emptyPerson(), name: '' } })
  })

  it('gives a child both parents when there is a single partner', () => {
    expect(draft('mae', 'child').person).toMatchObject({ name: 'Nova', parents: ['mae', 'pai'] })
    expect(draft('solteiro', 'child').person.parents).toEqual(['solteiro'])
  })

  it('links partners, siblings and godchildren on the new record', () => {
    expect(draft('solteiro', 'partner').person.spouses).toEqual(['solteiro'])
    expect(draft('filha', 'sibling').person.parents).toEqual(['mae', 'pai'])
    expect(draft('filha', 'godchild').person.godparents).toEqual(['filha'])
  })

  it('links parents and godparents on the existing record, once the new one is saved', () => {
    expect(draft('solteiro', 'parent')).toMatchObject({ person: { parents: [] }, parentOf: 'solteiro' })
    expect(draft('solteiro', 'godparent')).toMatchObject({ godparentOf: 'solteiro' })
  })
})

describe('saveEdit', () => {
  it("saves a new parent and adds them to the child, with the child's partners kept", () => {
    const start = [person('filho', { spouses: ['nora'] }), person('nora')]
    const { people, changed } = saveEdit(start, person('pai'), [], { parentOf: 'filho' })
    expect(people.find((p) => p.id === 'filho')).toMatchObject({ parents: ['pai'], spouses: ['nora'] })
    expect(changed.map((p) => p.id).sort()).toEqual(['filho', 'pai'])
  })

  it('writes each record once, as it ended up', () => {
    const start = [person('afilhado'), person('ana', { gallery: [{ src: 'a.webp', caption: '', width: 1, height: 1 }] })]
    const { changed } = saveEdit(start, person('rui'), [{ owner: 'ana', src: 'a.webp', caption: 'Festa', with: ['rui'] }], {
      godparentOf: 'afilhado',
    })
    expect(changed.map((p) => p.id).sort()).toEqual(['afilhado', 'ana', 'rui'])
    expect(changed.find((p) => p.id === 'afilhado')!.godparents).toEqual(['rui'])
  })
})

describe('normalizePerson', () => {
  it('fills in the fields an older record lacks, and drops any it should not have', () => {
    const stored = { id: 'a', name: 'Ana', born: '1950', extra: 'x' } as Parameters<typeof normalizePerson>[0]
    expect(normalizePerson(stored)).toEqual({ ...emptyPerson(), id: 'a', name: 'Ana', born: '1950' })
  })
})

describe('where people are in a photo', () => {
  const spot = (x: number) => ({ x, y: 0.2, w: 0.1, h: 0.15 })
  const owned = (faces: Record<string, ReturnType<typeof spot>>, withIds = ['rui', 'eva']) => [
    person('ana', { gallery: [{ src: 'a.webp', caption: '', width: 4, height: 3, with: withIds, faces }] }),
    person('rui'),
    person('eva'),
  ]
  const edit = (more: object) => ({ owner: 'ana', src: 'a.webp', caption: '', with: ['rui', 'eva'], ...more })

  it('adds, moves and takes away squares, rounded', () => {
    const added = editPhotos(owned({}), [edit({ faces: { ana: spot(0.123456789), rui: spot(0.5) } })])
    expect(added.changed.map((p) => p.id)).toEqual(['ana'])
    expect(added.people[0].gallery[0].faces).toEqual({ ana: { ...spot(0.1235) }, rui: spot(0.5) })
    const moved = editPhotos(added.people, [edit({ faces: { ana: spot(0.2), rui: spot(0.5) } })])
    expect(moved.people[0].gallery[0].faces!.ana.x).toBe(0.2)
    const gone = editPhotos(moved.people, [edit({ faces: {} })])
    expect(gone.people[0].gallery[0]).not.toHaveProperty('faces')
  })

  it('is no change when the same squares come back in another order', () => {
    const start = owned({ rui: spot(0.5), ana: spot(0.1) })
    expect(editPhotos(start, [edit({ faces: { ana: spot(0.1), rui: spot(0.5) } })]).changed).toEqual([])
    // Left out, the squares stay as they were.
    expect(editPhotos(start, [edit({})]).changed).toEqual([])
  })

  it('drops the square of somebody no longer in the photo', () => {
    const { people } = editPhotos(owned({ ana: spot(0.1), rui: spot(0.5), eva: spot(0.7) }), [edit({ with: ['eva'] })])
    expect(people[0].gallery[0]).toMatchObject({ with: ['eva'], faces: { ana: spot(0.1), eva: spot(0.7) } })
    // Saving a person keeps only the squares of people in each photo.
    const saved = savePerson(people, { ...people[0], gallery: [{ ...people[0].gallery[0], faces: { zé: spot(0.3) } }] })
    expect(saved.people.find((p) => p.id === 'ana')!.gallery[0]).not.toHaveProperty('faces')
  })

  it('forgets where somebody deleted was', () => {
    const { people, changed } = deletePerson(owned({ ana: spot(0.1), rui: spot(0.5) }), 'rui')
    expect(people[0].gallery[0]).toMatchObject({ with: ['eva'], faces: { ana: spot(0.1) } })
    expect(changed.map((p) => p.id)).toEqual(['ana'])
  })
})
