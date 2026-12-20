import { describe, expect, it } from 'vitest'
import { cutOff, mergeBoxes, overlap, squareAround, tilesFor } from '../src/lib/faces/boxes'

describe('looking for faces piece by piece', () => {
  it('looks at the whole photo, then at overlapping squares that cover all of it', () => {
    const [width, height] = [1600, 1066]
    const tiles = tilesFor(width, height)
    expect(tiles[0]).toEqual({ x: 0, y: 0, w: width, h: height })
    for (const share of [0.6, 0.4, 0.27]) {
      const side = Math.round(height * share)
      const level = tiles.filter((t) => t.w === side)
      expect(level.length).toBeGreaterThan(1)
      // Every pixel is in one of them.
      for (const [x, y] of [
        [0, 0],
        [width - 1, height - 1],
        [width / 2, height / 3],
      ])
        expect(level.some((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h)).toBe(true)
      for (const t of level) expect(t.x + t.w <= width && t.y + t.h <= height).toBe(true)
    }
  })

  it('does not cut a small photo into pieces the detector cannot see', () => {
    expect(tilesFor(300, 200)).toHaveLength(1)
  })

  it('keeps one box a face: the surest of those that overlap, or that lie inside another', () => {
    const merged = mergeBoxes([
      { x: 0, y: 0, w: 100, h: 100, score: 0.7 },
      { x: 10, y: 5, w: 100, h: 100, score: 0.9 },
      { x: 30, y: 30, w: 40, h: 40, score: 0.95 },
      { x: 500, y: 0, w: 100, h: 100, score: 0.6 },
    ])
    expect(merged.map((b) => b.score)).toEqual([0.95, 0.6])
    expect(overlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 10, h: 10 })).toBe(0)
  })

  it('leaves out a face cut by the edge of a piece, but not by the edge of the photo', () => {
    const tile = { x: 100, y: 0, w: 400, h: 400 }
    expect(cutOff({ x: 101, y: 50, w: 60, h: 60 }, tile, 1000, 1000)).toBe(true)
    expect(cutOff({ x: 200, y: 0, w: 60, h: 60 }, tile, 1000, 1000)).toBe(false)
    expect(cutOff({ x: 200, y: 345, w: 60, h: 60 }, tile, 1000, 1000)).toBe(true)
  })

  it('makes a square a little bigger than the face, inside the photo', () => {
    expect(squareAround({ x: 100, y: 100, w: 50, h: 60 }, 1000, 1000)).toMatchObject({ w: 84, h: 84 })
    const atEdge = squareAround({ x: 0, y: 0, w: 50, h: 50 }, 1000, 1000)
    expect(atEdge).toMatchObject({ x: 0, y: 0 })
  })
})
