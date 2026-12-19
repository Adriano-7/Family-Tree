import { useEffect, useState } from 'react'
import { INITIALS_FONT, LABEL_FONT } from './textures'

/** How long to wait for the fonts at most: after that the names are painted in the fallback font. */
const PATIENCE_MS = 2000

/** Names are painted onto the stars, so the drawing waits (briefly) for the fonts they use. */
export function useFontsReady(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const done = () => setReady(true)
    const timeout = setTimeout(done, PATIENCE_MS)
    Promise.all([document.fonts.load(LABEL_FONT), document.fonts.load(INITIALS_FONT)])
      .catch(() => undefined)
      .then(done)
    return () => clearTimeout(timeout)
  }, [])
  return ready
}
