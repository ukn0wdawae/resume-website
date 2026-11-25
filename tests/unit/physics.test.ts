import { describe, expect, it } from 'vitest'
import { DISTRICTS, WORLD_BOUNDS } from '@/world/constants'
import { BOX_COLLIDERS, CANAL_ZONE } from '@/world/layout'
import {
  createInitialKinematicState,
  detectNearestDistrict,
  PHYSICS_PARAMS,
  resolveBoxCollision,
  resolveCircleCollision,
  resolveWorldCollisions,
  sampleGroundHeight,
  stepManualPhysics,
} from '@/world/physics'

describe('3D Campus Kinematics, Wall Sliding & Canal Bridge Physics', () => {
  it('accelerates forward along cameraYaw and decelerates smoothly to rest', () => {
    let state = createInitialKinematicState('drone', 0, -8, 0)
    // Yaw = 0 faces -Z (North)
    for (let i = 0; i < 30; i++) {
      state = stepManualPhysics(
        state,
        { forward: 1, right: 0, boost: false, ascend: false },
        0,
        1 / 60,
        i / 60,
      )
    }
    expect(state.z).toBeLessThan(-10)
    expect(Math.abs(state.x)).toBeLessThan(0.01)
    expect(Math.hypot(state.vx, state.vz)).toBeLessThanOrEqual(
      PHYSICS_PARAMS.drone.maxSpeed + 0.01,
    )

    // Release keys -> comes to complete stop
    for (let i = 0; i < 120; i++) {
      state = stepManualPhysics(
        state,
        { forward: 0, right: 0, boost: false, ascend: false },
        0,
        1 / 60,
        1 + i / 60,
      )
    }
    expect(state.vx).toBe(0)
    expect(state.vz).toBe(0)
  })

  it('normalizes diagonal input so diagonal speed never exceeds maxSpeed', () => {
    let state = createInitialKinematicState('drone', -3, 2, 0)
    for (let i = 0; i < 90; i++) {
      state = stepManualPhysics(
        state,
        { forward: 1, right: 1, boost: false, ascend: false },
        0,
        1 / 60,
        i / 60,
      )
    }
    const speed = Math.hypot(state.vx, state.vz)
    expect(speed).toBeLessThanOrEqual(PHYSICS_PARAMS.drone.maxSpeed + 0.02)
  })

  it('applies sprint boost speed and drone altitude boost cleanly', () => {
    let normal = createInitialKinematicState('drone', -2, -30, 0)
    let boosted = createInitialKinematicState('drone', 2, -30, 0)
    for (let i = 0; i < 60; i++) {
      normal = stepManualPhysics(
        normal,
        { forward: 1, right: 0, boost: false, ascend: false },
        0,
        1 / 60,
        i / 60,
      )
      boosted = stepManualPhysics(
        boosted,
        { forward: 1, right: 0, boost: true, ascend: true },
        0,
        1 / 60,
        i / 60,
      )
    }
    expect(Math.abs(boosted.vz)).toBeGreaterThan(Math.abs(normal.vz) * 1.25)
    expect(boosted.y).toBeGreaterThan(normal.y + 1.0)
  })

  it('pushes avatars cleanly out of AABB & circle colliders and clamps world bounds', () => {
    const tower = BOX_COLLIDERS.find((b) => b.id === 'bldg-software')!
    const cx = (tower.minX + tower.maxX) / 2
    const cz = (tower.minZ + tower.maxZ) / 2
    const inside = resolveBoxCollision(cx, cz, 1.0, tower)
    expect(inside.hit).toBe(true)
    expect(
      inside.x <= tower.minX - 1 + 1e-4 ||
        inside.x >= tower.maxX + 1 - 1e-4 ||
        inside.z <= tower.minZ - 1 + 1e-4 ||
        inside.z >= tower.maxZ + 1 - 1e-4,
    ).toBe(true)

    const round = resolveCircleCollision(-26, -22, 1.0, {
      id: 'r',
      kind: 'building',
      x: -25.9,
      z: -22,
      radius: 8,
    })
    expect(round.hit).toBe(true)
    expect(Math.hypot(round.x + 25.9, round.z + 22)).toBeCloseTo(9, 4)

    const farOut = resolveWorldCollisions(999, -999, 'drone')
    expect(farOut.collided).toBe(true)
    expect(farOut.x).toBeLessThanOrEqual(WORLD_BOUNDS.maxX)
    expect(farOut.z).toBeGreaterThanOrEqual(WORLD_BOUNDS.minZ)
  })

  it('prevents walker from entering open canal water while allowing bridge crossings and drone overflight', () => {
    const z = (CANAL_ZONE.minZ + CANAL_ZONE.maxZ) / 2
    const walker = resolveWorldCollisions(24, z, 'walker')
    expect(walker.collided).toBe(true)
    expect(walker.z <= CANAL_ZONE.minZ || walker.z >= CANAL_ZONE.maxZ).toBe(
      true,
    )

    const drone = resolveWorldCollisions(24, z, 'drone')
    expect(drone.collided).toBe(false)
    expect(drone.z).toBe(z)

    const bridge = resolveWorldCollisions(8, z, 'walker')
    expect(bridge.collided).toBe(false)
    expect(sampleGroundHeight(8, z)).toBeGreaterThan(0.6)
  })

  it('supports walker jump & gravity return to ground', () => {
    let walker = createInitialKinematicState('walker', 0, 34, 0)
    walker = stepManualPhysics(
      walker,
      { forward: 0, right: 0, boost: false, ascend: true },
      0,
      1 / 60,
      0,
    )
    expect(walker.vy).toBeGreaterThan(0)
    expect(walker.y).toBeGreaterThan(0)

    for (let i = 0; i < 90; i++) {
      walker = stepManualPhysics(
        walker,
        { forward: 0, right: 0, boost: false, ascend: false },
        0,
        1 / 60,
        i / 60,
      )
    }
    expect(walker.y).toBe(0)
    expect(walker.vy).toBe(0)
  })

  it('detects docked district proximity accurately at all 6 stations', () => {
    for (const d of DISTRICTS) {
      const prox = detectNearestDistrict(d.padPos[0] + 1.5, d.padPos[2] - 1.5)
      expect(prox.dockedDistrictId).toBe(d.id)
    }
    const midAvenue = detectNearestDistrict(0, -100)
    expect(midAvenue.dockedDistrictId).toBeNull()
  })
})
