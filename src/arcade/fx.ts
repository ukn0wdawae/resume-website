// Particles: clash sparks from the battle tops, and dust drifting through the room's light.
import * as THREE from 'three'
import { dotTexture } from './textures'
import { rng } from './util'

/* ------------------------------------------------------------------ sparks */

export interface Sparks {
  points: THREE.Points
  burst: (at: THREE.Vector3, count: number, color: THREE.ColorRepresentation, speed?: number) => void
  update: (dt: number) => void
}

export function createSparks(max = 220): Sparks {
  const pos = new Float32Array(max * 3)
  const col = new Float32Array(max * 3)
  const vel = new Float32Array(max * 3)
  const life = new Float32Array(max)
  const base = new Float32Array(max * 3)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const mat = new THREE.PointsMaterial({
    size: 0.09,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  let next = 0
  const c = new THREE.Color()
  const r = rng(99)

  return {
    points,
    burst(at, count, color, speed = 2.4) {
      c.set(color)
      for (let n = 0; n < count; n++) {
        const i = next
        next = (next + 1) % max
        pos[i * 3] = at.x
        pos[i * 3 + 1] = at.y
        pos[i * 3 + 2] = at.z
        const th = r() * Math.PI * 2
        const up = 0.3 + r() * 0.9
        const sp = speed * (0.4 + r() * 0.8)
        vel[i * 3] = Math.cos(th) * sp
        vel[i * 3 + 1] = up * sp
        vel[i * 3 + 2] = Math.sin(th) * sp
        life[i] = 0.5 + r() * 0.5
        base[i * 3] = c.r * 3
        base[i * 3 + 1] = c.g * 3
        base[i * 3 + 2] = c.b * 3
      }
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) {
          col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0
          continue
        }
        life[i] -= dt
        vel[i * 3 + 1] -= 6 * dt
        pos[i * 3] += vel[i * 3] * dt
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt
        const f = Math.max(0, life[i]) * 1.6
        col[i * 3] = base[i * 3] * f
        col[i * 3 + 1] = base[i * 3 + 1] * f
        col[i * 3 + 2] = base[i * 3 + 2] * f
      }
      geo.attributes.position.needsUpdate = true
      geo.attributes.color.needsUpdate = true
    },
  }
}

/* ------------------------------------------------------------------ dust motes */

export function createMotes(count = 140) {
  const r = rng(42)
  const pos = new Float32Array(count * 3)
  const speed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    pos[i * 3] = -4.8 + r() * 9.6
    pos[i * 3 + 1] = r() * 6
    pos[i * 3 + 2] = -4.8 + r() * 9.6
    speed[i] = 0.05 + r() * 0.15
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const mat = new THREE.PointsMaterial({
    size: 0.05,
    map: dotTexture(),
    color: new THREE.Color('#ffd7a5').multiplyScalar(1.2),
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  return {
    points,
    update(t: number, dt: number) {
      for (let i = 0; i < count; i++) {
        pos[i * 3 + 1] += speed[i] * dt
        pos[i * 3] += Math.sin(t * 0.5 + i) * 0.03 * dt
        if (pos[i * 3 + 1] > 6) pos[i * 3 + 1] = 0
      }
      geo.attributes.position.needsUpdate = true
    },
  }
}
