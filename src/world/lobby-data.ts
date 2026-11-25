// What is inside each ground floor, and who is working there. Pure data in site-local metres:
// +Z points out to the street, the door is at (0, 0), and the room runs back along -Z.
// (The rotunda is centred on its own origin instead.)
import type { DistrictId } from '@/lib/world-types'
import type { FurnitureId, MocapSet } from './assets'

/** Built in code rather than loaded: see `lobbies.ts` */
export type BuiltItemId =
  | 'reception'
  | 'modeltable'
  | 'pedestal'
  | 'panel'
  | 'screenwall'
  | 'rack'
  | 'workbench'
  | 'robot'
  | 'blackboard'
  | 'bookwall'
  | 'mictable'
  | 'tripod'
  | 'rug'
  | 'monitor'
  | 'laptop'
  | 'onair'

export interface LobbyItem {
  m: FurnitureId | BuiltItemId
  x: number
  z: number
  y?: number
  yaw?: number
  s?: number
  /** Footprint that people cannot enter: half extents before `yaw`, or a radius */
  solid?: [number, number] | number
  /** Selects the artwork on screens and panels */
  variant?: number
}

export type Pose =
  | 'idle'
  | 'talk'
  | 'talk2'
  | 'listen'
  | 'listen2'
  | 'phone'
  | 'sit'
  | 'desk'
  | 'desk2'
  | 'think'
  | 'work'
  | 'workmid'
  | 'docs'
  | 'present'

export interface WorkerSpot {
  x: number
  z: number
  yaw: number
  pose: Pose
  set?: MocapSet
  /** Preferred avatar ids, in order */
  who?: string[]
}

export interface LobbySpec {
  w: number
  d: number
  h: number
  items: LobbyItem[]
  workers: WorkerSpot[]
  /** Where passers-by stop when they come in */
  visits: [number, number][]
}

const PI = Math.PI
const CREW = ['w01', 'w02', 'w03']

/** Two desks facing each other, with seats, screens and lamps. */
function deskPod(x: number, z: number, variant: number): LobbyItem[] {
  return [
    { m: 'desk', x, z: z + 0.5, yaw: PI, solid: [1.02, 0.48] },
    { m: 'desk', x, z: z - 0.5, yaw: 0, solid: [1.02, 0.48] },
    { m: 'lounge', x, z: z + 1.5, yaw: PI, solid: 0.42, s: 0.92 },
    { m: 'lounge', x, z: z - 1.5, yaw: 0, solid: 0.42, s: 0.92 },
    { m: 'monitor', x: x - 0.28, z: z + 0.26, y: 0.79, yaw: 0, variant },
    {
      m: 'monitor',
      x: x + 0.34,
      z: z + 0.28,
      y: 0.79,
      yaw: -0.22,
      variant: variant + 1,
    },
    {
      m: 'monitor',
      x: x + 0.2,
      z: z - 0.26,
      y: 0.79,
      yaw: PI,
      variant: variant + 2,
    },
    { m: 'laptop', x: x - 0.5, z: z - 0.42, y: 0.79, yaw: PI + 0.3, variant },
    { m: 'desklamp', x: x - 0.82, z: z + 0.36, y: 0.79, yaw: 0.6, s: 0.8 },
    { m: 'succulent', x: x + 0.84, z: z - 0.3, y: 0.79 },
  ]
}

