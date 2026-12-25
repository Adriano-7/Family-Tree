import { type RefObject, useEffect, useEffectEvent } from 'react'
import { flushSync } from 'react-dom'

/** How far a photo is pulled, as a part of the screen's width, for the next one to come. */
const FAR_ENOUGH = 0.25
/** A flick at least this fast (pixels a millisecond) brings the next one, however short... */
const FLICK = 0.4
/** ...once it has gone this far. */
const FLICK_LEAST = 30
/** How far a finger moves before it is plain whether it goes sideways (a swipe) or not. */
const SLOP = 10
/** The speed is that of the last moment of the swipe, this long. */
const SPEED_OVER_MS = 100
/** How long the photo takes to slide out of the way, or to come back. Keep in step with the stylesheet. */
const OUT_MS = 150
const BACK_MS = 200

/**
 * Where a swipe that was let go leads: the next photo (1), the previous one (-1), or back to this one (0).
 *
 * @param dx how far the finger went, in pixels (to the left is less than 0)
 * @param speed how fast it was going at the end, in pixels a millisecond, the same way round
 * @param width the width of the screen
 */
export function swipeOutcome(dx: number, speed: number, width: number): 1 | -1 | 0 {
  const flicked = Math.abs(speed) >= FLICK && Math.abs(dx) >= FLICK_LEAST && Math.sign(speed) === Math.sign(dx)
  if (!flicked && Math.abs(dx) < width * FAR_ENOUGH) return 0
  return dx < 0 ? 1 : -1
}

/**
 * Swiping sideways on a touch screen, as in a phone's own gallery: the photo follows the finger and,
 * let go far enough or flicked, slides away while `onSwipe` brings the next (1) or the previous (-1)
 * one; otherwise it goes back. While a swipe lasts, `box` has `data-swipe` ("drag", "back" or "out")
 * and `--swipe`, how far the photo has gone, for the stylesheet to move it. Pinches, and the finger
 * on a page the visitor has magnified (to look around it), are left to the browser.
 */
export function useSwipe(box: RefObject<HTMLElement | null>, enabled: boolean, onSwipe: (by: 1 | -1) => void) {
  const swipe = useEffectEvent(onSwipe)

  useEffect(() => {
    const el = box.current
    if (!el || !enabled) return
    /** Where the finger came down, while it may yet swipe. */
    let start: { x: number; y: number } | null = null
    let sideways = false
    /** Where the finger has been lately, and when: for its speed. */
    let trail: { x: number; t: number }[] = []
    let timer = 0

    const show = (state: 'drag' | 'back' | 'out' | null, dx = 0) => {
      if (state) el.dataset.swipe = state
      else delete el.dataset.swipe
      el.style.setProperty('--swipe', `${dx}px`)
    }
    const goBack = () => {
      show('back')
      // Unless another swipe has begun meanwhile.
      timer = window.setTimeout(() => el.dataset.swipe === 'back' && show(null), BACK_MS)
    }
    /** A second finger (a pinch), or the browser taking the touch over: the photo goes back. */
    const stop = () => {
      if (start && sideways) goBack()
      start = null
    }

    const onStart = (e: TouchEvent) => {
      // Still sliding out: the next photo is on its way.
      if (el.dataset.swipe === 'out') return
      if (e.touches.length !== 1 || (window.visualViewport?.scale ?? 1) > 1.01) return stop()
      const { clientX: x, clientY: y } = e.touches[0]
      start = { x, y }
      sideways = false
      trail = [{ x, t: e.timeStamp }]
    }

    const onMove = (e: TouchEvent) => {
      if (!start) return
      if (e.touches.length !== 1) return stop()
      const { clientX: x, clientY: y } = e.touches[0]
      const [dx, dy] = [x - start.x, y - start.y]
      if (!sideways) {
        if (Math.hypot(dx, dy) < SLOP) return
        // Up or down: not a swipe, whatever it does next.
        if (Math.abs(dy) >= Math.abs(dx)) {
          start = null
          return
        }
        sideways = true
      }
      // Nor does the page move about meanwhile.
      if (e.cancelable) e.preventDefault()
      trail.push({ x, t: e.timeStamp })
      while (trail.length > 2 && e.timeStamp - trail[0].t > SPEED_OVER_MS) trail.shift()
      show('drag', dx)
    }

    const onEnd = (e: TouchEvent) => {
      if (!start) return
      const from = start
      start = null
      if (!sideways) return
      const x = e.changedTouches[0]?.clientX ?? trail[trail.length - 1].x
      const first = trail[0]
      const speed = e.timeStamp > first.t ? (x - first.x) / (e.timeStamp - first.t) : 0
      const by = swipeOutcome(x - from.x, speed, el.clientWidth)
      if (!by) return goBack()
      show('out', -by * el.clientWidth)
      timer = window.setTimeout(() => {
        // The next photo is in place before this one leaves its spot, so nothing flashes in between.
        flushSync(() => swipe(by))
        show(null)
      }, OUT_MS)
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', stop)
    return () => {
      clearTimeout(timer)
      show(null)
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', stop)
    }
  }, [box, enabled])
}
