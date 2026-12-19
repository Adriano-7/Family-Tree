import { asset } from './format'

/** Starts fetching a picture, so that it shows at once when it is needed. */
export function preload(path: string) {
  new Image().src = asset(path)
}
