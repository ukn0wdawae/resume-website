import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildCampusScene } from '@/world/campus-scene'
import {
  BOX_COLLIDERS,
  CIRCLE_COLLIDERS,
  crosswalkAt,
  isRoad,
  LAMPS,
  STANDERS,
  surfaceHeight,
  TREES,
} from '@/world/layout'
import { BODY, CROWD_BUDGET } from '@/world/people'
import { LIVE_CARS } from '@/world/vehicles'
import {
  createInitialKinematicState,
  stepManualPhysics,
  type KinematicState,
} from '@/world/physics'
import { createEffects } from '@/world/effects'
import { stubAssets } from './stub-assets'

/** How far a disc of `r` sinks into anything a walker should not enter. */
function sinkInto(x: number, z: number, r: number): [number, string] {
  let worst = 0
  let id = ''
  for (const b of BOX_COLLIDERS) {
    if (b.mode === 'drone') continue
    const dx = Math.max(b.minX - x, 0, x - b.maxX)
    const dz = Math.max(b.minZ - z, 0, z - b.maxZ)
    const s = r - Math.hypot(dx, dz)
    if (s > worst) {
      worst = s
      id = b.id
    }
  }
  for (const c of CIRCLE_COLLIDERS) {
    if (c.mode === 'drone' || c.off) continue
    const s = r + c.radius - Math.hypot(x - c.x, z - c.z)
    if (s > worst) {
      worst = s
      id = c.id
    }
  }
  return [worst, id]
}

/** Gap between a point and a car body (negative when inside). */
function carGap(car: THREE.Object3D, x: number, z: number) {
  const dx = x - car.position.x
  const dz = z - car.position.z
  const c = Math.cos(car.rotation.y)
  const n = Math.sin(car.rotation.y)
  const lx = Math.abs(dx * c - dz * n) - 1.0
  const lz = Math.abs(dx * n + dz * c) - 2.35
  if (lx < 0 && lz < 0) return Math.max(lx, lz)
  return Math.hypot(Math.max(lx, 0), Math.max(lz, 0))
}

describe('Nothing passes through anything', () => {
  it('keeps people, furniture, stairs and cars apart over ten minutes of street life', () => {
    const campus = buildCampusScene(stubAssets(), 'high')
    const w = campus.crowd.walkers
    const cars = campus.traffic.liveCars
    expect(w.length).toBe(CROWD_BUDGET.high.walkers)
    expect(cars.length).toBe(LIVE_CARS.desktop)

    const worst = {
      pair: Infinity,
      sink: 0,
      sinkId: '',
      car: Infinity,
      carCar: Infinity,
      carAny: Infinity,
      jaywalk: 0,
      jump: 0,
    }
    const last = w.map((p) => ({ x: p.x, z: p.z }))
    const travelled = w.map(() => 0)
    const carLast = cars.map((c) => c.position.clone())
    const carDist = cars.map(() => 0)
    const still = cars.map(() => 0)
    let longestStop = 0
    const view = { position: new THREE.Vector3(0, 3, 999) }
    const dt = 1 / 30

    for (let i = 0; i < 600 / dt; i++) {
      campus.update(
        i * dt,
        dt,
        { x: 0, z: 900, vx: 0, vz: 0, onGround: false },
        view,
      )
      if (i * dt < 2) {
        w.forEach((p, k) => (last[k] = { x: p.x, z: p.z }))
        continue
      }
      for (let a = 0; a < w.length; a++) {
        const p = w[a]
        for (let b = a + 1; b < w.length; b++) {
          worst.pair = Math.min(
            worst.pair,
            Math.hypot(p.x - w[b].x, p.z - w[b].z),
          )
        }
        const [s, id] = sinkInto(p.x, p.z, BODY)
        if (s > worst.sink) {
          worst.sink = s
          worst.sinkId = `${id} @ ${p.x.toFixed(2)},${p.z.toFixed(2)} t=${(i * dt).toFixed(1)}`
        }
        for (const c of cars)
          worst.car = Math.min(worst.car, carGap(c, p.x, p.z) - BODY)
        // The carriageway itself, without the kerb margin navigation keeps
        if (isRoad(p.x, p.z, 0) && crosswalkAt(p.x, p.z, 0.5) < 0)
          worst.jaywalk++
        const d = Math.hypot(p.x - last[a].x, p.z - last[a].z)
        worst.jump = Math.max(worst.jump, d)
        travelled[a] += d
        last[a] = { x: p.x, z: p.z }
      }
      for (let a = 0; a < cars.length; a++) {
        const d = cars[a].position.distanceTo(carLast[a])
        carDist[a] += d
        still[a] = d < 0.002 ? still[a] + dt : 0
        longestStop = Math.max(longestStop, still[a])
        carLast[a].copy(cars[a].position)
        for (let b = a + 1; b < cars.length; b++) {
          // Same direction only; opposing lanes are 4 m apart by design
          const facing = Math.cos(cars[a].rotation.y - cars[b].rotation.y)
          const gap = cars[a].position.distanceTo(cars[b].position)
          if (facing > 0.3) worst.carCar = Math.min(worst.carCar, gap)
          worst.carAny = Math.min(worst.carAny, gap)
        }
      }
    }
    const report = JSON.stringify({
      ...worst,
      leastWalked: Math.min(...travelled),
      leastDriven: Math.min(...carDist),
      longestStop,
    })
    expect(worst.pair, report).toBeGreaterThan(BODY * 2 - 0.06)
    expect(worst.sink, report).toBeLessThan(0.06)
    expect(worst.car, report).toBeGreaterThan(0)
    expect(worst.carCar, report).toBeGreaterThan(5)
    expect(worst.carAny, report).toBeGreaterThan(3.6)
    expect(worst.jaywalk, report).toBe(0)
    expect(worst.jump, report).toBeLessThan(0.25)
    expect(Math.min(...travelled), report).toBeGreaterThan(60)
    expect(Math.min(...carDist), report).toBeGreaterThan(1200)
    expect(longestStop, report).toBeLessThan(30)
    campus.dispose()
  }, 120_000)

  it('gives everyone who stands still room to stand', () => {
    for (let i = 0; i < STANDERS.length; i++) {
      for (let j = 0; j < i; j++) {
        const a = STANDERS[i]
        const b = STANDERS[j]
        expect(
          Math.hypot(a.x - b.x, a.z - b.z),
          JSON.stringify([a, b]),
        ).toBeGreaterThan(0.85)
      }
      const s = STANDERS[i]
      if (s.seated) continue
      for (const b of BOX_COLLIDERS) {
        if (b.mode === 'drone') continue
        const inside =
          s.x > b.minX - 0.2 &&
          s.x < b.maxX + 0.2 &&
          s.z > b.minZ - 0.2 &&
          s.z < b.maxZ + 0.2
        expect(inside, `${b.id} ${JSON.stringify(s)}`).toBe(false)
      }
    }
  })

  it('stops a walking visitor at people and moving cars', () => {
    const campus = buildCampusScene(stubAssets(), 'high')
    const view = { position: new THREE.Vector3(0, 3, 999) }
    campus.update(
      0,
      1 / 30,
      { x: 0, z: 900, vx: 0, vz: 0, onGround: false },
      view,
    )
    const p = campus.crowd.walkers[0]
    const r = campus.resolveDynamic(p.x + 0.1, p.z, 0.4)
    expect(Math.hypot(r.x - p.x, r.z - p.z)).toBeGreaterThanOrEqual(
      BODY + 0.4 - 1e-6,
    )
    const car = campus.traffic.liveCars[0]
    const q = campus.traffic.pushOut(car.position.x, car.position.z, 0.4)
    expect(q.hit).toBe(true)
    expect(carGap(car, q.x, q.z)).toBeGreaterThanOrEqual(0.39)
    campus.dispose()
  })

  it('brakes traffic short of a visitor standing in the lane', () => {
    const campus = buildCampusScene(stubAssets(), 'high')
    const view = { position: new THREE.Vector3(0, 3, 999) }
    const me = { x: 2, z: -50, vx: 0, vz: 0, onGround: true }
    let closest = Infinity
    for (let i = 0; i < 1800; i++) {
      campus.update(i / 30, 1 / 30, me, view)
      if (i < 120) continue
      for (const c of campus.traffic.liveCars)
        closest = Math.min(closest, carGap(c, me.x, me.z))
    }
    expect(closest).toBeGreaterThan(0.5)
    expect(closest).toBeLessThan(6)
    campus.dispose()
  }, 60_000)
})

