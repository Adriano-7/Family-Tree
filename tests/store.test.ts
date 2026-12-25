import { afterEach, describe, expect, it, vi } from 'vitest'
import { createStore } from '../src/data/store'

describe('the online store', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('gives back the same people when nothing changed, so nothing is drawn again', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://family.supabase.co')
    vi.stubEnv('VITE_SUPABASE_KEY', 'key')
    let rows = [{ id: 'ana', name: 'Ana', thumb: 'ana/thumb.webp', gallery: [{ src: 'ana/p.webp', thumb: 'ana/s.webp' }] }]
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(rows))),
    )
    const store = createStore()

    const first = await store.load()
    const photos = 'https://family.supabase.co/storage/v1/object/public/photos/'
    expect(first[0]).toMatchObject({
      thumb: `${photos}ana/thumb.webp`,
      gallery: [{ src: `${photos}ana/p.webp`, thumb: `${photos}ana/s.webp` }],
    })
    expect(await store.load()).toBe(first)

    rows = [{ ...rows[0], name: 'Ana Maria' }]
    const changed = await store.load()
    expect(changed).not.toBe(first)
    expect(changed[0].name).toBe('Ana Maria')
  })

  it('names a picture after what it is: WebP, or JPEG from a browser that cannot write WebP', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://family.supabase.co')
    vi.stubEnv('VITE_SUPABASE_KEY', 'key')
    const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetch)
    const store = createStore()

    const webp = await store.uploadImage('ana', 'photo', new Blob(['x'], { type: 'image/webp' }))
    const jpeg = await store.uploadImage('ana', 'photo', new Blob(['x'], { type: 'image/jpeg' }))
    expect(webp).toMatch(/\/photos\/ana\/photo-\w+\.webp$/)
    expect(jpeg).toMatch(/\/photos\/ana\/photo-\w+\.jpg$/)
    const [, init] = fetch.mock.calls[1]
    expect(new Headers(init?.headers).get('Content-Type')).toBe('image/jpeg')
  })
})
