import { describe, expect, it } from 'vitest'
import { swipeOutcome } from '../src/ui/useSwipe'

describe('a swipe let go', () => {
  const width = 400

  it('brings the next photo when pulled to the left far enough, and the previous one to the right', () => {
    expect(swipeOutcome(-120, 0, width)).toBe(1)
    expect(swipeOutcome(120, 0, width)).toBe(-1)
  })

  it('goes back when it was short and slow', () => {
    expect(swipeOutcome(-80, -0.1, width)).toBe(0)
    expect(swipeOutcome(60, 0.2, width)).toBe(0)
  })

  it('takes a quick flick for enough, however short, once it has gone a little way', () => {
    expect(swipeOutcome(-40, -0.8, width)).toBe(1)
    expect(swipeOutcome(40, 0.8, width)).toBe(-1)
    expect(swipeOutcome(-15, -0.8, width)).toBe(0)
  })

  it('goes back when the finger turned round at the end', () => {
    expect(swipeOutcome(-60, 0.8, width)).toBe(0)
  })
})
