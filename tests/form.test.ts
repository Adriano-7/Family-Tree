import { describe, expect, it, vi } from 'vitest'
import { buildGraph } from '../src/data/graph'
import { emptyPerson } from '../src/data/person'
import type { Person } from '../src/data/types'
import {
  formToPerson,
  fromSharedPeople,
  initialForm,
  keepUploads,
  NO_PICTURES,
  photoEditsOf,
  SELF,
  sharedPeople,
  tagOwn,
  tagShared,
  uploadPictures,
} from '../src/ui/editor/form'

const person = (id: string, more: Partial<Person> = {}): Person => ({ ...emptyPerson(), id, name: id, ...more })
const photo = (src: string, withIds?: string[]) => ({
  src,
  caption: '',
  width: 4,
  height: 3,
  ...(withIds ? { with: withIds } : {}),
})

const graph = buildGraph([
  person('ana', { spouses: ['rui'], separated: ['rui'], thumb: 't.webp', portrait: 'p.webp', gallery: [photo('own.webp')] }),
  person('rui'),
  person('eva', { gallery: [photo('shared.webp', ['ana', 'rui'])] }),
])
const ana = graph.byId.get('ana')!

describe('the person form', () => {
  it('starts from the record, with partners and photos written down on either side', () => {
    const form = initialForm(graph, ana)
    expect(form).toMatchObject({ partners: ['rui'], separated: ['rui'], photos: [{ image: 'own.webp' }] })
    expect(form.shared).toEqual([
      { owner: 'eva', src: 'shared.webp', caption: '', width: 4, height: 3, with: ['rui'], present: true, faces: {} },
    ])
  })

  it('becomes the record again, with a side typed but not yet added', () => {
    const form = { ...initialForm(graph, ana), familyDraft: ' Vieira ', nickname: '  ' }
    expect(formToPerson(form, 'ana', NO_PICTURES)).toMatchObject({ families: ['Vieira'], nickname: null, separated: ['rui'] })
  })

  it('shows dates the way they are typed, and keeps them the way they are stored', () => {
    const form = initialForm(graph, { ...ana, born: '1938-04-12', died: '2015' })
    expect(form).toMatchObject({ born: '12/04/1938', died: '2015' })
    expect(formToPerson(form, 'ana', NO_PICTURES)).toMatchObject({ born: '1938-04-12', died: '2015' })
    const typed = { ...form, born: '3 de maio de 1940', died: 'ontem' }
    expect(formToPerson(typed, 'ana', NO_PICTURES)).toMatchObject({ born: '1940-05-03', died: 'ontem' })
    expect(formToPerson({ ...form, born: ' ' }, 'ana', NO_PICTURES).born).toBeNull()
  })

  it('puts the person back in a shared photo, unless taken out of it', () => {
    const form = initialForm(graph, ana)
    expect(photoEditsOf(form, 'ana')[0].with).toEqual(['rui', 'ana'])
    const out = { ...form, shared: form.shared.map((s) => ({ ...s, present: false })) }
    expect(photoEditsOf(out, 'ana')[0].with).toEqual(['rui'])
  })
})

