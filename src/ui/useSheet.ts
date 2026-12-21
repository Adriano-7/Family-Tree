import { type RefObject, useCallback, useEffect, useEffectEvent, useLayoutEffect } from 'react'

/** On a narrow screen a person opens in a sheet over this much of the tree, and can be pulled up to all of it. */
export const SHEET = 0.52
/** Let go of below this much of its resting height, the sheet goes away; above it, it comes back up. */
const DISMISS = 0.6
/** Once the scrolling has been still for this long, the sheet has come to rest. */
const STILL_MS = 120

const behavior = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')

/**
 * Makes a panel a sheet that is pulled up and down with the browser's own scrolling: the panel is a
 * see-through box that scrolls, with an empty screen's height above the sheet itself (see
 * `.sheet-space`). Scrolled to the top, the sheet is out of sight below; that closes it.
 *
 * @param key changes when somebody else is shown: the sheet goes back to its resting height
 * @returns `toggle` pulls the sheet all the way up, or back down
 */
export function useSheet(panel: RefObject<HTMLElement | null>, enabled: boolean, key: string, onClose: () => void) {
  const close = useEffectEvent(onClose)

  // Before anything is painted, so it never shows in the wrong place.
  useLayoutEffect(
    () => {
      const p = panel.current
      if (p) p.scrollTo(0, enabled ? p.clientHeight * SHEET : 0)
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- runs again for every newly opened person
    [panel, enabled, key],
  )

  useEffect(() => {
    const p = panel.current
    if (!p || !enabled) return
    let timer = 0
    let touching = false
    let height = p.clientHeight
    const settle = () => {
      if (touching) return
      const rest = p.clientHeight * SHEET
      if (p.scrollTop <= 1) close()
      else if (p.scrollTop < rest - 1) p.scrollTo({ top: p.scrollTop < rest * DISMISS ? 0 : rest, behavior: behavior() })
    }
    const wait = () => {
      clearTimeout(timer)
      timer = window.setTimeout(settle, STILL_MS)
    }
    const onTouch = (e: TouchEvent) => {
      touching = e.touches.length > 0
      wait()
    }
    // Turning the phone, or its keyboard opening, changes the height: a sheet at rest stays at rest.
    const resized = new ResizeObserver(() => {
      if (p.clientHeight === height) return
      if (Math.abs(p.scrollTop - height * SHEET) < 2) p.scrollTo(0, p.clientHeight * SHEET)
      height = p.clientHeight
    })
    resized.observe(p)
    p.addEventListener('scroll', wait, { passive: true })
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) p.addEventListener(type, onTouch, { passive: true })
    return () => {
      clearTimeout(timer)
      resized.disconnect()
      p.removeEventListener('scroll', wait)
      for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) p.removeEventListener(type, onTouch)
    }
  }, [panel, enabled])

  return useCallback(() => {
    const p = panel.current
    if (!p) return
    const rest = p.clientHeight * SHEET
    p.scrollTo({ top: p.scrollTop > rest + 1 ? rest : p.clientHeight, behavior: behavior() })
  }, [panel])
}
