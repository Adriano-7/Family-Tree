import { TreeError } from './errors'

/** A photo no bigger than its small copy would be needs none: the grid of photos shows the photo itself. */
export const needsSmallCopy = ({ width, height }: { width: number; height: number }) =>
  width > IMAGE_SIZES.photoThumb.width || height > IMAGE_SIZES.photoThumb.height

export interface PreparedImage {
  blob: Blob
  width: number
  height: number
}

/** The sizes pictures are stored at. `cover` crops to exactly that size; otherwise the picture fits inside it. */
export const IMAGE_SIZES = {
  thumb: { width: 256, height: 256, cover: true },
  portrait: { width: 900, height: 1100, cover: false },
  photo: { width: 1600, height: 1600, cover: false },
  /** A photo's small copy, for the grid in the person panel (the full photo is for the lightbox). */
  photoThumb: { width: 600, height: 600, cover: false },
} as const

/**
 * Shrinks a picture in the browser before it is stored, so a 10 MB phone photo becomes a couple
 * of hundred kB. Throws a `TreeError` when the file is not a picture the browser can read.
 */
export async function prepareImage(file: Blob, size: (typeof IMAGE_SIZES)[keyof typeof IMAGE_SIZES]): Promise<PreparedImage> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (error) {
    throw new TreeError('unreadable-image', String(error))
  }
  const { cover } = size
  const scale = cover
    ? Math.max(size.width / bitmap.width, size.height / bitmap.height)
    : Math.min(1, size.width / bitmap.width, size.height / bitmap.height)
  const width = cover ? size.width : Math.round(bitmap.width * scale)
  const height = cover ? size.height : Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const [drawnWidth, drawnHeight] = [bitmap.width * scale, bitmap.height * scale]
  // When cropping, keep the upper part: faces are rarely at the bottom.
  const top = cover ? (height - drawnHeight) * 0.25 : 0
  canvas.getContext('2d')!.drawImage(bitmap, (width - drawnWidth) / 2, top, drawnWidth, drawnHeight)
  bitmap.close()
  const blob = await encode(canvas)
  if (!blob) throw new TreeError('unreadable-image', 'the canvas could not be encoded')
  return { blob, width, height }
}

/**
 * Whether this browser writes WebP. Safari does not: asked for it, it hands back a PNG, many times
 * larger (a photo can outgrow what the photo store takes), so it is asked for a JPEG instead.
 */
let writesWebp = true

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

/** The picture as WebP, or else as JPEG (where see-through parts turn black, like the sky). */
async function encode(canvas: HTMLCanvasElement): Promise<Blob | null> {
  if (writesWebp) {
    const webp = await toBlob(canvas, 'image/webp', 0.84)
    if (webp?.type === 'image/webp') return webp
    writesWebp = false
  }
  return toBlob(canvas, 'image/jpeg', 0.86)
}

/** The picture as a `data:` address, to keep it inside a text record (trial mode). */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => resolve(String(reader.result)))
    reader.addEventListener('error', () => reject(reader.error))
    reader.readAsDataURL(blob)
  })
}
