import { describe, expect, it } from 'vitest'
import { type Frame, frameEverybody, frameGroup, framePerson, isTooBig, starSize, TAN, type View } from '../src/scene/framing'
import type { Vec3 } from '../src/scene/layout'

const phone: Frame = { width: 390, height: 844, top: 150, bottom: 130 }
const desktop: Frame = { width: 1920, height: 900, top: 0, bottom: 130 }

/** A tree this wide with six generations, from the middle outwards. */
const tree = (width: number): Vec3[] =>
  [0, 7, 14, 21, 28, 35].flatMap((y): Vec3[] => [
    [-width / 2, y, 0],
    [0, y, 0],
    [width / 2, y, 0],
  ])
/** Where somebody lands on screen, in pixels from the top left. */
const onScreen = ([x, y]: Vec3, view: View, { width, height }: Frame) => {
  const scale = height / (2 * TAN * view.distance)
  return { x: width / 2 + (x - view.x) * scale, y: height / 2 - (y - view.y) * scale }
}

describe('frameEverybody', () => {
  it('shows a small tree whole, clear of the controls', () => {
    const all = tree(20)
    const view = frameEverybody(all, null, desktop)
    for (const spot of all) {
      const at = onScreen(spot, view, desktop)
      expect(at.x).toBeGreaterThan(0)
      expect(at.x).toBeLessThan(desktop.width)
      expect(at.y).toBeGreaterThan(0)
      expect(at.y).toBeLessThan(desktop.height - desktop.bottom)
    }
  })

  it('never goes so far that faces cannot be recognised', () => {
    for (const frame of [phone, desktop, { ...phone, width: 320, height: 568 }]) {
      expect(starSize(frameEverybody(tree(300), null, frame).distance, frame.height)).toBeGreaterThanOrEqual(19.99)
    }
  })

  it('keeps every generation of a wide tree in view on a phone', () => {
    const all = tree(300)
    const view = frameEverybody(all, [0, 0, 0], phone)
    for (const spot of all) {
      const { y } = onScreen(spot, view, phone)
      expect(y).toBeGreaterThan(phone.top)
      expect(y).toBeLessThan(phone.height - phone.bottom)
    }
  })

  it('looks around one person, without going past the edges of the tree', () => {
    const all = tree(300)
    expect(frameEverybody(all, [40, 7, 0], phone).x).toBe(40)
    const atEdge = frameEverybody(all, [150, 7, 0], phone)
    expect(atEdge.x).toBeLessThan(150)
    expect(onScreen([150, 7, 0], atEdge, phone).x).toBeLessThan(phone.width)
  })
})

describe('frameGroup', () => {
  const parents: Vec3[] = [
    [-2, 7, 0],
    [2, 7, 0],
  ]
  const children: Vec3[] = [
    [-2.5, 0, 0],
    [2.5, 0, 0],
  ]
  const grandparents: Vec3[] = [
    [-3, 14, 0],
    [3, 14, 0],
  ]

  it('goes lower to show the row above whole when there is room', () => {
    const tall = { width: 390, height: 844, top: 135, bottom: 75 }
    const group = [...parents, ...children]
    const alone = frameGroup(group, group, tall)
    const withMore = frameGroup(group, [...group, ...grandparents], tall)
    expect(withMore.distance).toBe(alone.distance)
    expect(withMore.y).toBeGreaterThan(alone.y)
    expect(onScreen(grandparents[0], withMore, tall).y).toBeGreaterThan(tall.top)
    const short = { ...tall, height: 600 }
    expect(frameGroup(group, [...group, ...grandparents], short)).toEqual(frameGroup(group, group, short))
  })

  it('stays close to the first person when their brothers and sisters stand far apart', () => {
    const me: Vec3 = [0, 0, 0]
    const partner: Vec3 = [4, 0, 0]
    const siblings = [-6, -30, -60, -90].map((x): Vec3 => [x, 0, 0])
    const group = [me, ...siblings, partner]
    for (const frame of [phone, desktop]) {
      const view = frameGroup(group, group, frame)
      expect(starSize(view.distance, frame.height)).toBeGreaterThanOrEqual(43.99)
      for (const spot of [me, partner]) {
        const { x } = onScreen(spot, view, frame)
        expect(x).toBeGreaterThan(frame.width * 0.1)
        expect(x).toBeLessThan(frame.width * 0.9)
      }
    }
  })
})

describe('framePerson', () => {
  it('puts the person and their name between the controls and the sheet', () => {
    for (const frame of [
      { width: 390, height: 844, top: 135, bottom: 439 },
      { width: 360, height: 640, top: 135, bottom: 333 },
    ]) {
      const view = framePerson([12, 7, 0], frame)
      const scale = frame.height / (2 * TAN * view.distance)
      const { x, y } = onScreen([12, 7, 0], view, frame)
      expect(x).toBeCloseTo(frame.width / 2)
      expect(y - 1.2 * scale).toBeGreaterThan(frame.top)
      expect(y + 2.8 * scale).toBeLessThan(frame.height - frame.bottom)
    }
  })
})

describe('isTooBig', () => {
  it('depends on the tree and on the window', () => {
    expect(isTooBig(tree(20), 1920, 900)).toBe(false)
    expect(isTooBig(tree(300), 1920, 900)).toBe(true)
    expect(isTooBig(tree(100), 1920, 900)).toBe(false)
    expect(isTooBig(tree(100), 390, 844)).toBe(true)
    expect(isTooBig([], 390, 844)).toBe(false)
  })
})
