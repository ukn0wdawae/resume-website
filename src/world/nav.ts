// Walkable-space grid with A* and string pulling. One grid per kind of traveller, all built from
// the same colliders the physics uses, so a planned path never runs through anything solid.
import { WORLD_BOUNDS } from './constants'
import {
  BOX_COLLIDERS,
  BRIDGE,
  CANAL_ZONE,
  CIRCLE_COLLIDERS,
  crosswalkAt,
  isPaved,
  isRoad,
  type Placed,
} from './layout'

export type Traveller = 'npc' | 'walker' | 'drone'

const CELL = 0.4
const NX = Math.round((WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX) / CELL)
const NZ = Math.round((WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ) / CELL)
const N = NX * NZ

const cellX = (x: number) => Math.floor((x - WORLD_BOUNDS.minX) / CELL)
const cellZ = (z: number) => Math.floor((z - WORLD_BOUNDS.minZ) / CELL)
const centerX = (i: number) => WORLD_BOUNDS.minX + (i + 0.5) * CELL
const centerZ = (j: number) => WORLD_BOUNDS.minZ + (j + 0.5) * CELL

const RADIUS: Record<Traveller, number> = {
  npc: 0.4,
  walker: 0.58,
  drone: 1.12,
}

export class NavGrid {
  /** 0 = blocked, otherwise the cost of crossing the cell */
  readonly cost = new Float32Array(N)
  private g = new Float32Array(N)
  private from = new Int32Array(N)
  private stamp = new Int32Array(N)
  private closed = new Int32Array(N)
  private run = 0

