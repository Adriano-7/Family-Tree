// Gives every photo in the online galleries that has none a small copy (600 px, as
// IMAGE_SIZES.photoThumb in src/data/images.ts) for the grid of photos in the person panel; the
// full photo stays for the lightbox. A photo no bigger than that needs none (needsSmallCopy). Photos saved since the site makes small copies already have
// one; run this for the older ones (and again if an old open copy of the site saved some without).
//
//   npm run add-gallery-thumbs                 changes nothing: makes the copies in backups/gallery-thumbs-<date>/,
//                                              with people.json as the records would become
//   npm run add-gallery-thumbs -- --upload     uploads the copies and adds them to the records
//
// The full photos are read from the newest backups/photos-<date>/ folder when they are there, and
// downloaded otherwise.
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { connect } from './supabase.mjs'

const upload = process.argv.includes('--upload')
const { url, request } = connect()
const bucket = `${url}/storage/v1/object/public/photos/`
/** The database keeps short paths (maria/photo-….webp); older records may have complete addresses. */
const toPath = (address) => (address.startsWith(bucket) ? address.slice(bucket.length) : address)

const backups = path.resolve('backups')
const photosFolder = (await fs.readdir(backups).catch(() => []))
  .filter((name) => /^photos-\d{4}-\d{2}-\d{2}$/.test(name))
  .sort()
  .at(-1)
const outDir = path.join(backups, `gallery-thumbs-${new Date().toISOString().slice(0, 10)}`)

/** The full photo: from the backup when it is there, otherwise from the site. */
async function original(src) {
  const local = toPath(src)
  if (photosFolder && !/^https?:/.test(local)) {
    const file = await fs.readFile(path.join(backups, photosFolder, local)).catch(() => null)
    if (file) return file
  }
  const response = await fetch(/^https?:/.test(local) ? local : bucket + local)
  if (!response.ok) throw new Error(`${response.status} for ${src}`)
  return Buffer.from(await response.arrayBuffer())
}

const smallCopy = (image) =>
  sharp(image).rotate().resize(600, 600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()

const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const people = await (await request('/rest/v1/people?select=*&order=id')).json()
const needsCopy = (g) => !g.thumb && (g.width > 600 || g.height > 600)
const todo = people.filter((p) => p.gallery.some(needsCopy))
const count = todo.reduce((n, p) => n + p.gallery.filter(needsCopy).length, 0)
console.log(`${count} photo${count === 1 ? '' : 's'} of ${todo.length} people without a small copy.`)
if (!count) process.exit(0)
if (!upload) console.log(`Nothing is changed online: the copies go to ${path.relative(process.cwd(), outDir)}/.`)

let fullBytes = 0
let smallBytes = 0
for (const person of todo) {
  /** The small copy of each photo, by the photo's address. */
  const made = new Map()
  for (const photo of person.gallery.filter(needsCopy)) {
    const full = await original(photo.src)
    const small = await smallCopy(full)
    const remote = `${person.id}/photoThumb-${unique()}.webp`
    if (upload) {
      await request(`/storage/v1/object/photos/${remote}`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'max-age=31536000', 'x-upsert': 'false' },
        body: small,
      })
    } else {
      await fs.mkdir(path.join(outDir, person.id), { recursive: true })
      await fs.writeFile(path.join(outDir, remote), small)
    }
    made.set(photo.src, remote)
    fullBytes += full.length
    smallBytes += small.length
    console.log(`  ${toPath(photo.src)}: ${Math.round(full.length / 1024)} kB -> ${Math.round(small.length / 1024)} kB`)
  }

  const withCopies = (gallery) => gallery.map((g) => (!g.thumb && made.has(g.src) ? { ...g, thumb: made.get(g.src) } : g))
  if (upload) {
    // Read again just before writing: a change somebody made meanwhile is kept, and only the photos
    // still in the gallery get their copy.
    const id = encodeURIComponent(person.id)
    const [now] = await (await request(`/rest/v1/people?select=gallery&id=eq.${id}`)).json()
    if (!now) continue
    await request(`/rest/v1/people?id=eq.${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ gallery: withCopies(now.gallery) }),
    })
  } else person.gallery = withCopies(person.gallery)
}

if (!upload) await fs.writeFile(path.join(outDir, 'people.json'), JSON.stringify(people, null, 1) + '\n')
console.log(
  `${upload ? 'Added' : 'Made'} ${count} small copies: ${Math.round(smallBytes / 1024)} kB, for ${Math.round(fullBytes / 1024)} kB of photos.`,
)
