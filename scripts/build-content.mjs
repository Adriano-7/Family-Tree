// Turns content/people/*.md and content/photos/<id>/* into
// src/generated/people.json and optimised images in public/photos.
import fs from 'node:fs/promises'
import path from 'node:path'
import matter from 'gray-matter'
import sharp from 'sharp'

const contentDir = path.resolve(process.env.CONTENT_DIR ?? 'content')
const outJson = path.resolve(process.env.CONTENT_OUT_JSON ?? 'src/generated/people.json')
const outPhotos = path.resolve(process.env.CONTENT_OUT_PHOTOS ?? 'public/photos')
const peopleDir = path.join(contentDir, 'people')
const photosDir = path.join(contentDir, 'photos')

/** 1938, 1938-04 or 1938-04-12: the same rule as DATE_PATTERN in src/data/person.ts. */
const DATE_PATTERN = /^\d{4}(-\d{2}(-\d{2})?)?$/
/** A person's file name, which is also their id: maria-silva.md. */
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const LINK_FIELDS = ['parents', 'spouses', 'separated', 'godparents']
/** The names the portrait is saved under, next to the gallery photos. */
const PORTRAIT_FILES = { thumb: '_thumb.webp', portrait: '_portrait.webp' }
/** Where the small copies of the gallery photos go (IMAGE_SIZES.photoThumb in src/data/images.ts): a folder of their own, so no name can clash. */
const SMALL_DIR = 'small'

const errors = []
const fail = (file, message) => errors.push(`${file}: ${message}`)

async function main() {
  if (!(await exists(peopleDir))) {
    // Fine when the family tree lives in the online database: the site then starts from nothing here.
    console.log(`content: no people folder at ${peopleDir}, writing an empty list`)
    await writeJson([])
    return
  }

  const records = await readPeople()
  checkLinks(records)
  const produced = new Set()
  const people = []
  for (const record of records) people.push(await withPhotos(record, produced))

  if (errors.length) {
    console.error(`\nThe family content has ${errors.length} problem${errors.length > 1 ? 's' : ''}:\n`)
    for (const e of errors) console.error(`  - ${e}`)
    console.error('')
    process.exitCode = 1
    return
  }

  // Images of people or photos that no longer exist are removed, so they are not published.
  await prune(outPhotos, produced)
  await writeJson(people)
  console.log(`content: ${people.length} people, ${produced.size} images`)
}

// ---- reading -----------------------------------------------------------------------

async function readPeople() {
  const files = (await fs.readdir(peopleDir)).filter((f) => f.endsWith('.md')).sort()
  const records = []
  for (const file of files) {
    const record = await readPerson(file)
    if (record) records.push(record)
  }
  return records
}

async function readPerson(file) {
  const id = file.slice(0, -3)
  const label = `content/people/${file}`
  if (!ID_PATTERN.test(id)) {
    fail(label, 'file name may only use lowercase letters, numbers and hyphens (e.g. maria-silva.md)')
    return null
  }
  let parsed
  try {
    parsed = matter(await fs.readFile(path.join(peopleDir, file), 'utf8'))
  } catch (e) {
    fail(label, `could not read the header between the --- lines (${e.reason ?? e.message})`)
    return null
  }
  const d = parsed.data
  if (typeof d.name !== 'string' || !d.name.trim()) {
    fail(label, '"name" is required')
    return null
  }
  return {
    id,
    label,
    name: d.name.trim(),
    nickname: text(d.nickname),
    born: date(d.born, 'born', label),
    died: date(d.died, 'died', label),
    birthplace: text(d.birthplace),
    parents: idList(d.parents, 'parents', label),
    spouses: idList(d.spouses, 'spouses', label),
    separated: idList(d.separated, 'separated', label),
    godparents: idList(d.godparents, 'godparents', label),
    families: nameList(d.families, 'families', label),
    portrait: d.portrait ? String(d.portrait) : null,
    gallery: galleryList(d.gallery, label),
    bio: parsed.content.trim(),
  }
}

/** Optional text: null when missing or blank. */
const text = (value) => (value == null ? null : String(value).trim() || null)

function date(value, field, file) {
  if (value == null || value === '') return null
  // YAML reads 1938-04-12 as a date.
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  const s = String(value).trim()
  if (DATE_PATTERN.test(s)) return s
  fail(file, `"${field}" should look like 1938, 1938-04 or 1938-04-12 (found "${s}")`)
  return null
}

const asList = (value) => (value == null ? [] : Array.isArray(value) ? value : [value])

/** Other people, by their file name (with or without .md). */
function idList(value, field, file) {
  const out = []
  for (const v of asList(value)) {
    if (typeof v !== 'string' || !v.trim()) fail(file, `"${field}" must be a list of person file names`)
    else out.push(v.trim().replace(/\.md$/, ''))
  }
  return [...new Set(out)]
}

/** The family sides that start with this person, e.g. `families: [Machado]`. */
function nameList(value, field, file) {
  const out = []
  for (const v of asList(value)) {
    if (typeof v !== 'string' || !v.trim()) fail(file, `"${field}" must be a list of family names`)
    else out.push(v.trim())
  }
  return [...new Set(out)]
}

/** Each photo is a file name, or { file, caption, with }. */
function galleryList(value, file) {
  const out = []
  for (const g of asList(value)) {
    if (typeof g === 'string') out.push({ file: g, caption: '' })
    else if (g && typeof g.file === 'string')
      out.push({ file: g.file, caption: String(g.caption ?? ''), with: idList(g.with, 'gallery with', file) })
    else fail(file, 'each gallery entry needs a "file"')
  }
  return out
}