  constructor(readonly who: Traveller) {
    const solid = new Uint8Array(N)
    const r = RADIUS[who]
    const mode = who === 'drone' ? 'drone' : 'walker'
    const applies = (c: { mode?: string; groundOnly?: boolean }) =>
      c.mode ? c.mode === mode : !(c.groundOnly && who === 'drone')

    for (const b of BOX_COLLIDERS) {
      if (!applies(b)) continue
      const i0 = Math.max(0, cellX(b.minX - r))
      const i1 = Math.min(NX - 1, cellX(b.maxX + r))
      const j0 = Math.max(0, cellZ(b.minZ - r))
      const j1 = Math.min(NZ - 1, cellZ(b.maxZ + r))
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const dx = Math.max(b.minX - centerX(i), 0, centerX(i) - b.maxX)
          const dz = Math.max(b.minZ - centerZ(j), 0, centerZ(j) - b.maxZ)
          if (dx * dx + dz * dz < r * r) solid[j * NX + i] = 1
        }
      }
    }
    for (const c of CIRCLE_COLLIDERS) {
      if (!applies(c)) continue
      const R = c.radius + r
      const i0 = Math.max(0, cellX(c.x - R))
      const i1 = Math.min(NX - 1, cellX(c.x + R))
      const j0 = Math.max(0, cellZ(c.z - R))
      const j1 = Math.min(NZ - 1, cellZ(c.z + R))
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (Math.hypot(centerX(i) - c.x, centerZ(j) - c.z) < R) {
            solid[j * NX + i] = 1
          }
        }
      }
    }

    const dist = this.clearance(solid)
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const k = j * NX + i
        if (solid[k]) continue
        const x = centerX(i)
        const z = centerZ(j)
        let cost = 1
        if (who === 'drone') {
          // Fly down the middle of the street
          cost = Math.abs(x) < 2.6 ? 1 : 1.5
        } else {
          const overCanal =
            z > CANAL_ZONE.minZ - 0.6 &&
            z < CANAL_ZONE.maxZ + 0.6 &&
            Math.abs(x) > BRIDGE.halfWidth - 1.1
          if (overCanal) continue
          // People keep clear of the kerb line as well as the road
          const road = isRoad(x, z, who === 'npc' ? 0.6 : 0.35)
          if (who === 'npc') {
            if (road && crosswalkAt(x, z, -0.3) < 0) continue
            if (!road && !isPaved(x, z)) continue
          } else if (road && crosswalkAt(x, z) < 0) {
            cost = 5
          } else if (!isPaved(x, z)) {
            cost = 1.6
          }
        }
        // Prefer a little breathing room over scraping along edges
        cost += Math.max(0, 1.2 - dist[k]) * 1.4
        this.cost[k] = cost
      }
    }
  }

  /** Chamfer distance (m) to the nearest blocked cell. */
  private clearance(solid: Uint8Array): Float32Array {
    const d = new Float32Array(N)
    const D = CELL * Math.SQRT2
    for (let k = 0; k < N; k++) d[k] = solid[k] ? 0 : 1e6
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const k = j * NX + i
        if (i > 0) d[k] = Math.min(d[k], d[k - 1] + CELL)
        if (j > 0) {
          d[k] = Math.min(d[k], d[k - NX] + CELL)
          if (i > 0) d[k] = Math.min(d[k], d[k - NX - 1] + D)
          if (i < NX - 1) d[k] = Math.min(d[k], d[k - NX + 1] + D)
        }
      }
    }
    for (let j = NZ - 1; j >= 0; j--) {
      for (let i = NX - 1; i >= 0; i--) {
        const k = j * NX + i
        if (i < NX - 1) d[k] = Math.min(d[k], d[k + 1] + CELL)
        if (j < NZ - 1) {
          d[k] = Math.min(d[k], d[k + NX] + CELL)
          if (i > 0) d[k] = Math.min(d[k], d[k + NX - 1] + D)
          if (i < NX - 1) d[k] = Math.min(d[k], d[k + NX + 1] + D)
        }
      }
    }
    return d
  }

  costAt(x: number, z: number): number {
    const i = cellX(x)
    const j = cellZ(z)
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return 0
    return this.cost[j * NX + i]
  }

  isFree(x: number, z: number): boolean {
    return this.costAt(x, z) > 0
  }

  /** Closest open cell, searching outward. */
  private nearestFree(x: number, z: number): number {
    const ci = Math.max(0, Math.min(NX - 1, cellX(x)))
    const cj = Math.max(0, Math.min(NZ - 1, cellZ(z)))
    if (this.cost[cj * NX + ci] > 0) return cj * NX + ci
    for (let r = 1; r < 40; r++) {
      let best = -1
      let bestD = Infinity
      for (let j = cj - r; j <= cj + r; j++) {
        if (j < 0 || j >= NZ) continue
        for (let i = ci - r; i <= ci + r; i++) {
          if (i < 0 || i >= NX) continue
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue
          const k = j * NX + i
          if (this.cost[k] <= 0) continue
          const d = (centerX(i) - x) ** 2 + (centerZ(j) - z) ** 2
          if (d < bestD) {
            bestD = d
            best = k
          }
        }
      }
      if (best >= 0) return best
    }
    return -1
  }

  /** Waypoints from a to b (excluding a), or null if there is no way through. */
  find(ax: number, az: number, bx: number, bz: number): Placed[] | null {
    const start = this.nearestFree(ax, az)
    const goal = this.nearestFree(bx, bz)
    if (start < 0 || goal < 0) return null
    const run = ++this.run
    const gi = goal % NX
    const gj = (goal / NX) | 0
    const h = (k: number) => {
      const dx = Math.abs((k % NX) - gi)
      const dz = Math.abs(((k / NX) | 0) - gj)
      return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)) * CELL
    }

    const heap: number[] = []
    const key: number[] = []
    const push = (k: number, f: number) => {
      let i = heap.length
      heap.push(k)
      key.push(f)
      while (i > 0) {
        const p = (i - 1) >> 1
        if (key[p] <= key[i]) break
        ;[key[p], key[i]] = [key[i], key[p]]
        ;[heap[p], heap[i]] = [heap[i], heap[p]]
        i = p
      }
    }
    const pop = () => {
      const top = heap[0]
      const lk = heap.pop() as number
      const lf = key.pop() as number
      if (heap.length) {
        heap[0] = lk
        key[0] = lf
        let i = 0
        for (;;) {
          const l = i * 2 + 1
          if (l >= heap.length) break
          const c = l + 1 < heap.length && key[l + 1] < key[l] ? l + 1 : l
          if (key[c] >= key[i]) break
          ;[key[c], key[i]] = [key[i], key[c]]
          ;[heap[c], heap[i]] = [heap[i], heap[c]]
          i = c
        }
      }
      return top
    }

    this.g[start] = 0
    this.stamp[start] = run
    this.from[start] = -1
    push(start, h(start))
    let found = false
    while (heap.length) {
      const k = pop()
      if (this.closed[k] === run) continue
      this.closed[k] = run
      if (k === goal) {
        found = true
        break
      }
      const i = k % NX
      const j = (k / NX) | 0
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue
          const ni = i + di
          const nj = j + dj
          if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue
          const n = nj * NX + ni
          const c = this.cost[n]
          if (c <= 0 || this.closed[n] === run) continue
          // No cutting across blocked corners
          if (
            di &&
            dj &&
            (!this.cost[j * NX + ni] || !this.cost[nj * NX + i])
          ) {
            continue
          }
          const g =
            this.g[k] +
            (di && dj ? Math.SQRT2 : 1) * CELL * (c + this.cost[k]) * 0.5
          if (this.stamp[n] !== run || g < this.g[n]) {
            this.g[n] = g
            this.stamp[n] = run
            this.from[n] = k
            push(n, g + h(n))
          }
        }
      }
    }
    if (!found) return null

    const cells: number[] = []
    for (let k = goal; k >= 0; k = this.from[k]) cells.push(k)
    cells.reverse()
    return this.pull(cells, bx, bz)
  }

  /** Straightens the cell path wherever there is a clear line that is no costlier. */
  private pull(cells: number[], bx: number, bz: number): Placed[] {
    const pts = cells.map((k) => ({
      x: centerX(k % NX),
      z: centerZ((k / NX) | 0),
      c: this.cost[k],
    }))
    const out: Placed[] = []
    let i = 0
    while (i < pts.length - 1) {
      let worst = pts[i].c
      let j = i + 1
      let best = i + 1
      for (; j < pts.length && j - i < 160; j++) {
        worst = Math.max(worst, pts[j].c)
        if (this.lineClear(pts[i], pts[j], worst + 0.25)) best = j
        else if (j - best > 14) break
      }
      out.push({ x: pts[best].x, z: pts[best].z })
      i = best
    }
    if (this.isFree(bx, bz)) {
      if (out.length) out[out.length - 1] = { x: bx, z: bz }
      else out.push({ x: bx, z: bz })
    }
    return out
  }

  lineClear(a: Placed, b: Placed, maxCost = Infinity): boolean {
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const n = Math.max(1, Math.ceil(len / 0.18))
    for (let i = 0; i <= n; i++) {
      const c = this.costAt(
        a.x + ((b.x - a.x) * i) / n,
        a.z + ((b.z - a.z) * i) / n,
      )
      if (c <= 0 || c > maxCost) return false
    }
    return true
  }
}

const grids = new Map<Traveller, NavGrid>()
export function navGrid(who: Traveller): NavGrid {
  let g = grids.get(who)
  if (!g) {
    g = new NavGrid(who)
    grids.set(who, g)
  }
  return g
}
