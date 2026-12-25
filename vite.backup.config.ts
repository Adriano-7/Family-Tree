import fs from 'node:fs'
import path from 'node:path'
import type { Connect, Plugin } from 'vite'
import { mergeConfig } from 'vite'
import site from './vite.config'

/**
 * The site on the newest backup, to try changes on the real family and photos without ever
 * touching the shared database: `npm run dev:backup` and `npm run preview:backup`.
 *
 * It reads backups/people-<date>.json (saved by `npm run backup`) and the newest
 * backups/photos-<date>/ folder (the photo bucket, one folder a person). Without a photos folder
 * the people show their initials. Edits stay in the browser, as in any trial.
 */
const dir = path.resolve('backups')
const newest = (pattern: RegExp) =>
  (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .filter((name) => pattern.test(name))
    .sort()
    .at(-1)

const people = newest(/^people-\d{4}-\d{2}-\d{2}\.json$/)
if (!people) throw new Error('No backup of the people: run `npm run backup` first (it saves backups/people-<date>.json).')
const photos = newest(/^photos-\d{4}-\d{2}-\d{2}$/)
if (!photos) console.warn('No backups/photos-<date>/ folder: the people are shown with their initials.')

// Trial mode, whatever .env.local or the shell say: no database address and key, no analytics.
for (const key of Object.keys(process.env)) if (key.startsWith('VITE_')) delete process.env[key]

/** What the photos are saved as: WebP, or JPEG when they were added from a browser that cannot write WebP (Safari). */
const PHOTO_TYPES: Record<string, string> = { '.webp': 'image/webp', '.jpg': 'image/jpeg' }

/** Serves the backed-up photos from the root of the site, where the paths in the backup point (maria/thumb-….webp). */
function backupPhotos(root: string): Plugin {
  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const file = path.join(root, decodeURIComponent((req.url ?? '').split('?')[0]))
    const type = PHOTO_TYPES[path.extname(file)]
    if (!file.startsWith(root + path.sep) || !type || !fs.existsSync(file)) return next()
    // Like the photo bucket: every upload has a new name, so it can be kept for good.
    res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', 'public, max-age=31536000')
    fs.createReadStream(file).pipe(res)
  }
  return {
    name: 'backup-photos',
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  }
}

export default mergeConfig(site, {
  envDir: false,
  plugins: photos ? [backupPhotos(path.join(dir, photos))] : [],
  resolve: { alias: [{ find: /^.*\/generated\/people\.json$/, replacement: path.join(dir, people) }] },
  build: { outDir: 'dist-backup', emptyOutDir: true },
  // Ports of their own: trial edits are kept per address, so these never mix with `npm run dev`'s.
  server: { port: 5174 },
  preview: { port: 4174 },
})
