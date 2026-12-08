// Single source of truth for the street: where everything stands and what it blocks. Visuals,
// collisions, navigation and the minimap all read from here, so they cannot drift apart.
//
// The campus is one long street running north (-Z): arrival plaza, roundabout, shopfronts and
// landmarks on both sides, a canal bridge, a second roundabout, and the press house at the end.
import type { DistrictId } from '@/lib/world-types'
import type { AvatarMode } from './constants'
import { LOBBIES, type Pose, type WorkerSpot } from './lobby-data'

export type ObstacleKind =
  | 'building'
  | 'glass'
  | 'tree'
  | 'lamp'
  | 'pole'
  | 'parasol'
  | 'sculpture'
  | 'prop'
  | 'furniture'
  | 'person'

interface ColliderBase {
  id: string
  kind: ObstacleKind
  /** Only blocks this kind of traveller */
  mode?: AvatarMode
  /** Low enough for the drone to fly over */
  groundOnly?: boolean
  /** Stops the chase camera as well */
  blocksCamera?: boolean
  /** Temporarily absent (e.g. a person hidden on low graphics settings) */
  off?: boolean
}

export interface BoxCollider extends ColliderBase {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface CircleCollider extends ColliderBase {
  x: number
  z: number
  radius: number
}

// ---------------------------------------------------------------------------
// The street
// ---------------------------------------------------------------------------

export const STREET = {
  /** Half width of the carriageway */
  half: 4,
  /** Centre of each lane */
  lane: 2,
  /** Pavement: trees and lamps up to `walkIn`, clear walking zone to `walkOut`, then frontage */
  furnishing: 5.35,
  walkIn: 6.7,
  walkOut: 10.2,
  buildingLine: 13.6,
  zSouth: 4,
  zNorth: -176,
} as const

export interface Roundabout {
  x: number
  z: number
  lane: number
  island: number
  outer: number
}

export const ROUNDABOUTS: Record<'south' | 'north', Roundabout> = {
  south: { x: 0, z: 16, lane: 9.4, island: 6.2, outer: 13 },
  north: { x: 0, z: -188, lane: 9.4, island: 6.2, outer: 13 },
}

export const CANAL_ZONE = { minZ: -107.2, maxZ: -100.8, waterY: -0.55 } as const

export const BRIDGE = {
  halfWidth: 13,
  minZ: -115,
  maxZ: -93,
  rise: 0.75,
} as const

/** Zebra crossings, as centre Z. Half length along the street: */
export const CROSSWALK_HALF = 1.5
export const CROSSWALKS = [-5, -36, -64, -90.5, -118, -144, -171] as const

/** Lot centres along the street, south to north */
export const LOTS = { L1: -22, L2: -50, L3: -78, L4: -131, L5: -158 } as const

// ---------------------------------------------------------------------------
// Landmarks
// ---------------------------------------------------------------------------

export interface Site {
  id: DistrictId
  /** Centre of the front door at street level (rotunda: centre of the drum) */
  x: number
  z: number
  /** Rotation that turns local +Z toward the street */
  yaw: number
  /** Footprint width along the street and depth away from it */
  bw: number
  bd: number
  round?: boolean
}

const E = -Math.PI / 2
const W = Math.PI / 2

export const SITES: Record<DistrictId, Site> = {
  about: { id: 'about', x: 0, z: 56, yaw: Math.PI, bw: 25, bd: 11 },
  highlights: {
    id: 'highlights',
    x: -25.9,
    z: LOTS.L1,
    yaw: W,
    bw: 17.4,
    bd: 17.4,
    round: true,
  },
  software: { id: 'software', x: 16.8, z: LOTS.L2, yaw: E, bw: 15.6, bd: 15.6 },
  mechanical: {
    id: 'mechanical',
    x: -16.8,
    z: LOTS.L3,
    yaw: W,
    bw: 16.4,
    bd: 13.6,
  },
  academics: {
    id: 'academics',
    x: 16.8,
    z: LOTS.L4,
    yaw: E,
    bw: 16.4,
    bd: 14.4,
  },
  blog: { id: 'blog', x: 0, z: -222, yaw: 0, bw: 24, bd: 11 },
}

export const FLOOR_Y = 0.45
export const PORCH_DEPTH = 1.4
export const TREAD = 0.38
export const DOOR_HALF = 1.5
export const ROTUNDA = {
  glass: 6.3,
  columns: 7.35,
  columnCount: 14,
  /** Outer radius of each step, top to bottom */
  steps: [7.95, 8.33, 8.71],
} as const

export function toWorld(s: Site, lx: number, lz: number): [number, number] {
  const c = Math.cos(s.yaw)
  const n = Math.sin(s.yaw)
  return [s.x + lx * c + lz * n, s.z - lx * n + lz * c]
}

export function toLocal(s: Site, x: number, z: number): [number, number] {
  const c = Math.cos(s.yaw)
  const n = Math.sin(s.yaw)
  const dx = x - s.x
  const dz = z - s.z
  return [dx * c - dz * n, dx * n + dz * c]
}

export const porchHalf = (id: DistrictId) => LOBBIES[id].w / 2 + 0.4

// ---------------------------------------------------------------------------
// Infill: the ordinary buildings that make it a street
// ---------------------------------------------------------------------------

export type InfillStyle = 'loft' | 'stone' | 'glass'
export interface Infill {
  id: string
  /** Side of the street: -1 west, 1 east */
  side: -1 | 1
  z: number
  w: number
  d: number
  h: number
  style: InfillStyle
  name: string
  awning: string
}

export const INFILL: Infill[] = [
  {
    id: 'e1',
    side: 1,
    z: LOTS.L1 + 5.5,
    w: 13,
    d: 13,
    h: 11.6,
    style: 'loft',
    name: 'CORNER COFFEE',
    awning: '#234a3d',
  },
  {
    id: 'e1b',
    side: 1,
    z: LOTS.L1 - 7.8,
    w: 12,
    d: 13,
    h: 14.8,
    style: 'stone',
    name: 'PAPER & INK',
    awning: '#7a2f26',
  },
  {
    id: 'w2',
    side: -1,
    z: LOTS.L2 + 6,
    w: 12.4,
    d: 13,
    h: 13.2,
    style: 'stone',
    name: 'GREENGROCER',
    awning: '#2f5a36',
  },
  {
    id: 'w2b',
    side: -1,
    z: LOTS.L2 - 7.2,
    w: 12.4,
    d: 13,
    h: 10.4,
    style: 'loft',
    name: 'CYCLE WORKS',
    awning: '#1e3f5c',
  },
  {
    id: 'e3',
    side: 1,
    z: LOTS.L3 + 5.6,
    w: 12.6,
    d: 13,
    h: 15.4,
    style: 'glass',
    name: 'FIELD OFFICE',
    awning: '#3a3f45',
  },
  {
    id: 'e3b',
    side: 1,
    z: LOTS.L3 - 7.2,
    w: 11.4,
    d: 13,
    h: 11.2,
    style: 'loft',
    name: 'BAKERY',
    awning: '#a3622a',
  },
  {
    id: 'w4',
    side: -1,
    z: LOTS.L4 + 5.6,
    w: 12.6,
    d: 13,
    h: 12.4,
    style: 'loft',
    name: 'RECORD SHOP',
    awning: '#5a2b52',
  },
  {
    id: 'w4b',
    side: -1,
    z: LOTS.L4 - 7.4,
    w: 12.4,
    d: 13,
    h: 15,
    style: 'glass',
    name: 'MAKERSPACE',
    awning: '#2d3b4d',
  },
  {
    id: 'w5',
    side: -1,
    z: LOTS.L5 + 1.6,
    w: 14,
    d: 13,
    h: 11.4,
    style: 'stone',
    name: 'TEA HOUSE',
    awning: '#2c5551',
  },
  {
    id: 'e5',
    side: 1,
    z: LOTS.L5 + 4.4,
    w: 12.4,
    d: 13,
    h: 13.6,
    style: 'loft',
    name: 'FLOWER SHOP',
    awning: '#8a3a52',
  },
]

// ---------------------------------------------------------------------------
// Street furniture
// ---------------------------------------------------------------------------

const DOCKS: { side: -1 | 0 | 1; z: number }[] = [
  { side: -1, z: LOTS.L1 },
  { side: 1, z: LOTS.L2 },
  { side: -1, z: LOTS.L3 },
  { side: 1, z: LOTS.L4 },
]

export interface ParkedBay {
  side: -1 | 1
  z: number
  /** A free charging bay: markings and post, but no car and nothing to bump into */
  empty?: boolean
}
export const PARKED: ParkedBay[] = [
  { side: 1, z: -14 },
  { side: 1, z: -29.5, empty: true },
  { side: -1, z: -43.5 },
  { side: -1, z: -56.5, empty: true },
  { side: 1, z: -72 },
  { side: -1, z: -137, empty: true },
  { side: 1, z: -154 },
]
export const BAY = { x: 5.4, halfW: 1.35, halfL: 3.1 } as const

const clearOf = (side: -1 | 1, z: number, dock: number, bay = 4.2, cross = 3) =>
  !CROSSWALKS.some((c) => Math.abs(c - z) < cross) &&
  !DOCKS.some((d) => d.side === side && Math.abs(d.z - z) < dock) &&
  !PARKED.some((p) => p.side === side && Math.abs(p.z - z) < bay) &&
  !(z > BRIDGE.minZ - 1 && z < BRIDGE.maxZ + 1)

export interface Placed {
  x: number
  z: number
}
export type TreeSpecies = 'oak' | 'ash' | 'aspen'
export interface TreeSpot extends Placed {
  species: TreeSpecies
  height: number
  trunk: number
  /** Stands in paving, so it gets a grate */
  grate?: boolean
}

export const LAMPS: Placed[] = []
export const TREES: TreeSpot[] = []
export const BENCHES: (Placed & { yaw: number })[] = []
export const BOLLARDS: Placed[] = []

for (const side of [-1, 1] as const) {
  // Trees and lamps alternate every 8 m, offset between the two sides
  for (let i = 0; i < 23; i++) {
    const z = 0 - i * 8 - (side > 0 ? 0 : 4)
    if (z < STREET.zNorth + 2) break
    const x = side * STREET.furnishing
    if (i % 2 === 0) {
      if (clearOf(side, z, 5.5)) LAMPS.push({ x, z })
    } else if (clearOf(side, z, 8)) {
      TREES.push({
        x,
        z,
        species: i % 4 === 1 ? 'ash' : 'oak',
        height: 7.4 + ((i * 7) % 5) * 0.28,
        trunk: 0.3,
        grate: true,
      })
    }
    // A bench between every other tree and lamp, facing the shops
    const bz = z - 4
    if (i % 2 === 1 && clearOf(side, bz, 6.5, 5)) {
      BENCHES.push({ x: side * 5.75, z: bz, yaw: side * (Math.PI / 2) })
    }
  }
  // Bollards along the kerb, leaving crossings, docks and bays open; spaced out so the kerb
  // reads as a line rather than a fence
  for (let z = -0.6; z > STREET.zNorth + 1; z -= 5.2) {
    if (clearOf(side, z, 3.6, 3.6, 2.1)) BOLLARDS.push({ x: side * 4.42, z })
  }
}

// Around the arrival plaza and the far roundabout
LAMPS.push(
  { x: -9.5, z: 33.5 },
  { x: 9.5, z: 33.5 },
  { x: -11, z: 46 },
  { x: 11, z: 46 },
  { x: -15.6, z: 20 },
  { x: 15.6, z: 20 },
  { x: -15.6, z: -190 },
  { x: 15.6, z: -190 },
  { x: -8, z: -206 },
  { x: 8, z: -206 },
  { x: -9.4, z: -98 },
  { x: 9.4, z: -98 },
  { x: -9.4, z: -110 },
  { x: 9.4, z: -110 },
)
TREES.push(
  ...(
    [
      [-16, 36, 'oak', 8.4],
      [16, 36, 'ash', 8.6],
      [-18, 47, 'ash', 8.2],
      [18, 47, 'oak', 8.0],
      [-18.5, 27, 'oak', 7.8],
      [18.5, 27, 'ash', 8.0],
      [-17, 8, 'ash', 8.2],
      [17, 8, 'oak', 8.0],
      [-17, -181, 'oak', 8.2],
      [17, -181, 'ash', 8.4],
      [-16, -203, 'ash', 8.0],
      [16, -203, 'oak', 8.2],
      [-15, -214, 'aspen', 8.6],
      [15, -214, 'aspen', 8.8],
    ] as [number, number, TreeSpecies, number][]
  ).map(([x, z, species, height]) => ({
    x,
    z,
    species,
    height,
    trunk: 0.32,
    grate: true,
  })),
  // Pocket gardens between buildings, the canal banks, and parkland behind
  ...(
    [
      [19, -36.5, 'aspen', 8.4],
      [-20, -37, 'ash', 8.8],
      [-19, -64.5, 'aspen', 8.6],
      [20, -64, 'oak', 8.2],
      [-18, -92.6, 'aspen', 8.8],
      [18, -92.6, 'aspen', 8.4],
      [-18, -117, 'ash', 8.6],
      [18, -116.6, 'aspen', 8.8],
      [20, -145.5, 'oak', 8.4],
      [-20, -146, 'ash', 8.6],
      [20, -168, 'ash', 9],
      [-20, -169.5, 'oak', 9],
      [-28, -97.8, 'oak', 8.6],
      [28, -97.8, 'ash', 8.8],
      [-28, -110.6, 'ash', 8.8],
      [28, -110.6, 'oak', 8.6],
      [-34, 40, 'oak', 10],
      [34, 40, 'ash', 10.2],
      [-30, 62, 'ash', 9.8],
      [30, 62, 'oak', 10],
      [-36, 10, 'ash', 10.4],
      [34, -2, 'oak', 10.2],
      [38, -30, 'ash', 10.4],
      [-38, -52, 'oak', 10.6],
      [38, -76, 'oak', 10.2],
      [-38, -88, 'ash', 10.4],
      [-36, -126, 'oak', 10.4],
      [38, -120, 'ash', 10.4],
      [38, -150, 'oak', 10.6],
      [-36, -172, 'ash', 10.2],
      [34, -186, 'oak', 10.4],
      [-34, -200, 'ash', 10],
      [32, -222, 'ash', 10.4],
      [-30, -226, 'oak', 10.2],
    ] as [number, number, TreeSpecies, number][]
  ).map(([x, z, species, height]) => ({ x, z, species, height, trunk: 0.36 })),
)
BENCHES.push(
  { x: -8.2, z: 37, yaw: Math.PI / 2 },
  { x: 8.2, z: 37, yaw: -Math.PI / 2 },
  { x: -9.5, z: -209, yaw: Math.PI / 2 },
  { x: 9.5, z: -209, yaw: -Math.PI / 2 },
)

export interface Cafe extends Placed {
  yaw: number
  guests: number
  color: string
}
const side = (s: -1 | 1) => s * 11.75
export const CAFES: Cafe[] = [
  { x: side(1), z: -14.2, yaw: 0.35, guests: 1, color: '#25483c' },
  { x: side(1), z: -18.9, yaw: -0.3, guests: 1, color: '#25483c' },
  { x: side(-1), z: -41.6, yaw: 0.2, guests: 1, color: '#e8dfcc' },
  { x: side(-1), z: -46.3, yaw: -0.4, guests: 1, color: '#e8dfcc' },
  { x: side(1), z: -84.4, yaw: 0.3, guests: 1, color: '#a14a30' },
  { x: side(1), z: -71, yaw: -0.2, guests: 1, color: '#e8dfcc' },
  { x: side(-1), z: -124.5, yaw: 0.4, guests: 1, color: '#a14a30' },
  { x: side(-1), z: -155, yaw: -0.35, guests: 1, color: '#25483c' },
  { x: side(-1), z: -159.4, yaw: 0.3, guests: 1, color: '#25483c' },
  { x: side(1), z: -152.4, yaw: 0.2, guests: 1, color: '#e8dfcc' },
  { x: -12.6, z: 41, yaw: 0.5, guests: 1, color: '#e8dfcc' },
  { x: 12.6, z: 41, yaw: -0.4, guests: 1, color: '#a14a30' },
]
export const PARASOL_RADIUS = 1.38
/** The pole stands on the street side of the table, so the canopy stays clear of the awnings. */
export const parasolAt = (c: Cafe): Placed => ({
  x: c.x - Math.sign(c.x) * 0.96,
  z: c.z,
})

export const BINS: Placed[] = [
  { x: 5.15, z: -9.6 },
  { x: -5.15, z: -29.6 },
  { x: 5.15, z: -57.8 },
  { x: -5.15, z: -87 },
  { x: 5.15, z: -121 },
  { x: -5.15, z: -147 },
  { x: -10.4, z: 34.2 },
  { x: 10.4, z: -203.6 },
]
export const HYDRANTS: Placed[] = [
  { x: 5.2, z: -33 },
  { x: -5.2, z: -61 },
  { x: 5.2, z: -127.2 },
  { x: -5.2, z: -167.4 },
]
export const SIGNPOSTS: Placed[] = [
  { x: 5.0, z: -2.6 },
  { x: -5.0, z: -66.6 },
  { x: 5.0, z: -93.4 },
  { x: -5.0, z: -141.4 },
]
export interface PlanterSpot extends Placed {
  yaw: number
}
export const PLANTERS: PlanterSpot[] = []
for (const id of Object.keys(SITES) as DistrictId[]) {
  const s = SITES[id]
  if (s.round) continue
  for (const k of [-1, 1]) {
    const [x, z] = toWorld(s, k * (porchHalf(id) + 1.35), 1.0)
    PLANTERS.push({ x, z, yaw: s.yaw })
  }
}
// One planter per shopfront, at alternating ends so the row does not repeat
INFILL.forEach((b, i) => {
  const k = i % 2 ? -1 : 1
  PLANTERS.push({
    x: b.side * 12.95,
    z: b.z + k * (b.w / 2 - 1.5),
    yaw: b.side > 0 ? E : W,
  })
})
export const BIKE_RACKS: (Placed & { yaw: number })[] = [
  { x: 11.6, z: -139.6, yaw: 0 },
  { x: -11.6, z: -67.6, yaw: 0 },
  { x: 11.6, z: -41, yaw: 0 },
]

// ---------------------------------------------------------------------------
// People who stay put, and places for walkers to stop
// ---------------------------------------------------------------------------

export interface StandSpot extends Placed {
  yaw: number
  pose: Pose
  set?: WorkerSpot['set']
  who?: string[]
  /** Set for people inside a ground floor */
  site?: DistrictId
  seated?: boolean
}

const SEATED = new Set<Pose>(['sit', 'desk', 'desk2', 'think'])
export const STANDERS: StandSpot[] = []

function huddle(x: number, z: number, turn: number, poses: Pose[]) {
  // Far enough apart that nobody's gestures reach anyone else
  const r = poses.length > 2 ? 0.88 : 0.64
  poses.forEach((pose, i) => {
    const a = turn + (i / poses.length) * Math.PI * 2
    STANDERS.push({
      x: x + Math.sin(a) * r,
      z: z + Math.cos(a) * r,
      yaw: a + Math.PI,
      pose,
    })
  })
}
// A few pairs along the street, not a crowd at every corner
huddle(11.7, -8.0, 0.4, ['talk', 'listen'])
huddle(11.9, -58.2, 1.0, ['listen', 'talk2'])
huddle(-11.7, -86.4, 0.9, ['talk2', 'listen2'])
huddle(11.8, -121.4, 0.3, ['talk', 'listen'])
huddle(7.4, 46.5, 0.6, ['talk2', 'listen'])
huddle(6.6, -214.6, 0.2, ['talk', 'listen'])
STANDERS.push(
  { x: -10.9, z: -3.2, yaw: 1.2, pose: 'phone' },
  { x: -11.8, z: -101.8, yaw: -Math.PI / 2, pose: 'phone' },
  { x: 12.2, z: -165.6, yaw: -1.9, pose: 'phone' },
)
for (const i of [1, 7, 13]) {
  const b = BENCHES[i]
  if (!b) continue
  STANDERS.push({
    x: b.x - Math.cos(b.yaw) * 0.4,
    z: b.z + Math.sin(b.yaw) * 0.4,
    yaw: b.yaw,
    pose: 'sit',
    seated: true,
  })
}
for (const id of Object.keys(SITES) as DistrictId[]) {
  const s = SITES[id]
  for (const w of LOBBIES[id].workers) {
    const [x, z] = toWorld(s, w.x, w.z)
    STANDERS.push({
      x,
      z,
      yaw: w.yaw + s.yaw,
      pose: w.pose,
      set: w.set,
      who: w.who,
      site: id,
      seated: SEATED.has(w.pose),
    })
  }
}

export interface LingerSpot extends Placed {
  yaw: number
  site?: DistrictId
}
export const LINGER: LingerSpot[] = []
for (const id of Object.keys(SITES) as DistrictId[]) {
  const s = SITES[id]
  for (const [lx, lz] of LOBBIES[id].visits) {
    const [x, z] = toWorld(s, lx, lz)
    LINGER.push({ x, z, yaw: s.yaw + Math.PI, site: id })
  }
}
for (const b of INFILL) {
  // Window shopping
  for (const k of [-0.16, 0.2]) {
    const z = b.z + b.w * k
    // Not where a café has its tables
    if (CAFES.some((c) => c.x * b.side > 0 && Math.abs(c.z - z) < 2.6)) continue
    LINGER.push({ x: b.side * 12.2, z, yaw: b.side > 0 ? W : E })
  }
}
LINGER.push(
  { x: 11.7, z: -103, yaw: W },
  { x: -11.7, z: -105.4, yaw: E },
  { x: 14.6, z: 15, yaw: E },
  { x: -14.6, z: 17, yaw: W },
  { x: 4.6, z: 33, yaw: Math.PI },
  { x: -5, z: 34, yaw: Math.PI },
  { x: 11.8, z: -2.2, yaw: 2.4 },
  { x: -11.6, z: -90.2, yaw: 2.2 },
  { x: 14.6, z: -187, yaw: E },
  { x: -14.6, z: -189, yaw: W },
  { x: 4.2, z: -204.6, yaw: 0 },
  { x: -11.4, z: -33.4, yaw: 1.9 },
  { x: 11.6, z: -90, yaw: -2 },
)

// ---------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------

export function bridgeHeight(x: number, z: number): number {
  if (z <= BRIDGE.minZ || z >= BRIDGE.maxZ || Math.abs(x) > BRIDGE.halfWidth) {
    return 0
  }
  const mid = (BRIDGE.minZ + BRIDGE.maxZ) / 2
  const u = (z - mid) / ((BRIDGE.maxZ - BRIDGE.minZ) / 2)
  return BRIDGE.rise * 0.5 * (1 + Math.cos(Math.PI * u))
}

const SITE_LIST = Object.values(SITES)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/**
 * Height of the surface underfoot. `smooth` follows the line through the middle of each stair
 * tread (for bodies); otherwise it is the exact stepped surface (for feet).
 */
export function surfaceHeight(x: number, z: number, smooth = true): number {
  const b = bridgeHeight(x, z)
  if (b > 0) return b
  for (const s of SITE_LIST) {
    if (Math.abs(z - s.z) > 18 || Math.abs(x - s.x) > 20) continue
    if (s.round) {
      const r = Math.hypot(x - s.x, z - s.z)
      const [a, b1, c] = ROTUNDA.steps
      if (r > c + TREAD) continue
      if (smooth)
        return FLOOR_Y * clamp01((c + TREAD / 2 - r) / (c - a + TREAD))
      return r <= a ? FLOOR_Y : r <= b1 ? 0.3 : r <= c ? 0.15 : 0
    }
    const [lx, lz] = toLocal(s, x, z)
    if (Math.abs(lx) > porchHalf(s.id) || lz < -s.bd) continue
    if (lz > PORCH_DEPTH + 3 * TREAD) continue
    if (smooth) {
      return FLOOR_Y * clamp01((PORCH_DEPTH + 2.5 * TREAD - lz) / (3 * TREAD))
    }
    return lz <= PORCH_DEPTH
      ? FLOOR_Y
      : lz <= PORCH_DEPTH + TREAD
        ? 0.3
        : lz <= PORCH_DEPTH + 2 * TREAD
          ? 0.15
          : 0
  }
  return 0
}

/** Underside of the ceiling when (x, z) is inside a ground floor, else null. */
export function ceilingAt(x: number, z: number): number | null {
  for (const s of SITE_LIST) {
    if (Math.abs(z - s.z) > 18 || Math.abs(x - s.x) > 20) continue
    const l = LOBBIES[s.id]
    if (s.round) {
      if (Math.hypot(x - s.x, z - s.z) < ROTUNDA.glass) return FLOOR_Y + l.h
      continue
    }
    const [lx, lz] = toLocal(s, x, z)
    if (Math.abs(lx) < l.w / 2 && lz < 0 && lz > -l.d) return FLOOR_Y + l.h
  }
  return null
}

/** Site whose ground floor contains (x, z). */
export function lobbyAt(x: number, z: number): DistrictId | null {
  for (const s of SITE_LIST) {
    if (Math.abs(z - s.z) > 18 || Math.abs(x - s.x) > 20) continue
    if (s.round) {
      if (Math.hypot(x - s.x, z - s.z) < ROTUNDA.glass) return s.id
      continue
    }
    const l = LOBBIES[s.id]
    const [lx, lz] = toLocal(s, x, z)
    if (Math.abs(lx) < l.w / 2 && lz < 0 && lz > -l.d) return s.id
  }
  return null
}

/** Paved rectangles: [minX, maxX, minZ, maxZ]. Pedestrians stay on these. */
export const PAVED: [number, number, number, number][] = [
  // Pavements, the length of the street
  [STREET.half, STREET.buildingLine + 0.2, -177, 6],
  [-STREET.buildingLine - 0.2, -STREET.half, -177, 6],
  // Arrival plaza and the far forecourt
  [-21, 21, 6, 57],
  [-19, 19, -223, -177],
  // Forecourts of the set-back landmarks
  [-25.9, -13, LOTS.L1 - 10.4, LOTS.L1 + 10.4],
  [13, 17.2, LOTS.L2 - 9, LOTS.L2 + 9],
  [-17.2, -13, LOTS.L3 - 10, LOTS.L3 + 10],
  [13, 17.2, LOTS.L4 - 9.4, LOTS.L4 + 9.4],
]

export function isPaved(x: number, z: number): boolean {
  for (const [x0, x1, z0, z1] of PAVED) {
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true
  }
  return lobbyAt(x, z) !== null
}

/** Anything a car may drive on, grown by `pad` metres. */
export function isRoad(x: number, z: number, pad = 0.35): boolean {
  if (
    Math.abs(x) < STREET.half + pad &&
    z < STREET.zSouth &&
    z > STREET.zNorth
  ) {
    return true
  }
  for (const r of Object.values(ROUNDABOUTS)) {
    if (Math.hypot(x - r.x, z - r.z) < r.outer + pad) return true
  }
  return false
}

export function crosswalkAt(x: number, z: number, margin = 0): number {
  if (Math.abs(x) > STREET.half + 0.5) return -1
  return CROSSWALKS.findIndex((c) => Math.abs(c - z) < CROSSWALK_HALF + margin)
}

/** Closed centre line of the traffic loop: up one side, round, and back down the other. */
export function carLoop(): [number, number][] {
  const pts: [number, number][] = []
  const { north, south } = ROUNDABOUTS
  const rad = Math.PI / 180
  for (let z = 0; z >= -172; z -= 2) pts.push([STREET.lane, z])
  for (let a = 40; a <= 320; a += 10) {
    pts.push([
      north.x + north.lane * Math.sin(a * rad),
      north.z + north.lane * Math.cos(a * rad),
    ])
  }
  for (let z = -172; z <= 0; z += 2) pts.push([-STREET.lane, z])
  for (let a = 40; a <= 320; a += 10) {
    pts.push([
      south.x - south.lane * Math.sin(a * rad),
      south.z - south.lane * Math.cos(a * rad),
    ])
  }
  return pts
}

// ---------------------------------------------------------------------------
// Colliders
// ---------------------------------------------------------------------------

export const BOX_COLLIDERS: BoxCollider[] = []
export const CIRCLE_COLLIDERS: CircleCollider[] = []

function localBox(
  s: Site,
  id: string,
  kind: ObstacleKind,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  extra: Partial<ColliderBase> = {},
) {
  const a = toWorld(s, x0, z0)
  const b = toWorld(s, x1, z1)
  BOX_COLLIDERS.push({
    id,
    kind,
    minX: Math.min(a[0], b[0]),
    maxX: Math.max(a[0], b[0]),
    minZ: Math.min(a[1], b[1]),
    maxZ: Math.max(a[1], b[1]),
    ...extra,
  })
}

const circle = (
  id: string,
  kind: ObstacleKind,
  x: number,
  z: number,
  radius: number,
  extra: Partial<ColliderBase> = {},
) => CIRCLE_COLLIDERS.push({ id, kind, x, z, radius, ...extra })

for (const s of SITE_LIST) {
  const l = LOBBIES[s.id]
  if (s.round) {
    circle(`bldg-${s.id}`, 'building', s.x, s.z, 8.0, {
      mode: 'drone',
      blocksCamera: true,
    })
    // Glass drum, open at the door
    const n = 96
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const lx = Math.sin(a) * ROTUNDA.glass
      const lz = Math.cos(a) * ROTUNDA.glass
      if (lz > 0 && Math.abs(lx) < DOOR_HALF + 0.1) continue
      const [x, z] = toWorld(s, lx, lz)
      circle(`drum-${i}`, 'glass', x, z, 0.22, { mode: 'walker' })
    }
    for (let i = 0; i < ROTUNDA.columnCount; i++) {
      const a = ((i + 0.5) / ROTUNDA.columnCount) * Math.PI * 2
      const [x, z] = toWorld(
        s,
        Math.sin(a) * ROTUNDA.columns,
        Math.cos(a) * ROTUNDA.columns,
      )
      circle(`rotunda-col-${i}`, 'building', x, z, 0.4, { mode: 'walker' })
    }
  } else {
    const hw = s.bw / 2
    const lw = l.w / 2
    // Drones stay outside; people walk in through the door
    localBox(s, `bldg-${s.id}`, 'building', -hw, hw, -s.bd, PORCH_DEPTH, {
      mode: 'drone',
    })
    localBox(s, `${s.id}-pier-l`, 'building', -hw, -lw, -s.bd, 0, {
      mode: 'walker',
      blocksCamera: true,
    })
    localBox(s, `${s.id}-pier-r`, 'building', lw, hw, -s.bd, 0, {
      mode: 'walker',
      blocksCamera: true,
    })
    localBox(s, `${s.id}-core`, 'building', -lw, lw, -s.bd, -l.d, {
      mode: 'walker',
      blocksCamera: true,
    })
    localBox(s, `${s.id}-glass-l`, 'glass', -lw, -DOOR_HALF, -0.1, 0.1, {
      mode: 'walker',
    })
    localBox(s, `${s.id}-glass-r`, 'glass', DOOR_HALF, lw, -0.1, 0.1, {
      mode: 'walker',
    })
    // The sides of the raised porch and the base of the building beside it
    const ph = porchHalf(s.id)
    for (const k of [-1, 1]) {
      const a = k * ph
      localBox(
        s,
        `${s.id}-porch-${k}`,
        'prop',
        Math.min(a, a + k * 0.08),
        Math.max(a, a + k * 0.08),
        0,
        PORCH_DEPTH + 2 * TREAD,
        { groundOnly: true },
      )
    }
  }
  if (!s.round) {
    // Canopy columns at the corners of the porch
    for (const k of [-1, 1]) {
      const [x, z] = toWorld(
        s,
        k * (porchHalf(s.id) - 0.25),
        PORCH_DEPTH - 0.25,
      )
      circle(`${s.id}-column-${k}`, 'pole', x, z, 0.16, { mode: 'walker' })
    }
  }
  for (const [i, it] of l.items.entries()) {
    if (!it.solid) continue
    const [x, z] = toWorld(s, it.x, it.z)
    const id = `${s.id}-${it.m}-${i}`
    const turn = (it.yaw ?? 0) + s.yaw
    const quarter = Math.abs(Math.sin(turn * 2)) < 0.02
    if (Array.isArray(it.solid) && quarter) {
      const swap = Math.abs(Math.sin(turn)) > 0.5
      const hx = swap ? it.solid[1] : it.solid[0]
      const hz = swap ? it.solid[0] : it.solid[1]
      BOX_COLLIDERS.push({
        id,
        kind: 'furniture',
        mode: 'walker',
        minX: x - hx,
        maxX: x + hx,
        minZ: z - hz,
        maxZ: z + hz,
      })
    } else {
      const r = Array.isArray(it.solid) ? Math.max(...it.solid) : it.solid
      circle(id, 'furniture', x, z, r, { mode: 'walker' })
    }
  }
}

