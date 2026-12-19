import { useEffect } from 'react'

// The camera controls multiply the distance by 0.95^(-deltaY / 30) for a turn of the wheel (/ 10 on a Mac).
const IS_MAC = /Mac/.test(navigator.userAgent)
/** The wheel travel that changes the distance by a factor of e. */
const WHEEL_PER_E = -(IS_MAC ? 10 : 30) / Math.log(0.95)
/** A pinch arrives in much smaller steps, and should follow the fingers: about e^(deltaY / 100). */
const PINCH_BOOST = WHEEL_PER_E / 100
/** A wheel turned in lines rather than pixels (deltaMode 1): about this many pixels a line. */
const LINE_HEIGHT = 33

/**
 * A pinch on a trackpad would make the camera controls narrow the lens, and far too slowly. It is
 * handed back to them as a turn of the wheel of the same strength, so it moves the camera like one.
 * When the browser has magnified the page itself, pinches are left to it, so the visitor can get back out.
 */
export function useTrackpadZoom(canvas: HTMLCanvasElement) {
  useEffect(() => {
    let relaying = false
    const relay = (at: { clientX: number; clientY: number }, deltaY: number) => {
      relaying = true
      canvas.dispatchEvent(
        new WheelEvent('wheel', { deltaY, clientX: at.clientX, clientY: at.clientY, bubbles: true, cancelable: true }),
      )
      relaying = false
    }
    const pageZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01

    // Chrome, Firefox and Edge report a pinch as a wheel turned with Ctrl held. It is caught anywhere on
    // the page: over the controls the browser would otherwise magnify the page and push them off screen.
    const onWheel = (e: WheelEvent) => {
      if (relaying || !e.ctrlKey || pageZoomed()) return
      // A real wheel turned with Ctrl held comes in whole notches (or in lines): no boost for that,
      // and away from the tree it keeps its usual meaning of making the page bigger.
      const notches = e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL || (Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50)
      if (notches && e.target !== canvas) return
      e.preventDefault()
      e.stopImmediatePropagation()
      relay(e, notches ? e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT : 1) : e.deltaY * PINCH_BOOST)
    }

    // Safari on a Mac reports it as a gesture with a scale. (On a touch screen the fingers already zoom.)
    let lastScale = 1
    const onGestureStart = (e: Event) => {
      if (pageZoomed()) return
      e.preventDefault()
      lastScale = 1
    }
    const onGestureChange = (e: Event) => {
      if (pageZoomed()) return
      e.preventDefault()
      const gesture = e as Event & { scale: number; clientX: number; clientY: number }
      if (!(gesture.scale > 0)) return
      relay(gesture, -Math.log(gesture.scale / lastScale) * WHEEL_PER_E)
      lastScale = gesture.scale
    }

    window.addEventListener('wheel', onWheel, { capture: true, passive: false })
    const trackpad = navigator.maxTouchPoints === 0
    if (trackpad) {
      window.addEventListener('gesturestart', onGestureStart)
      window.addEventListener('gesturechange', onGestureChange)
    }
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('gesturestart', onGestureStart)
      window.removeEventListener('gesturechange', onGestureChange)
    }
  }, [canvas])
}
