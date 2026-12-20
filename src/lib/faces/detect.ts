/**
 * Finds the faces in a photo, in the browser: the photo is not sent anywhere. Uses MediaPipe's
 * BlazeFace detector, which is downloaded the first time it is needed (about 4 MB, then kept).
 */
import type { FaceDetector } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import modelAssetPath from './blaze-face-short-range.tflite?url'
import { cutOff, type Found, mergeBoxes, squareAround, tilesFor } from './boxes'

/** A square around a face, in fractions (0–1) of the photo's width and height. */
export interface FaceBox {
  x: number
  y: number
  w: number
  h: number
}

/** The detector sees 128 pixels a side: a bigger piece only costs time to copy. */
const PIECE = 384
/** How sure the detector must be. Small pieces of a busy photo fool it more often than the whole. */
const SURE = { whole: 0.5, piece: 0.62 }

let detector: Promise<FaceDetector> | null = null

function loadDetector(): Promise<FaceDetector> {
  if (!detector) {
    detector = import('@mediapipe/tasks-vision').then(({ FaceDetector }) =>
      FaceDetector.createFromOptions(
        { wasmLoaderPath, wasmBinaryPath },
        { baseOptions: { modelAssetPath, delegate: 'CPU' }, runningMode: 'IMAGE', minDetectionConfidence: SURE.whole },
      ),
    )
    // A failed download is tried again the next time.
    detector.catch(() => (detector = null))
  }
  return detector
}

const found = new Map<string, Promise<FaceBox[]>>()

/** The faces in the photo at this address, left to right. Each photo is only looked at once a visit. */
export function findFaces(src: string): Promise<FaceBox[]> {
  let faces = found.get(src)
  if (!faces) {
    faces = look(src)
    found.set(src, faces)
    faces.catch(() => found.delete(src))
  }
  return faces
}

async function look(src: string): Promise<FaceBox[]> {
  // The pixels come from a download of their own: those of an <img> from another address (the
  // photo store) cannot be read.
  const [face, blob] = await Promise.all([
    loadDetector(),
    fetch(src).then((response) => {
      if (!response.ok) throw new Error(`${response.status} for ${src}`)
      return response.blob()
    }),
  ])
  const photo = await createImageBitmap(blob)
  const { width, height } = photo
  const boxes: Found[] = []
  try {
    for (const tile of tilesFor(width, height)) {
      const whole = tile.w === width && tile.h === height
      const scale = Math.min(1, PIECE / Math.max(tile.w, tile.h))
      // One piece at a time, on purpose: the page keeps moving in between.
      // oxlint-disable-next-line no-await-in-loop
      const piece = await createImageBitmap(photo, tile.x, tile.y, tile.w, tile.h, {
        resizeWidth: Math.round(tile.w * scale),
        resizeHeight: Math.round(tile.h * scale),
        resizeQuality: 'high',
      })
      const { detections } = face.detect(piece)
      piece.close()
      for (const { boundingBox: b, categories } of detections) {
        const score = categories[0]?.score ?? 0
        if (!b || score < (whole ? SURE.whole : SURE.piece)) continue
        const box = {
          x: tile.x + b.originX / scale,
          y: tile.y + b.originY / scale,
          w: b.width / scale,
          h: b.height / scale,
          score,
        }
        if (!cutOff(box, tile, width, height)) boxes.push(box)
      }
      // Lets the page breathe between pieces, so whatever moves on it keeps moving smoothly.
      // oxlint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve))
    }
  } finally {
    photo.close()
  }
  return mergeBoxes(boxes)
    .map((box) => squareAround(box, width, height))
    .map((r) => ({ x: r.x / width, y: r.y / height, w: r.w / width, h: r.h / height }))
    .sort((a, b) => a.x - b.x)
}
