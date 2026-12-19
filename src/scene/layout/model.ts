/** The shapes and measures shared by every step of the layout. */
import type { Graph, PersonLinks } from '../../data/graph'

export type Vec3 = [number, number, number]
/** A spot on the flat chart: `u` along the row, `y` up the chart (one row per generation). */
export type Point = [u: number, y: number]

export interface Segment {
  a: Vec3
  b: Vec3
  kind: 'descent' | 'partner'
  /** A descent line to a child who sits in another branch of the tree (drawn fainter). */
  far?: boolean
  /** For a partner line: the two partners. */
  parents: string[]
  /** The children this piece of line leads to. */
  children: string[]
  /** For a partner line: how the partnership ended, if it did. */
  ended?: 'separated' | 'widowed'
}

export interface Layout {
  positions: Map<string, Vec3>
  segments: Segment[]
  /** Size of the tree, seen from the front. */
  width: number
  height: number
}

/** Between two rows (generations). */
export const LAYER_GAP = 7
/** Room for one person in a row. */
export const SLOT = 3.4
/** Extra room between neighbouring households. */
export const UNIT_GAP = 1.4
/** Between unrelated family trees. */
export const TREE_GAP = 5
/** Between the children of one partner and the children of another. */
export const GROUP_GAP = 3.5
/** The row line of a third, fourth... partner's children runs this much higher than the one before. */
export const BUS_LIFT = 0.9
/** Between the lines to children who sit in another branch, above one row. */
export const FAR_STEP = 0.5

/** The chart is flat; it lives in 3D space so it can be flown through. */
export const toVec3 = ([u, y]: Point): Vec3 => [u, y, 0]

/** Parents, and the children they had together. */
export interface Family {
  /** Sorted by id. */
  parents: string[]
  children: string[]
}

export const familyKey = (parents: string[]) => [...parents].sort().join('+')

/** The people to chart, and what every step looks up about them. */
export interface Chart {
  graph: Graph<PersonLinks>
  /** Everybody, by id: the chart must not depend on the order people were listed in. */
  ids: string[]
  /** A person's parents who are in the chart. */
  parentsOf: (id: string) => string[]
  /** By `familyKey` of the parents. */
  families: Map<string, Family>
}
