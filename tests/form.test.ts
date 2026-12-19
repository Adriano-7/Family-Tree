import { describe, expect, it, vi } from 'vitest'
import { buildGraph } from '../src/data/graph'
import { emptyPerson } from '../src/data/person'
import type { Person } from '../src/data/types'
import { formToPerson, initialForm, keepUploads, NO_PICTURES, photoEditsOf, uploadPictures } from '../src/ui/editor/form'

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
    expect(form.shared).toEqual([{ owner: 'eva', src: 'shared.webp', caption: '', with: ['rui'], present: true }])
  })

  it('becomes the record again, with a side typed but not yet added', () => {
    const form = { ...initialForm(graph, ana), familyDraft: ' Vieira ', nickname: '  ' }
    expect(formToPerson(form, 'ana', NO_PICTURES)).toMatchObject({ families: ['Vieira'], nickname: null, separated: ['rui'] })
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
