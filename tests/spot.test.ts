import { describe, expect, it } from 'vitest'
import { moveSpot, resizeSpot, scaleSpot, sideOf, squareAt, usualSide } from '../src/ui/photo/spot'

// A landscape photo: a square on screen is narrower, as a fraction, across than down.
const size = { width: 1600, height: 1000 }
const px = (spot: { x: number; y: number; w: number; h: number }) => ({
  x: Math.round(spot.x * size.width),
  y: Math.round(spot.y * size.height),
  w: Math.round(spot.w * size.width),
  h: Math.round(spot.h * size.height),
})

describe('the square around a face', () => {
  it('is drawn square, centred on a tap, and kept inside the photo', () => {
    expect(px(squareAt(0.5, 0.5, 200, size))).toEqual({ x: 700, y: 400, w: 200, h: 200 })
    expect(px(squareAt(0.99, 0.01, 200, size))).toEqual({ x: 1400, y: 0, w: 200, h: 200 })
    // Never smaller than 4% of the shorter side, never bigger than the photo.
    expect(px(squareAt(0.5, 0.5, 5, size)).w).toBe(40)
    expect(px(squareAt(0.5, 0.5, 5000, size))).toEqual({ x: 300, y: 0, w: 1000, h: 1000 })
  })

  it('moves, and stops at the edges', () => {
    const spot = squareAt(0.5, 0.5, 200, size)
    expect(px(moveSpot(spot, 0.1, 0))).toMatchObject({ x: 860, y: 400 })
    expect(px(moveSpot(spot, -1, 1))).toMatchObject({ x: 0, y: 800 })
  })

  it('grows from any corner, the opposite one staying put, and stays square', () => {
    const spot = squareAt(0.5, 0.5, 200, size)
    // Dragging the bottom-right corner 50 pixels right and 20 down: it follows the bigger move.
    expect(px(resizeSpot(spot, 'se', 50 / 1600, 20 / 1000, size))).toEqual({ x: 700, y: 400, w: 250, h: 250 })
    expect(px(resizeSpot(spot, 'nw', -50 / 1600, 0, size))).toEqual({ x: 650, y: 350, w: 250, h: 250 })
    expect(px(resizeSpot(spot, 'ne', 0, -30 / 1000, size))).toEqual({ x: 700, y: 370, w: 230, h: 230 })
    expect(px(resizeSpot(spot, 'sw', 100 / 1600, 0, size))).toEqual({ x: 800, y: 400, w: 100, h: 100 })
  })

  it('shrinks no further than the smallest square, and grows no further than the edge', () => {
    const spot = squareAt(0.5, 0.5, 200, size)
    expect(px(resizeSpot(spot, 'se', -1, -1, size)).w).toBe(40)
    // From its top-left corner at y = 400 there are 600 pixels of room downwards.
    expect(px(resizeSpot(spot, 'se', 1, 1, size))).toEqual({ x: 700, y: 400, w: 600, h: 600 })
  })

  it('grows and shrinks about its centre with the keyboard', () => {
    const spot = squareAt(0.5, 0.5, 200, size)
    expect(px(scaleSpot(spot, 1.5, size))).toEqual({ x: 650, y: 350, w: 300, h: 300 })
    expect(sideOf(scaleSpot(spot, 0.5, size), size)).toBeCloseTo(100)
  })

  it('starts a square drawn by hand at the size of the faces found', () => {
    const faces = [100, 300, 120].map((side) => squareAt(0.5, 0.5, side, size))
    expect(usualSide(faces, size)).toBeCloseTo(120)
    expect(usualSide([], size)).toBeCloseTo(180)
  })
})