for (const b of INFILL) {
  const x0 = b.side > 0 ? STREET.buildingLine : -STREET.buildingLine - b.d
  BOX_COLLIDERS.push({
    id: `infill-${b.id}`,
    kind: 'building',
    minX: x0,
    maxX: x0 + b.d,
    minZ: b.z - b.w / 2,
    maxZ: b.z + b.w / 2,
    blocksCamera: true,
  })
}

STANDERS.forEach((p, i) => {
  if (p.seated && p.site) return // already covered by the chair
  circle(`person-${i}`, 'person', p.x, p.z, 0.34, {
    mode: 'walker',
    groundOnly: true,
  })
})
TREES.forEach((t, i) => circle(`tree-${i}`, 'tree', t.x, t.z, t.trunk))
LAMPS.forEach((l, i) => circle(`lamp-${i}`, 'lamp', l.x, l.z, 0.2))
SIGNPOSTS.forEach((p, i) => circle(`sign-${i}`, 'pole', p.x, p.z, 0.12))
BOLLARDS.forEach((p, i) =>
  circle(`bollard-${i}`, 'prop', p.x, p.z, 0.12, { groundOnly: true }),
)
BINS.forEach((p, i) =>
  circle(`bin-${i}`, 'prop', p.x, p.z, 0.28, { groundOnly: true }),
)
HYDRANTS.forEach((p, i) =>
  circle(`hydrant-${i}`, 'prop', p.x, p.z, 0.3, { groundOnly: true }),
)
const footprint = (
  id: string,
  x: number,
  z: number,
  yaw: number,
  hx: number,
  hz: number,
) => {
  const swap = Math.abs(Math.sin(yaw)) > 0.5
  const ax = swap ? hz : hx
  const az = swap ? hx : hz
  BOX_COLLIDERS.push({
    id,
    kind: 'prop',
    groundOnly: true,
    minX: x - ax,
    maxX: x + ax,
    minZ: z - az,
    maxZ: z + az,
  })
}
BENCHES.forEach((b, i) => footprint(`bench-${i}`, b.x, b.z, b.yaw, 0.95, 0.34))
PLANTERS.forEach((p, i) =>
  footprint(`planter-${i}`, p.x, p.z, p.yaw, 0.98, 0.36),
)
BIKE_RACKS.forEach((b, i) =>
  footprint(`bikes-${i}`, b.x, b.z, b.yaw, 0.85, 1.5),
)
CAFES.forEach((c, i) => {
  circle(`cafe-${i}`, 'prop', c.x, c.z, 0.98, { groundOnly: true })
  const { x: px, z: pz } = parasolAt(c)
  circle(`parasol-pole-${i}`, 'pole', px, pz, 0.16, { groundOnly: true })
  circle(`parasol-${i}`, 'parasol', px, pz, PARASOL_RADIUS - 0.25, {
    mode: 'drone',
  })
})
PARKED.forEach((p, i) => {
  if (p.empty) return
  BOX_COLLIDERS.push({
    id: `parked-${i}`,
    kind: 'prop',
    groundOnly: true,
    minX: p.side * BAY.x - 1.15,
    maxX: p.side * BAY.x + 1.15,
    minZ: p.z - 2.5,
    maxZ: p.z + 2.5,
  })
})
PARKED.forEach((p, i) =>
  circle(
    `charger-${i}`,
    'prop',
    p.side * (BAY.x + BAY.halfW + 0.1),
    p.z - p.side * 2.3,
    0.2,
    { groundOnly: true },
  ),
)
circle('fountain', 'prop', ROUNDABOUTS.south.x, ROUNDABOUTS.south.z, 5.0, {
  groundOnly: true,
})
circle(
  'sculpture',
  'sculpture',
  ROUNDABOUTS.south.x,
  ROUNDABOUTS.south.z,
  1.75,
  {
    mode: 'drone',
  },
)
circle('flowerbed', 'prop', ROUNDABOUTS.north.x, ROUNDABOUTS.north.z, 4.4, {
  groundOnly: true,
})
/** Rocket nozzle display beside the foundry */
export const NOZZLE: Placed = (() => {
  const [x, z] = toWorld(SITES.mechanical, -10.5, -1.4)
  return { x, z }
})()
circle('nozzle', 'sculpture', NOZZLE.x, NOZZLE.z, 1.25)