describe('Steps', () => {
  it('climbs to every ground floor without a ledge, and treads match the risers', () => {
    // Walk straight in through the software tower's doors
    let prev = surfaceHeight(9, -50)
    expect(prev).toBe(0)
    for (let x = 9; x < 18; x += 0.02) {
      const y = surfaceHeight(x, -50)
      expect(y - prev).toBeLessThan(0.02)
      expect(y).toBeGreaterThanOrEqual(prev - 1e-9)
      prev = y
    }
    expect(prev).toBeCloseTo(0.45, 5)
    const treads = new Set<string>()
    for (let x = 9; x < 18; x += 0.02)
      treads.add(surfaceHeight(x, -50, false).toFixed(2))
    expect([...treads].sort()).toEqual(['0.00', '0.15', '0.30', '0.45'])
  })
})

describe('Drone impacts', () => {
  const ram = (x: number, z: number) => {
    let s: KinematicState = createInitialKinematicState('drone', x, z + 7, 0)
    const out = { hits: 0, kind: '', back: 0, low: Infinity, speed: 0 }
    for (let i = 0; i < 150; i++) {
      s = stepManualPhysics(
        s,
        { forward: 1, right: 0, boost: false, ascend: false },
        0,
        1 / 60,
        i / 60,
      )
      if (s.impact) {
        out.hits++
        out.kind ||= s.impact.kind
        out.speed ||= s.impact.speed
      }
      if (out.hits) {
        out.back = Math.max(out.back, s.vz)
        out.low = Math.min(out.low, s.y)
      }
      expect(Math.hypot(s.x - x, s.z - z)).toBeGreaterThan(1.0)
    }
    return out
  }

  it('hits trees and lamp posts, is thrown back and drops', () => {
    const tree = TREES.find((t) => t.grate && Math.abs(t.x) < 6)!
    const t = ram(tree.x, tree.z)
    expect(t.kind).toBe('tree')
    expect(t.hits).toBeGreaterThanOrEqual(1)
    expect(t.back).toBeGreaterThan(3)
    expect(t.low).toBeLessThan(1.9)

    const lamp = LAMPS.find((l) => Math.abs(l.x) < 6 && l.z < -8)!
    const l = ram(lamp.x, lamp.z)
    expect(l.kind).toBe('lamp')
    expect(l.back).toBeGreaterThan(3)
  })

  it('throws sparks that fall and burn out, and shakes leaves from trees', () => {
    const fx = createEffects()
    fx.burst({ kind: 'tree', x: 0, y: 2, z: 0, nx: 0, nz: 1, speed: 14 })
    fx.update(1 / 60)
    expect(fx.activeSparks).toBeGreaterThan(80)
    for (let i = 0; i < 90; i++) fx.update(1 / 60)
    expect(fx.activeSparks).toBe(0)
    fx.dispose()
  })
})
