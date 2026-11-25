// Procedural Three.js geometry & texture kit (ported & typed from threejs-scene).
// Units are metres; +Y is up.
import * as THREE from 'three'
import { chunkOf } from './batch'

/** Seeded random numbers in [0, 1). Identical seed -> identical campus on every load. */
export function rng(seed = 1): () => number {
  let s = seed >>> 0 || 1
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

export interface CanvasTexOptions {
  srgb?: boolean
  repeat?: [number, number] | null
  aniso?: number
}

/**
 * Procedural texture drawn via 2D Canvas API (with automatic DataTexture fallback
 * when executed in a headless Node/DOM unit-test environment without 2D canvas).
 */
export function canvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  { srgb = true, repeat = null, aniso = 8 }: CanvasTexOptions = {},
): THREE.Texture {
  let tex: THREE.Texture
  const canUseDomCanvas =
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function'

  if (canUseDomCanvas) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')
    if (ctx) {
      draw(ctx, w, h)
      tex = new THREE.CanvasTexture(c)
    } else {
      const data = new Uint8Array(w * h * 4).fill(200)
      tex = new THREE.DataTexture(data, w, h)
      tex.needsUpdate = true
    }
  } else {
    const data = new Uint8Array(w * h * 4).fill(200)
    tex = new THREE.DataTexture(data, w, h)
    tex.needsUpdate = true
  }

  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeat[0], repeat[1])
  }
  tex.anisotropy = aniso
  return tex
}

const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/** Matrix for a part at (x, y, z), turned `angle` radians about +Y, scaled (sx, sy, sz). */
export function place(
  x: number,
  y: number,
  z: number,
  angle = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Matrix4 {
  _q.setFromAxisAngle(UP, angle)
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz))
}

export interface KitPartOptions {
  cast?: boolean
  receive?: boolean
  depth?: THREE.Material
  noAO?: boolean
}

interface KitEntry {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  mats: THREE.Matrix4[]
  colors: THREE.Color[]
  opts: KitPartOptions
}

/**
 * Collects instance matrices per named part, then builds one InstancedMesh per part
 * (keeping the entire campus well under 200 draw calls!).
 */
export class Kit {
  private parts = new Map<string, KitEntry>()

  def(
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    opts: KitPartOptions = {},
  ): this {
    if (!this.parts.has(name)) {
      this.parts.set(name, {
        geometry,
        material,
        mats: [],
        colors: [],
        opts,
      })
    }
    return this
  }

  add(name: string, matrix: THREE.Matrix4, color?: THREE.Color): void {
    const p = this.parts.get(name)
    if (!p) throw new Error(`Kit: undefined part "${name}"`)
    p.mats.push(matrix)
    if (color) p.colors.push(color)
  }

  build(group: THREE.Group): Record<string, THREE.InstancedMesh> {
    const meshes: Record<string, THREE.InstancedMesh> = {}
    group.updateWorldMatrix(true, false)
    const v = new THREE.Vector3()
    for (const [name, p] of this.parts) {
      if (!p.mats.length) continue
      const tinted = p.colors.length === p.mats.length
      // Split along the street so out-of-view stretches are culled
      const chunks = new Map<number, number[]>()
      p.mats.forEach((mm, i) => {
        const k = chunkOf(
          v.setFromMatrixPosition(mm).applyMatrix4(group.matrixWorld).z,
        )
        const l = chunks.get(k)
        if (l) l.push(i)
        else chunks.set(k, [i])
      })
      for (const idx of chunks.values()) {
        const m = new THREE.InstancedMesh(p.geometry, p.material, idx.length)
        idx.forEach((src, i) => {
          m.setMatrixAt(i, p.mats[src])
          if (tinted) m.setColorAt(i, p.colors[src])
        })
        m.castShadow = p.opts.cast !== false
        m.receiveShadow = p.opts.receive !== false
        if (p.opts.depth) m.customDepthMaterial = p.opts.depth
        if (p.opts.noAO) m.userData.noAO = true
        m.name = name
        m.computeBoundingSphere()
        group.add(m)
        meshes[name] = m
      }
    }
    return meshes
  }
}

/** Lathe from [radius, height] pairs: columns with entasis, domes, lamp posts, nozzles. */
export function lathe(
  points: [number, number][],
  segs = 24,
): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segs,
  )
}

/** Points along a circle in the XZ plane; angle 0 is +Z, turning toward +X. */
export function arc(
  cx: number,
  cz: number,
  r: number,
  a0: number,
  a1: number,
  n: number,
): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    pts.push([cx + Math.sin(a) * r, cz + Math.cos(a) * r])
  }
  return pts
}

const norm2 = (x: number, z: number): [number, number] => {
  const l = Math.hypot(x, z) || 1
  return [x / l, z / l]
}

export interface SweepOptions {
  closed?: boolean
  y?: number
  side?: 1 | -1
  uvScale?: number
}

/**
 * Sweep a 2D profile `[[outwardOffset, height], ...]` along a polyline path in XZ
 * with mitred corners: cornices, kerbs, steps, parapets, canal walls.
 */
export function sweep(
  profile: [number, number][],
  path: [number, number][],
  { closed = false, y = 0, side = 1, uvScale = 4 }: SweepOptions = {},
): THREE.BufferGeometry {
  const n = path.length
  let s: number = side
  if (closed) {
    let area = 0
    for (let i = 0; i < n; i++) {
      const [x0, z0] = path[i]
      const [x1, z1] = path[(i + 1) % n]
      area += x0 * z1 - x1 * z0
    }
    s = area > 0 ? -1 : 1
  }

  const dirs: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const prev = closed ? path[(i - 1 + n) % n] : path[Math.max(i - 1, 0)]
    const next = closed ? path[(i + 1) % n] : path[Math.min(i + 1, n - 1)]
    const cur = path[i]
    const d0 = norm2(cur[0] - prev[0], cur[1] - prev[1])
    const d1 = norm2(next[0] - cur[0], next[1] - cur[1])
    const a = i === 0 && !closed ? d1 : d0
    const b = i === n - 1 && !closed ? d0 : d1
    const n0: [number, number] = [-a[1] * s, a[0] * s]
    const n1: [number, number] = [-b[1] * s, b[0] * s]
    const m = norm2(n0[0] + n1[0], n0[1] + n1[1])
    const k = 1 / Math.max(m[0] * n1[0] + m[1] * n1[1], 0.3)
    dirs.push([m[0] * k, m[1] * k])
  }

  const pos: number[] = []
  const idx: number[] = []
  const rings = closed ? n + 1 : n

  for (let k = 0; k < profile.length - 1; k++) {
    const base = pos.length / 3
    for (let r = 0; r < rings; r++) {
      const i = r % n
      const [px, pz] = path[i]
      const [dx, dz] = dirs[i]
      for (const [o, h] of [profile[k], profile[k + 1]]) {
        pos.push(px + dx * o, y + h, pz + dz * o)
      }
    }
    for (let r = 0; r < rings - 1; r++) {
      const a = base + r * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3
      if (s > 0) idx.push(a, c, b, b, c, d)
      else idx.push(a, b, c, b, d, c)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const uv: number[] = []
  for (let i = 0; i < pos.length; i += 3) {
    uv.push((pos[i] + pos[i + 2]) / uvScale, pos[i + 1] / uvScale)
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}