// ---- checking ----------------------------------------------------------------------

function checkLinks(records) {
  const byId = new Map(records.map((p) => [p.id, p]))
  for (const p of records) {
    // Other people tagged in a photo must exist too.
    for (const g of p.gallery)
      for (const other of g.with ?? [])
        if (!byId.has(other)) fail(p.label, `a photo's "with" mentions "${other}", but content/people/${other}.md does not exist`)
    for (const field of LINK_FIELDS) {
      for (const other of p[field]) {
        if (other === p.id) fail(p.label, `lists themselves in "${field}"`)
        else if (!byId.has(other)) fail(p.label, `"${field}" mentions "${other}", but content/people/${other}.md does not exist`)
      }
    }
  }

  // A person must not be their own ancestor.
  const state = new Map() // id -> 1 visiting, 2 done
  const visit = (id, trail) => {
    if (state.get(id) === 2) return
    if (state.get(id) === 1) {
      const loop = [...trail.slice(trail.indexOf(id)), id].join(' -> ')
      fail(byId.get(id).label, `is their own ancestor (${loop})`)
      return
    }
    state.set(id, 1)
    for (const parent of byId.get(id).parents) if (byId.has(parent)) visit(parent, [...trail, id])
    state.set(id, 2)
  }
  for (const p of records) visit(p.id, [])
}

// ---- photos ------------------------------------------------------------------------

/** The person as the site reads them, with their photos made into web images. */
async function withPhotos(record, produced) {
  const { label, portrait, gallery, bio, ...fields } = record
  const person = { ...fields, thumb: null, portrait: null, gallery: [], bio }

  const srcOf = (file) => path.join(photosDir, record.id, file)
  const render = (file, name, pipeline) => {
    const dest = path.join(outPhotos, record.id, name)
    produced.add(dest)
    return renderImage(srcOf(file), dest, pipeline)
  }
  const missing = (file) => fail(label, `photo "${file}" was not found in content/photos/${record.id}/`)

  try {
    if (portrait) {
      if (!(await exists(srcOf(portrait)))) missing(portrait)
      else {
        await render(portrait, PORTRAIT_FILES.thumb, (img) => img.resize(256, 256, { fit: 'cover', position: 'attention' }))
        await render(portrait, PORTRAIT_FILES.portrait, (img) =>
          img.resize(900, 1100, { fit: 'inside', withoutEnlargement: true }),
        )
        person.thumb = `photos/${record.id}/${PORTRAIT_FILES.thumb}`
        person.portrait = `photos/${record.id}/${PORTRAIT_FILES.portrait}`
      }
    }

    // Each photo is saved as <its name>.webp: two that would share a name are reported, not lost.
    const savedAs = new Map(Object.values(PORTRAIT_FILES).map((name) => [name, null]))
    for (const g of gallery) {
      const name = `${stem(g.file)}.webp`
      if (savedAs.has(name)) {
        const other = savedAs.get(name)
        fail(
          label,
          other === null
            ? `photo "${g.file}" has a name kept for the portrait: rename it`
            : other === g.file
              ? `photo "${g.file}" is in the gallery twice`
              : `photos "${other}" and "${g.file}" would both be saved as ${name}: rename one of them`,
        )
        continue
      }
      savedAs.set(name, g.file)
      if (!(await exists(srcOf(g.file)))) {
        missing(g.file)
        continue
      }
      const size = await render(g.file, name, (img) => img.resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }))
      // A photo no bigger than its small copy would be needs none (needsSmallCopy in src/data/images.ts).
      const small = size.width > 600 || size.height > 600
      if (small) await render(g.file, `${SMALL_DIR}/${name}`, (img) => img.resize(600, 600, { fit: 'inside' }))
      person.gallery.push({
        src: `photos/${record.id}/${name}`,
        ...(small ? { thumb: `photos/${record.id}/${SMALL_DIR}/${name}` } : {}),
        caption: g.caption,
        ...size,
        ...(g.with?.length ? { with: g.with } : {}),
      })
    }
  } catch (e) {
    fail(label, `a photo could not be processed (${e.message})`)
  }
  return person
}

const stem = (file) => path.basename(file, path.extname(file)).replace(/[^a-zA-Z0-9_-]+/g, '-')

/** Makes the web image, unless it is newer than its source already. Returns its size. */
async function renderImage(src, dest, pipeline) {
  const [s, d] = await Promise.all([fs.stat(src), fs.stat(dest).catch(() => null)])
  if (!d || d.mtimeMs < s.mtimeMs) {
    await fs.mkdir(path.dirname(dest), { recursive: true })
    await pipeline(sharp(src).rotate()).webp({ quality: 82 }).toFile(dest)
  }
  const meta = await sharp(dest).metadata()
  return { width: meta.width, height: meta.height }
}

// ---- writing -----------------------------------------------------------------------

async function prune(dir, keep) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await prune(full, keep)
      if ((await fs.readdir(full)).length === 0) await fs.rmdir(full)
    } else if (!keep.has(full)) await fs.rm(full)
  }
}

async function writeJson(people) {
  await fs.mkdir(path.dirname(outJson), { recursive: true })
  await fs.writeFile(outJson, JSON.stringify(people, null, 1) + '\n')
}

const exists = (p) =>
  fs.access(p).then(
    () => true,
    () => false,
  )

await main()