// Dock marker posts
export const DOCK_POSTS: Record<DistrictId, Placed> = {
  about: { x: 3.4, z: 40 },
  highlights: { x: -10.8, z: LOTS.L1 - 3.4 },
  software: { x: 10.8, z: LOTS.L2 + 3.4 },
  mechanical: { x: -10.8, z: LOTS.L3 - 3.4 },
  academics: { x: 10.8, z: LOTS.L4 + 3.4 },
  blog: { x: -3.4, z: -209 },
}
for (const [id, p] of Object.entries(DOCK_POSTS)) {
  circle(`post-${id}`, 'prop', p.x, p.z, 0.2, { groundOnly: true })
}
// Bridge parapets and the banks either side of them
for (const k of [-1, 1]) {
  BOX_COLLIDERS.push({
    id: `parapet-${k}`,
    kind: 'prop',
    groundOnly: true,
    minX: k > 0 ? 12.45 : -13,
    maxX: k > 0 ? 13 : -12.45,
    minZ: -113,
    maxZ: -95,
  })
}

// ---------------------------------------------------------------------------
// Fast lookup
// ---------------------------------------------------------------------------

const CELL = 8
export class ColliderIndex {
  private boxes = new Map<number, BoxCollider[]>()
  private circles = new Map<number, CircleCollider[]>()
  private static none: never[] = []

  constructor(
    boxes: readonly BoxCollider[],
    circles: readonly CircleCollider[],
    margin = 1.4,
  ) {
    const put = <T>(m: Map<number, T[]>, z0: number, z1: number, v: T) => {
      const a = Math.floor((z0 - margin) / CELL)
      const b = Math.floor((z1 + margin) / CELL)
      for (let i = a; i <= b; i++) {
        const l = m.get(i)
        if (l) l.push(v)
        else m.set(i, [v])
      }
    }
    for (const b of boxes) put(this.boxes, b.minZ, b.maxZ, b)
    for (const c of circles)
      put(this.circles, c.z - c.radius, c.z + c.radius, c)
  }

  boxesNear(z: number): readonly BoxCollider[] {
    return this.boxes.get(Math.floor(z / CELL)) ?? ColliderIndex.none
  }

  circlesNear(z: number): readonly CircleCollider[] {
    return this.circles.get(Math.floor(z / CELL)) ?? ColliderIndex.none
  }
}

export const COLLIDERS = new ColliderIndex(BOX_COLLIDERS, CIRCLE_COLLIDERS)
