import { describe, expect, it } from 'vitest'
import { type Box, type Label, placeLabels } from '../src/ui/photo/labels'

const photo = { width: 1000, height: 600 }
const face = (x: number, y: number, side = 60): Box => ({ x, y, w: side, h: side })
const label = (key: string, f: Box, width = 120): Label => ({ key, face: f, width, height: 24 })
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('where the names go on a photo', () => {
  it('puts a name under its face, in the middle', () => {
    const f = face(400, 200)
    const at = placeLabels([label('ana', f)], [f], photo).get('ana')
    expect(at).toEqual({ x: 370, y: 267, w: 120, h: 24 })
  })

  it('keeps names inside the photo: slid in from the side, over the face at the bottom', () => {
    const side = face(970, 200, 28)
    const low = face(400, 560, 30)
    const at = placeLabels([label('side', side), label('low', low)], [side, low], photo)
    expect(at.get('side')!.x + 120).toBeLessThanOrEqual(photo.width)
    expect(at.get('low')!.y + 24).toBeLessThanOrEqual(low.y)
  })

  it('never puts two names on top of each other', () => {
    // A row of faces closer together than their names are wide.
    const row = [0, 1, 2, 3, 4, 5].map((i) => face(200 + i * 70, 250))
    const at = placeLabels(
      row.map((f, i) => label(`p${i}`, f, 140)),
      row,
      photo,
    )
    const boxes = [...at.values()].filter((b) => b !== null)
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(meet(a, b)).toBe(false)
    // Below and above, some are left without room, to be shown when their face is pointed at.
    expect(boxes.length).toBeGreaterThan(2)
    expect(boxes.length).toBeLessThan(row.length)
  })

  it('does not hide another face under a name', () => {
    const back = face(400, 100)
    // Somebody just under the first face: the name goes above it instead.
    const front = face(400, 175)
    const at = placeLabels([label('back', back)], [back, front], photo).get('back')!
    expect(at.y).toBeLessThan(back.y)
    expect(meet(at, front)).toBe(false)
  })

  it('lets the names given first choose first', () => {
    const a = face(400, 200)
    const b = face(440, 200)
    const at = placeLabels([label('b', b), label('a', a)], [a, b], photo)
    expect(at.get('b')).toEqual({ x: 410, y: 267, w: 120, h: 24 })
    expect(at.get('a')!.y).toBeLessThan(a.y)
  })
})