export const LOBBIES: Record<DistrictId, LobbySpec> = {
  // Reception lounge, with a planning table around a model of the street
  about: {
    w: 13,
    d: 7,
    h: 4,
    items: [
      { m: 'reception', x: 0, z: -5.2, solid: [1.6, 0.45] },
      { m: 'screenwall', x: 0, z: -6.9, variant: 0, s: 4.6 },
      { m: 'rug', x: -4.3, z: -4.2, s: 3.6, variant: 0 },
      { m: 'sofa', x: -4.3, z: -5.75, solid: [0.95, 0.45] },
      { m: 'coffeetable', x: -4.3, z: -4.3, yaw: PI / 2, solid: [0.35, 0.62] },
      { m: 'armchair', x: -6.0, z: -4.2, yaw: PI / 2, solid: 0.5 },
      { m: 'armchair', x: -2.65, z: -4.2, yaw: -PI / 2, solid: 0.5 },
      { m: 'modeltable', x: 4.2, z: -3.8, solid: [1.35, 0.8] },
      { m: 'cabinet', x: 4.3, z: -6.65, solid: [1.22, 0.28] },
      { m: 'vase', x: 3.6, z: -6.65, y: 0.68 },
      { m: 'succulent', x: 4.9, z: -6.62, y: 0.68, s: 1.3 },
      { m: 'pot', x: -6.0, z: -6.4, s: 1.35, solid: 0.42 },
      { m: 'pot', x: 6.0, z: -0.75, s: 1.35, solid: 0.42 },
      { m: 'pot', x: -6.0, z: -0.75, s: 1.35, solid: 0.42 },
      { m: 'ceilinglamp', x: -4.3, z: -4.3, y: 2.75, s: 1.1 },
      { m: 'ceilinglamp', x: 3.6, z: -3.8, y: 2.75, s: 1.1 },
      { m: 'ceilinglamp', x: 4.8, z: -3.8, y: 2.75, s: 1.1 },
    ],
    workers: [
      { x: 0.35, z: -6.15, yaw: 0, pose: 'idle', set: 'f', who: ['p14'] },
      { x: 0.2, z: -4.2, yaw: PI, pose: 'talk2', who: ['p05'] },
      { x: -4.7, z: -5.62, yaw: 0, pose: 'sit', who: ['p16'] },
      { x: -5.95, z: -4.2, yaw: PI / 2, pose: 'sit', who: ['p17'] },
      { x: -2.7, z: -4.2, yaw: -PI / 2, pose: 'sit', who: ['p18'] },
      { x: 4.0, z: -2.55, yaw: PI, pose: 'work', who: ['p13'] },
      { x: 2.35, z: -3.8, yaw: PI / 2, pose: 'talk', who: ['p11'] },
      { x: 4.4, z: -5.1, yaw: 0, pose: 'docs', who: ['p06'] },
    ],
    visits: [
      [0.0, -2.4],
      [-1.6, -2.2],
      [1.6, -1.6],
    ],
  },

  // Gallery: the featured projects, hung around the drum
  highlights: {
    w: 12,
    d: 12,
    h: 6,
    items: [
      { m: 'pedestal', x: 0, z: 0, s: 1.5, solid: 0.95 },
      { m: 'horse', x: 0, z: 0, y: 0.9, s: 7.5, yaw: 0.5 },
      ...[70, 110, 150, 210, 250, 290].map((deg, i): LobbyItem => {
        const a = (deg * PI) / 180
        return {
          m: 'panel',
          x: Math.sin(a) * 5.1,
          z: Math.cos(a) * 5.1,
          yaw: a + PI,
          solid: 0.95,
          variant: i,
        }
      }),
      { m: 'pedestal', x: 2.5, z: 3.0, s: 0.62, solid: 0.42 },
      { m: 'bust', x: 2.5, z: 3.0, y: 0.9, s: 1.25, yaw: -0.6 },
      { m: 'pedestal', x: -2.5, z: 3.0, s: 0.62, solid: 0.42 },
      { m: 'vase', x: -2.5, z: 3.0, y: 0.9, s: 1.5 },
      { m: 'pedestal', x: 0, z: -4.9, s: 0.9, solid: 0.6 },
      { m: 'whale', x: 0, z: -4.9, y: 0.9, s: 0.75, yaw: 0.4 },
      { m: 'ceilinglamp', x: 2.4, z: -1.6, y: 3.4, s: 1.4 },
      { m: 'ceilinglamp', x: -2.4, z: -1.6, y: 3.4, s: 1.4 },
      { m: 'ceilinglamp', x: 0, z: 2.6, y: 3.4, s: 1.4 },
    ],
    workers: [
      { x: 0.9, z: -1.75, yaw: PI + 0.2, pose: 'present', who: ['p14'] },
      { x: -0.9, z: -3.3, yaw: 0.75, pose: 'listen', who: ['p15'] },
      { x: 0.3, z: -3.55, yaw: 0.2, pose: 'listen2', who: ['p10'] },
      { x: 1.5, z: -3.4, yaw: -0.35, pose: 'listen', who: ['p02'] },
      { x: 3.3, z: -1.05, yaw: 1.9, pose: 'talk', who: ['p07'] },
      { x: 3.75, z: 0.35, yaw: 1.3, pose: 'idle', who: ['p03'] },
      { x: -3.55, z: -0.6, yaw: -1.75, pose: 'docs', who: ['p17'] },
    ],
    visits: [
      [0.2, 3.4],
      [-1.3, 2.2],
      [1.5, 1.9],
    ],
  },

  // Product studio: four people at desks and a stand-up by the wall of dashboards
  software: {
    w: 11.4,
    d: 7.6,
    h: 4,
    items: [
      { m: 'screenwall', x: 0, z: -7.5, variant: 1, s: 5.2 },
      ...deskPod(-3.7, -2.9, 0),
      ...deskPod(3.7, -2.9, 3),
      {
        m: 'rack',
        x: -5.2,
        z: -5.75,
        yaw: PI / 2,
        solid: [0.32, 0.45],
        variant: 0,
      },
      {
        m: 'rack',
        x: -5.2,
        z: -6.42,
        yaw: PI / 2,
        solid: [0.32, 0.45],
        variant: 1,
      },
      {
        m: 'rack',
        x: -5.2,
        z: -7.09,
        yaw: PI / 2,
        solid: [0.32, 0.45],
        variant: 2,
      },
      { m: 'coffeecart', x: 4.75, z: -6.95, solid: [1.05, 0.5], s: 0.8 },
      { m: 'pot', x: 5.2, z: -5.6, s: 1.2, solid: 0.38 },
      { m: 'pot', x: -5.2, z: -0.6, s: 1.2, solid: 0.38 },
      { m: 'ceilinglamp', x: -3.7, z: -2.9, y: 2.7, s: 1.2 },
      { m: 'ceilinglamp', x: 3.7, z: -2.9, y: 2.7, s: 1.2 },
      { m: 'ceilinglamp', x: 0, z: -5.4, y: 2.7, s: 1.2 },
    ],
    workers: [
      { x: -3.7, z: -1.45, yaw: PI, pose: 'desk', who: ['p02'] },
      { x: -3.7, z: -4.35, yaw: 0, pose: 'think', who: ['p18'] },
      { x: 3.7, z: -1.45, yaw: PI, pose: 'desk2', who: ['p08'] },
      { x: 3.7, z: -4.35, yaw: 0, pose: 'desk', who: ['p15'] },
      { x: -1.7, z: -6.5, yaw: 0.55, pose: 'present', who: ['p13'] },
      { x: -0.5, z: -4.75, yaw: PI + 0.3, pose: 'listen', who: ['p07'] },
      { x: 0.6, z: -5.0, yaw: PI + 0.6, pose: 'listen2', who: ['p04'] },
      { x: 1.6, z: -5.5, yaw: PI + 1.0, pose: 'talk2', who: ['p16'] },
    ],
    visits: [
      [0, -1.6],
      [-1.2, -2.7],
      [1.2, -2.9],
    ],
  },

  // Robotics workshop
  mechanical: {
    w: 10.4,
    d: 8,
    h: 5.4,
    items: [
      { m: 'robot', x: 2.7, z: -5.2, solid: 1.5 },
      { m: 'workbench', x: -2.9, z: -4.6, solid: [1.35, 0.5] },
      { m: 'vice', x: -3.9, z: -4.45, y: 1.0, yaw: PI },
      { m: 'toolbox', x: -2.2, z: -4.7, y: 0.92, yaw: 0.3 },
      { m: 'circuit', x: -3.05, z: -4.45, y: 0.93, yaw: 0.2 },
      { m: 'microscope', x: -2.65, z: -4.55, y: 0.92, yaw: 0.4 },
      { m: 'workbench', x: -2.9, z: -7.45, solid: [1.35, 0.5] },
      { m: 'drillpress', x: -3.6, z: -7.5, y: 0.92, s: 1.15 },
      { m: 'toolbox', x: -2.5, z: -7.5, y: 0.92 },
      { m: 'steelshelf', x: 1.2, z: -7.55, solid: [1.25, 0.38] },
      {
        m: 'toolchest',
        x: 4.5,
        z: -1.6,
        yaw: -PI / 2,
        solid: [0.4, 0.28],
        s: 1.25,
      },
      { m: 'weldcart', x: 4.5, z: -2.9, yaw: -PI / 2, solid: 0.42 },
      { m: 'generator', x: 4.4, z: -7.4, solid: [0.45, 0.32], s: 1.1 },
      { m: 'extinguisher', x: -4.85, z: -0.6, solid: 0.2 },
      { m: 'stool', x: -1.1, z: -5.3, solid: 0.24 },
      { m: 'industriallamp', x: -2.9, z: -4.6, y: 4.4, s: 1.3 },
      { m: 'industriallamp', x: 2.7, z: -4.2, y: 4.8, s: 1.3 },
      { m: 'industriallamp', x: 0, z: -1.8, y: 4.6, s: 1.3 },
      { m: 'screenwall', x: 3.9, z: -7.9, variant: 2, s: 2.2 },
    ],
    workers: [
      { x: -3.6, z: -3.6, yaw: PI, pose: 'work', who: CREW },
      { x: -2.3, z: -3.6, yaw: PI, pose: 'work', set: 'm', who: ['w02'] },
      { x: 0.75, z: -4.9, yaw: PI / 2 + 0.1, pose: 'workmid', who: ['w03'] },
      { x: -0.7, z: -6.6, yaw: 0.9, pose: 'docs', who: ['p17'] },
      { x: 2.6, z: -2.9, yaw: PI, pose: 'talk', who: ['w01'] },
    ],
    visits: [
      [0, -1.8],
      [-1.4, -2.2],
      [1.6, -1.5],
    ],
  },

  // Seminar room lined with books
  academics: {
    w: 11,
    d: 8,
    h: 4.2,
    items: [
      { m: 'blackboard', x: 0.4, z: -7.88, s: 5.2 },
      { m: 'projector', x: -3.9, z: -7.2, yaw: 0.35, solid: 0.5 },
      ...[-3.5, -1.7, 1.7, 3.5].flatMap((x): LobbyItem[] =>
        [-2.5, -4.3].flatMap((z): LobbyItem[] => [
          { m: 'schooldesk', x, z: z - 0.62, yaw: 0, solid: [0.38, 0.28] },
          { m: 'schoolchair', x, z, yaw: PI, solid: 0.32 },
        ]),
      ),
      {
        m: 'bookwall',
        x: -5.25,
        z: -4.2,
        yaw: PI / 2,
        solid: [2.9, 0.2],
        s: 5.8,
        variant: 0,
      },
      {
        m: 'bookwall',
        x: 5.25,
        z: -4.2,
        yaw: -PI / 2,
        solid: [2.9, 0.2],
        s: 5.8,
        variant: 1,
      },
      { m: 'pedestal', x: 4.4, z: -7.2, s: 0.6, solid: 0.4 },
      { m: 'bust', x: 4.4, z: -7.2, y: 0.9, s: 1.3, yaw: -0.4 },
      { m: 'chalkboard', x: -2.6, z: -0.75, yaw: 0.15, solid: 0.45 },
      { m: 'pot', x: 4.7, z: -0.7, s: 1.2, solid: 0.38 },
      { m: 'ceilinglamp', x: -2.6, z: -3.4, y: 2.9, s: 1.2 },
      { m: 'ceilinglamp', x: 2.6, z: -3.4, y: 2.9, s: 1.2 },
      { m: 'ceilinglamp', x: 0, z: -6.2, y: 2.9, s: 1.2 },
    ],
    workers: [
      { x: 1.3, z: -6.9, yaw: -0.2, pose: 'present', who: ['p17'] },
      { x: -3.5, z: -2.5, yaw: PI, pose: 'desk', who: ['p04'] },
      { x: -1.7, z: -2.5, yaw: PI, pose: 'think', who: ['p09'] },
      { x: 1.7, z: -2.5, yaw: PI, pose: 'desk2', who: ['p01'] },
      { x: -1.7, z: -4.3, yaw: PI, pose: 'desk', who: ['p12'] },
      { x: 1.7, z: -4.3, yaw: PI, pose: 'desk', who: ['p10'] },
      { x: 3.5, z: -4.3, yaw: PI, pose: 'think', who: ['p15'] },
    ],
    visits: [
      [0, -1.6],
      [0, -3.6],
      [0.1, -5.4],
    ],
  },

  // Podcast set on one side, newsroom on the other
  blog: {
    w: 14,
    d: 7.2,
    h: 4,
    items: [
      { m: 'rug', x: -4.3, z: -3.8, s: 3.8, variant: 1 },
      { m: 'mictable', x: -4.3, z: -4.0, solid: 0.8 },
      { m: 'armchair', x: -4.3, z: -5.55, yaw: 0, solid: 0.5 },
      { m: 'armchair', x: -5.75, z: -3.3, yaw: 1.95, solid: 0.5 },
      { m: 'armchair', x: -2.85, z: -3.3, yaw: -1.95, solid: 0.5 },
      { m: 'tripod', x: -4.3, z: -1.9, yaw: PI, solid: 0.42 },
      { m: 'videocam', x: -4.3, z: -1.9, y: 1.42, yaw: PI, s: 1.9 },
      { m: 'onair', x: -4.3, z: -7.08, y: 2.65 },
      { m: 'screenwall', x: 3.2, z: -7.1, variant: 3, s: 5.0 },
      ...deskPod(3.6, -3.4, 5),
      { m: 'steelshelf', x: -6.0, z: -6.8, solid: [1.2, 0.36], s: 0.78 },
      { m: 'boombox', x: -6.2, z: -6.8, y: 1.02, s: 0.8 },
      { m: 'cabinet', x: -0.9, z: -6.85, solid: [1.22, 0.28] },
      { m: 'vase', x: -1.5, z: -6.85, y: 0.68 },
      { m: 'pot', x: 6.5, z: -6.6, s: 1.35, solid: 0.42 },
      { m: 'pot', x: 6.5, z: -0.7, s: 1.2, solid: 0.38 },
      { m: 'ceilinglamp', x: -4.3, z: -4.0, y: 2.7, s: 1.25 },
      { m: 'ceilinglamp', x: 3.6, z: -3.4, y: 2.7, s: 1.2 },
    ],
    workers: [
      { x: -4.3, z: -5.45, yaw: 0, pose: 'sit', who: ['p14'] },
      { x: -5.7, z: -3.33, yaw: 1.95, pose: 'sit', who: ['p13'] },
      { x: -2.9, z: -3.33, yaw: -1.95, pose: 'sit', who: ['p18'] },
      { x: -4.3, z: -1.15, yaw: PI, pose: 'workmid', who: ['p02'] },
      { x: 3.6, z: -1.95, yaw: PI, pose: 'desk', who: ['p16'] },
      { x: 3.6, z: -4.85, yaw: 0, pose: 'desk2', who: ['p06'] },
      { x: 5.45, z: -3.4, yaw: -PI / 2, pose: 'docs', who: ['p11'] },
    ],
    visits: [
      [0, -2.2],
      [0.8, -4.4],
      [-0.6, -3.4],
    ],
  },
}
