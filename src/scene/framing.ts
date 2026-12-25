/** Where the camera goes to take in some people, as plain sums: it always looks at the chart straight on. */
import type { Vec3 } from './layout'

export const FOV = 45
/** Half the height of the view, for each unit of distance. */
export const TAN = Math.tan(((FOV / 2) * Math.PI) / 180)
/** Across a star, in the units of the chart. */
const STAR = 1.8
/** The closest the camera comes when it frames a group of people. */
const CLOSEST = 16
/** Room around the people framed, sideways and up and down. */
const MARGIN = { x: 3.5, y: 3.2 }
/** The least room a star needs above it, and below it with its name and years. */
const STAR_ROOM = { above: 1.4, below: 2.4 }
/** The size of a star, in pixels, at which a face can be recognised and a name read. */
const READABLE = 26
/** Stars may be this much smaller when that lets every generation be seen at once. */
const STILL_READABLE = 20
/** The size of a star, in pixels, for a close look at a few people. */
const CLOSE = 44
/** How far to one side of somebody, in the units of the chart, a close look at them reaches: further, and they would be at the edge. */
const BESIDE = 12

/** The window, and how much of it the controls cover at the top and at the bottom, in pixels. */
export interface Frame {
  width: number
  height: number
  top: number
  bottom: number
}

/** What the camera looks at, and from how far. */
export interface View {
  x: number
  y: number
  distance: number
}

const boxOf = (spots: Vec3[]) => {
  const xs = spots.map((p) => p[0])
  const ys = spots.map((p) => p[1])
  return { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) }
}

/** The part of the height that the controls leave free. */
const freeOf = ({ height, top, bottom }: Frame) => Math.max(0.4, 1 - (top + bottom) / height)

/** How far to be to see all of these people: for the width they take, and for the height. */
function distancesFor(spots: Vec3[], frame: Frame) {
  const { left, right, bottom, top } = boxOf(spots)
  return {
    across: ((right - left) / 2 + MARGIN.x) / (TAN * (frame.width / frame.height)),
    upright: ((top - bottom) / 2 + MARGIN.y) / (TAN * freeOf(frame)),
  }
}

/** How big a star looks from this far, in pixels; and how far to be for it to look this big. */
export const starSize = (distance: number, height: number) => (STAR * height) / (2 * TAN * distance)
const distanceForStar = (pixels: number, height: number) => (STAR * height) / (2 * TAN * pixels)

/** Moves the middle of the view so that `y` lands in the middle of what the controls leave free. */
const clearOfControls = (y: number, distance: number, { height, top, bottom }: Frame) =>
  y + ((top - bottom) / height) * distance * TAN

/**
 * The first of these people with those who stand nearest: as many as the width has room for in a
 * close look. Many brothers and sisters, each with a family between them, can spread across the whole tree.
 */
function nearestOf([first, ...others]: Vec3[], frame: Frame): Vec3[] {
  const away = ([x, y]: Vec3) => Math.hypot(x - first[0], y - first[1])
  const near = [first]
  const beside = others.filter(([x]) => Math.abs(x - first[0]) <= BESIDE)
  for (const spot of beside.sort((a, b) => away(a) - away(b)))
    if (starSize(distancesFor([...near, spot], frame).across, frame.height) >= CLOSE) near.push(spot)
  return near
}

/** Takes in a few people, from just far enough to see them all; or, when they stand far apart, those nearest the first. */
export function frameGroup(spots: Vec3[], all: Vec3[], frame: Frame): View {
  const near = nearestOf(spots, frame)
  const { left, right, bottom, top } = boxOf(near)
  const { across, upright } = distancesFor(near, frame)
  const distance = Math.max(CLOSEST, across, upright)
  const x = (left + right) / 2
  // Whoever stands just above them would be cut by the controls at the top: when there is room to
  // spare, the people framed go lower, so the row above is seen whole too.
  const half = distance * TAN * freeOf(frame)
  const reach = distance * TAN * (frame.width / frame.height)
  const above = Math.min(...all.filter((p) => p[1] > top && Math.abs(p[0] - x) < reach).map((p) => p[1]))
  const wanted = above + STAR_ROOM.above - half
  const middle = (top + bottom) / 2
  const y = wanted <= bottom - STAR_ROOM.below + half ? Math.max(middle, wanted) : middle
  return { x, y: clearOfControls(y, distance, frame), distance }
}

/** Room for one person who is open, with their name and years: from the middle of the star. */
const PERSON_ROOM = { above: 1.7, below: 3.1 }

/** Takes in one person, in the part of the view between the controls above and the sheet below. */
export function framePerson([x, y]: Vec3, frame: Frame): View {
  const free = Math.max(0.2, 1 - (frame.top + frame.bottom) / frame.height)
  const distance = (PERSON_ROOM.above + PERSON_ROOM.below) / (2 * TAN * free)
  const middle = y + (PERSON_ROOM.above - PERSON_ROOM.below) / 2
  return { x, y: clearOfControls(middle, distance, frame), distance }
}

/**
 * Takes in everybody, but from no further than faces can be recognised. A tree too big for that is
 * seen in part, around one person, without going past its edges.
 */
export function frameEverybody(all: Vec3[], around: Vec3 | null, frame: Frame): View {
  const { left, right, bottom, top } = boxOf(all)
  const { across, upright } = distancesFor(all, frame)
  const furthest = Math.max(
    distanceForStar(READABLE, frame.height),
    Math.min(upright, distanceForStar(STILL_READABLE, frame.height)),
  )
  const distance = Math.min(Math.max(CLOSEST, across, upright), Math.max(CLOSEST, furthest))
  /** As close to `wanted` as the edges allow; the middle when everything fits. */
  const within = (wanted: number, low: number, high: number, half: number) =>
    high - low <= 2 * half ? (low + high) / 2 : Math.min(Math.max(wanted, low + half), high - half)
  const halfHeight = distance * TAN
  const x = within(
    around?.[0] ?? (left + right) / 2,
    left - MARGIN.x,
    right + MARGIN.x,
    halfHeight * (frame.width / frame.height),
  )
  const y = within(around?.[1] ?? (top + bottom) / 2, bottom - MARGIN.y, top + MARGIN.y, halfHeight * freeOf(frame))
  return { x, y: clearOfControls(y, distance, frame), distance }
}

/** Whether a tree is too big to be seen all at once with faces that can be recognised. */
export function isTooBig(all: Vec3[], width: number, height: number): boolean {
  if (!all.length || !width || !height) return false
  const { across, upright } = distancesFor(all, { width, height, top: 0, bottom: 0 })
  return starSize(Math.max(across, upright), height) < STILL_READABLE
}