describe('uploading the pictures', () => {
  const blob = (name: string) => new Blob([name])
  const upload = () => {
    let n = 0
    return vi.fn<(kind: string) => Promise<string>>(async (kind) => `${kind}-${++n}.webp`)
  }

  it('uploads only what is not stored yet, and keeps the portrait when it was not changed', async () => {
    const form = { ...initialForm(graph, ana), photos: [...initialForm(graph, ana).photos] }
    form.photos.push({ ...form.photos[0], key: 'new', image: blob('x'), preview: '' })
    const send = upload()
    const { pictures } = await uploadPictures(form, ana, send)
    expect(send).toHaveBeenCalledTimes(1)
    expect(pictures).toMatchObject({
      thumb: 't.webp',
      portrait: 'p.webp',
      gallery: [{ src: 'own.webp' }, { src: 'photo-1.webp' }],
    })
  })

  it('uploads a new photo with its small copy; an older photo without one stays without', async () => {
    const form = initialForm(graph, ana)
    form.photos.push({ ...form.photos[0], key: 'new', image: blob('full'), thumb: blob('small'), preview: '' })
    const send = upload()
    const { form: uploaded, pictures } = await uploadPictures(form, ana, send)
    expect(send.mock.calls.map(([kind]) => kind).sort()).toEqual(['photo', 'photoThumb'])
    expect(pictures.gallery[0]).not.toHaveProperty('thumb')
    expect(pictures.gallery[1]).toMatchObject({
      src: expect.stringMatching(/^photo-/),
      thumb: expect.stringMatching(/^photoThumb-/),
    })
    // Both addresses are remembered, so trying again uploads neither.
    const again = upload()
    await uploadPictures(keepUploads(form, form, uploaded), ana, again)
    expect(again).not.toHaveBeenCalled()
  })

  it('takes a new portrait or none', async () => {
    const form = initialForm(graph, ana)
    const changed = await uploadPictures(
      { ...form, portrait: { kind: 'new', thumb: blob('t'), full: blob('f'), preview: '' } },
      ana,
      upload(),
    )
    expect(changed.pictures).toMatchObject({ thumb: 'thumb-1.webp', portrait: 'portrait-2.webp' })
    const removed = await uploadPictures({ ...form, portrait: { kind: 'remove' } }, ana, upload())
    expect(removed.pictures).toMatchObject({ thumb: null, portrait: null })
  })

  it('remembers what was uploaded, so trying again does not upload it twice', async () => {
    const start = {
      ...initialForm(graph, ana),
      portrait: { kind: 'new' as const, thumb: blob('t'), full: blob('f'), preview: '' },
    }
    const { form: uploaded } = await uploadPictures(start, ana, upload())
    // Meanwhile a caption was changed: it is kept, along with the addresses of the uploads.
    const current = { ...start, photos: start.photos.map((p) => ({ ...p, caption: 'Natal' })) }
    const kept = keepUploads(current, start, uploaded)
    expect(kept.photos[0]).toMatchObject({ caption: 'Natal', image: 'own.webp' })
    const send = upload()
    await uploadPictures(kept, ana, send)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('where people are in the photos of the form', () => {
  const spot = (x: number) => ({ x, y: 0.1, w: 0.2, h: 0.2 })
  const faced = buildGraph([
    person('ana', {
      gallery: [{ ...photo('own.webp', ['rui']), faces: { ana: spot(0.1), rui: spot(0.5) } }],
    }),
    person('rui'),
    person('eva', { gallery: [{ ...photo('shared.webp', ['ana', 'rui']), faces: { eva: spot(0.1), ana: spot(0.6) } }] }),
  ])
  const tagged = faced.byId.get('ana')!

  it('calls the person themselves SELF in their own photos, and gives them their id back on saving', async () => {
    const form = initialForm(faced, tagged)
    expect(form.photos[0].faces).toEqual({ [SELF]: spot(0.1), rui: spot(0.5) })
    const { pictures } = await uploadPictures(form, tagged, async () => 'never.webp')
    expect(formToPerson(form, 'ana', pictures).gallery[0].faces).toEqual({ ana: spot(0.1), rui: spot(0.5) })
  })

  it('keeps every square when nothing about the photos was changed', async () => {
    const form = initialForm(faced, tagged)
    const { pictures } = await uploadPictures(form, tagged, async () => 'never.webp')
    expect(formToPerson(form, 'ana', pictures).gallery).toEqual(tagged.gallery)
    expect(photoEditsOf(form, 'ana')[0].faces).toEqual({ eva: spot(0.1), ana: spot(0.6) })
  })

  it('a newcomer named in a photo before saving is SELF until they have an id', async () => {
    const form = { ...initialForm(faced, person('')), name: 'Zé' }
    form.photos = [
      {
        key: 'n',
        image: 'n.webp',
        thumb: null,
        preview: '',
        view: '',
        caption: '',
        width: 4,
        height: 3,
        with: [],
        faces: { [SELF]: spot(0.3) },
      },
    ]
    const { pictures } = await uploadPictures(form, person(''), async () => 'never.webp')
    expect(formToPerson(form, 'ze', pictures).gallery[0].faces).toEqual({ ze: spot(0.3) })
  })

  it('takes away the square of somebody taken out of a photo with the picker', () => {
    const own = initialForm(faced, tagged).photos[0]
    expect(tagOwn(own, [])).toEqual({ with: [], faces: { [SELF]: spot(0.1) } })
    const shared = initialForm(faced, tagged).shared[0]
    // The owner and the person keep theirs; once the person is out of it, theirs goes too.
    expect(tagShared(shared, [], 'ana').faces).toEqual({ eva: spot(0.1), ana: spot(0.6) })
    expect(tagShared({ ...shared, present: false }, [], 'ana').faces).toEqual({ eva: spot(0.1) })
  })

  it('takes the person out of a shared photo when their square goes, and puts them back when named', () => {
    const shared = initialForm(faced, tagged).shared[0]
    expect(sharedPeople(shared, 'ana').with).toEqual(['rui', 'ana'])
    expect(fromSharedPeople({ with: ['rui'], faces: { eva: spot(0.1) } }, 'ana')).toEqual({
      with: ['rui'],
      present: false,
      faces: { eva: spot(0.1) },
    })
    expect(fromSharedPeople({ with: ['rui', 'ana'], faces: {} }, 'ana').present).toBe(true)
  })
})
