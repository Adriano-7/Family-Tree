/**
 * Loads pictures in the order last asked for, and keeps them decoded for the whole visit. Asked
 * for all at once, a hundred pictures share the connection and arrive late together; here the first
 * few come a few at a time, so they arrive first, and then the rest are asked for together.
 */

/** A decoded picture: an `ImageBitmap` (decoded off the main thread, stored upright), or an image element where that fails. */
export type Picture = ImageBitmap | HTMLImageElement

/** How many pictures of each new order come first, and how many of them at once. */
const FIRST = 12
const FIRST_AT_ONCE = 6

const loaded = new Map<string, Picture>()
const failed = new Set<string>()
/** Being downloaded or decoded. */
const loading = new Set<string>()
let downloading = 0
/** Downloads finished since the last `prioritise`. */
let arrived = 0
/** What to load next, first things first. */
let queue: string[] = []
const listeners = new Map<string, Set<() => void>>()

const settled = (url: string) => loaded.has(url) || failed.has(url) || loading.has(url)

/**
 * Loads these pictures in this order, ahead of anything asked for before. Pictures asked for
 * before and not listed here stay in the queue, after these.
 */
export function prioritise(urls: string[]) {
  const first = new Set(urls)
  queue = [...first, ...queue.filter((url) => !first.has(url))].filter((url) => !settled(url))
  arrived = 0
  pump()
}

/** The picture, once it has loaded. */
export const pictureOf = (url: string): Picture | undefined => loaded.get(url)

/** Calls `onLoad` when the picture has loaded; it is queued, last, if nobody asked for it yet. */
export function subscribe(url: string, onLoad: () => void): () => void {
  let set = listeners.get(url)
  if (!set) listeners.set(url, (set = new Set()))
  set.add(onLoad)
  if (!settled(url) && !queue.includes(url)) {
    queue.push(url)
    pump()
  }
  return () => void set.delete(onLoad)
}

function pump() {
  const limit = arrived < FIRST ? FIRST_AT_ONCE : Infinity
  while (downloading < limit && queue.length) {
    const url = queue.shift()!
    if (settled(url)) continue
    loading.add(url)
    downloading++
    download(url)
      // The next one starts as soon as this one is here: decoding takes no connection.
      .finally(() => {
        downloading--
        arrived++
        pump()
      })
      .then(decode)
      .then(
        (picture) => {
          loaded.set(url, picture)
          for (const onLoad of listeners.get(url) ?? []) onLoad()
        },
        // Left out: whoever shows it keeps showing what they had (initials, for a face).
        () => failed.add(url),
      )
      .finally(() => loading.delete(url))
  }
}

async function download(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.blob()
}

async function decode(blob: Blob): Promise<Picture> {
  try {
    return await createImageBitmap(blob)
  } catch {
    // Not available, or not for this kind of picture: the browser's usual way.
    const image = new Image()
    image.src = URL.createObjectURL(blob)
    try {
      await image.decode()
    } finally {
      URL.revokeObjectURL(image.src)
    }
    return image
  }
}
