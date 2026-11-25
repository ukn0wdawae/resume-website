// One-shot impact effects: spark streaks, a flash, a puff of smoke, and shaken-loose leaves.
import * as THREE from 'three'
import { surfaceHeight } from './layout'
import { radialTexture } from './materials'
import type { Impact } from './physics'

export interface EffectsController {
  group: THREE.Group
  /** Sparks currently in flight (exposed for tests) */
  readonly activeSparks: number
  burst: (impact: Impact) => void
  update: (dt: number) => void
  dispose: () => void
}

const SPARKS = 320
const LEAVES = 72
const PUFFS = 14

export function createEffects(): EffectsController {
  const group = new THREE.Group()
  group.name = 'effects'
  const trash: { dispose: () => void }[] = []

  // Sparks: each is a streak from where it is to where it just was
  const pos = new Float32Array(SPARKS * 6)
  const col = new Float32Array(SPARKS * 6)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  const lines = new THREE.LineSegments(geo, lineMat)
  lines.frustumCulled = false
  lines.userData.noAO = true
  lines.visible = false
  group.add(lines)
  trash.push(geo, lineMat)
  const sparks = Array.from({ length: SPARKS }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    life: 0,
    max: 1,
  }))
  let nextSpark = 0
  let alive = 0

  // Flash
  const flashTex = radialTexture([
    [0, 'rgba(255,250,235,1)'],
    [0.2, 'rgba(255,214,140,0.7)'],
    [0.55, 'rgba(255,150,50,0.16)'],
    [1, 'rgba(255,120,30,0)'],
  ])
  const flashMat = new THREE.SpriteMaterial({
    map: flashTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  })
  const flash = new THREE.Sprite(flashMat)
  flash.visible = false
  flash.userData.noAO = true
  group.add(flash)
  trash.push(flashTex, flashMat)
  let flashT = 1

  // Smoke
  const smokeTex = radialTexture([
    [0, 'rgba(120,116,110,0.55)'],
    [0.6, 'rgba(110,106,100,0.22)'],
    [1, 'rgba(100,96,90,0)'],
  ])
  trash.push(smokeTex)
  const puffs = Array.from({ length: PUFFS }, () => {
    const m = new THREE.SpriteMaterial({
      map: smokeTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    })
    const s = new THREE.Sprite(m)
    s.visible = false
    s.userData.noAO = true
    group.add(s)
    trash.push(m)
    return { s, m, v: new THREE.Vector3(), t: 1 }
  })
  let nextPuff = 0

  // Leaves
  const leafGeo = new THREE.PlaneGeometry(0.11, 0.15)
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#6f8f3a',
    roughness: 0.8,
    side: THREE.DoubleSide,
  })
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, LEAVES)
  leafMesh.frustumCulled = false
  leafMesh.userData.noAO = true
  leafMesh.visible = false
  group.add(leafMesh)
  trash.push(leafGeo, leafMat, leafMesh)
  const leaves = Array.from({ length: LEAVES }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    spin: 0,
    t: 9,
  }))
  let nextLeaf = 0
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const one = new THREE.Vector3(1, 1, 1)
  const none = new THREE.Matrix4().makeScale(0, 0, 0)

  return {
    group,
    get activeSparks() {
      return alive
    },
    burst(hit) {
      const force = Math.min(1, 0.45 + hit.speed / 22)
      const soft = hit.kind === 'parasol'
      const n = soft ? 24 : Math.round(150 * force)
      for (let i = 0; i < n; i++) {
        const s = sparks[nextSpark]
        nextSpark = (nextSpark + 1) % SPARKS
        s.p.set(
          hit.x + (Math.random() - 0.5) * 0.12,
          hit.y + (Math.random() - 0.5) * 0.14,
          hit.z + (Math.random() - 0.5) * 0.12,
        )
        // A fan along the surface, thrown back off it
        const out = 1.2 + Math.random() * 5.5 * force
        const a = Math.random() * Math.PI * 2
        const spread = (1.5 + Math.random() * 5) * force
        s.v.set(
          hit.nx * out + -hit.nz * Math.cos(a) * spread,
          Math.sin(a) * spread + 1.6 + Math.random() * 2.2,
          hit.nz * out + hit.nx * Math.cos(a) * spread,
        )
        s.max = s.life = 0.28 + Math.random() * 0.75
      }
      flash.position.set(hit.x, hit.y, hit.z)
      flashT = 0
      for (let i = 0; i < 5; i++) {
        const p = puffs[nextPuff]
        nextPuff = (nextPuff + 1) % PUFFS
        p.s.position.set(hit.x, hit.y, hit.z)
        p.v.set(
          hit.nx * 0.5 + (Math.random() - 0.5) * 0.7,
          0.5 + Math.random() * 0.6,
          hit.nz * 0.5 + (Math.random() - 0.5) * 0.7,
        )
        p.t = 0
      }
      if (hit.kind === 'tree') {
        for (let i = 0; i < 34; i++) {
          const l = leaves[nextLeaf]
          nextLeaf = (nextLeaf + 1) % LEAVES
          l.p.set(
            hit.x - hit.nx * 0.3 + (Math.random() - 0.5) * 3,
            hit.y + 0.8 + Math.random() * 2.2,
            hit.z - hit.nz * 0.3 + (Math.random() - 0.5) * 3,
          )
          l.v.set(
            (Math.random() - 0.5) * 1.4,
            Math.random() * 0.6,
            (Math.random() - 0.5) * 1.4,
          )
          l.spin = Math.random() * 6
          l.t = -Math.random() * 0.3
        }
      }
    },
    update(dt) {
      alive = 0
      for (let i = 0; i < SPARKS; i++) {
        const s = sparks[i]
        const o = i * 6
        if (s.life <= 0) {
          pos.fill(0, o, o + 6)
          col.fill(0, o, o + 6)
          continue
        }
        alive++
        s.life -= dt
        s.v.y -= 9.8 * dt
        s.v.multiplyScalar(Math.exp(-0.9 * dt))
        s.p.addScaledVector(s.v, dt)
        const floor = surfaceHeight(s.p.x, s.p.z) + 0.02
        if (s.p.y < floor) {
          s.p.y = floor
          s.v.y *= -0.38
          s.v.x *= 0.6
          s.v.z *= 0.6
        }
        const k = Math.max(0, s.life / s.max)
        pos[o] = s.p.x
        pos[o + 1] = s.p.y
        pos[o + 2] = s.p.z
        pos[o + 3] = s.p.x - s.v.x * 0.035
        pos[o + 4] = s.p.y - s.v.y * 0.035
        pos[o + 5] = s.p.z - s.v.z * 0.035
        // White-hot, then orange, then out
        col[o] = 9 * k + 1.2 * Math.min(1, k * 3)
        col[o + 1] = 6.5 * k * k + 0.4 * k
        col[o + 2] = 3.6 * k * k * k
        col[o + 3] = col[o] * 0.15
        col[o + 4] = col[o + 1] * 0.1
        col[o + 5] = 0
      }
      lines.visible = alive > 0
      if (alive) {
        geo.attributes.position.needsUpdate = true
        geo.attributes.color.needsUpdate = true
      }

      if (flashT < 1) {
        flashT = Math.min(1, flashT + dt / 0.2)
        flash.visible = flashT < 1
        flash.scale.setScalar(0.7 + flashT * 2.2)
        flashMat.opacity = (1 - flashT) ** 1.5
      }
      for (const p of puffs) {
        if (p.t >= 1) {
          p.s.visible = false
          continue
        }
        p.t = Math.min(1, p.t + dt / 1.1)
        p.s.visible = p.t < 1
        p.s.position.addScaledVector(p.v, dt)
        p.s.scale.setScalar(0.35 + p.t * 1.3)
        p.m.opacity = (1 - p.t) * 0.6
      }

      let flying = 0
      leaves.forEach((l, i) => {
        l.t += dt
        if (l.t < 0 || l.t > 4.5) {
          leafMesh.setMatrixAt(i, none)
          if (l.t < 0) flying++
          return
        }
        flying++
        const floor = surfaceHeight(l.p.x, l.p.z) + 0.02
        if (l.p.y > floor) {
          l.v.y = Math.max(l.v.y - 3 * dt, -0.85)
          l.p.addScaledVector(l.v, dt)
          l.p.x += Math.sin(l.t * 4 + l.spin) * 0.5 * dt
          l.p.z += Math.cos(l.t * 3.3 + l.spin) * 0.5 * dt
          e.set(l.t * 3 + l.spin, l.t * 2.2, l.spin)
        } else {
          l.p.y = floor
          e.set(-Math.PI / 2, 0, l.spin)
        }
        const fade = Math.min(1, (4.5 - l.t) * 2)
        leafMesh.setMatrixAt(
          i,
          m4.compose(l.p, q.setFromEuler(e), one.setScalar(fade)),
        )
      })
      leafMesh.visible = flying > 0
      if (flying) leafMesh.instanceMatrix.needsUpdate = true
    },
    dispose() {
      for (const d of trash) d.dispose()
    },
  }
}
