import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createAvatarRig } from '@/world/avatars'
import { batchStatic, markDynamic, PICK_LAYER } from '@/world/batch'
import { buildCampusScene } from '@/world/campus-scene'
import { PARKED } from '@/world/layout'
import { LIVE_CARS } from '@/world/vehicles'
import { arc, Kit, lathe, place, rng, sweep } from '@/world/kit'
import { createInitialKinematicState } from '@/world/physics'
import { stubAssets } from './stub-assets'

describe('Procedural Three.js Geometry Kit, Avatars & Campus Scene Graph', () => {
  it('generates deterministic seeded random sequences', () => {
    const r1 = rng(42)
    const r2 = rng(42)
    const seq1 = [r1(), r1(), r1(), r1()]
    const seq2 = [r2(), r2(), r2(), r2()]
    expect(seq1).toEqual(seq2)
  })

  it('builds valid swept mitred profiles, lathes, and batched InstancedMeshes', () => {
    const profile: [number, number][] = [
      [-0.3, 0],
      [0.3, 0],
      [0.3, 0.5],
      [-0.3, 0.5],
      [-0.3, 0],
    ]
    const ringGeo = sweep(profile, arc(0, 0, 5, 0, Math.PI * 2, 24), {
      closed: true,
    })
    const pos = ringGeo.getAttribute('position')
    const norm = ringGeo.getAttribute('normal')
    expect(pos.count).toBeGreaterThan(50)
    expect(norm.count).toBe(pos.count)
    expect(Number.isNaN(pos.getX(0))).toBe(false)

    const colGeo = lathe(
      [
        [0.01, 0],
        [0.4, 0],
        [0.32, 3.0],
        [0.01, 3.0],
      ],
      16,
    )
    const group = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial()
    const kit = new Kit().def('col', colGeo, mat)
    kit.add('col', place(-2, 0, 0), new THREE.Color('#ff0000'))
    kit.add('col', place(2, 0, 0), new THREE.Color('#00ff00'))
    const built = kit.build(group)
    expect(built.col).toBeInstanceOf(THREE.InstancedMesh)
    expect(built.col.count).toBe(2)
  })

  it('builds and steps the whole campus even when no asset could be downloaded', () => {
    const campus = buildCampusScene()
    expect(campus.group.children.length).toBeGreaterThan(15)
    expect(campus.groundPickables.length).toBeGreaterThan(5)
    expect(campus.districtPickables.size).toBeGreaterThan(10)
    expect(campus.vehicleCount).toBe(0)
    expect(campus.pedestrianCount).toBe(0)

    campus.triggerClickRipple(2, 0, 18)
    expect(campus.clickRipple.visible).toBe(true)
    campus.setActiveDistrict('software')
    campus.setQuality('fast')
    campus.update(1.25, 0.05, { x: 2, z: -20, vx: 0, vz: 0, onGround: true })
    campus.update(3.5, 0.05, { x: 0, z: 40, vx: 0, vz: 0, onGround: false })
    campus.dispose()
  })

  it('populates the street from loaded assets', () => {
    const campus = buildCampusScene(stubAssets(), 'high')
    const parked = PARKED.filter((p) => !p.empty).length
    expect(campus.vehicleCount).toBe(LIVE_CARS.desktop + parked)
    // A lived-in street, but not a crowd: every one of these is a skinned figure
    expect(campus.pedestrianCount).toBeGreaterThan(30)
    expect(campus.pedestrianCount).toBeLessThan(60)
    campus.dispose()
  })

  it('puts each district cover on its own lobby screen, cropped to fit', () => {
    const cover = (w: number, h: number) => {
      const t = new THREE.Texture()
      t.image = { width: w, height: h }
      return t
    }
    const exhibits = {
      software: cover(1200, 630),
      mechanical: cover(1200, 630),
      blog: cover(1600, 600),
    }
    const campus = buildCampusScene(stubAssets(), 'high', [], exhibits)
    const shown = new Map<THREE.Texture, number>()
    campus.group.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      for (const m of [mesh.material].flat() as THREE.MeshStandardMaterial[]) {
        if (m.name === 'exhibit' && m.emissiveMap)
          shown.set(m.emissiveMap, (shown.get(m.emissiveMap) ?? 0) + 1)
      }
    })
    expect([...shown.keys()].sort()).toEqual(Object.values(exhibits).sort())
    // A 1200×630 cover is slightly taller than the 2:1 screen: trim top and bottom
    expect(exhibits.software.repeat.x).toBe(1)
    expect(exhibits.software.repeat.y).toBeCloseTo(1200 / 630 / 2, 5)
    expect(exhibits.software.offset.y).toBeCloseTo((1 - 1200 / 630 / 2) / 2, 5)
    // A wider one loses its sides instead
    expect(exhibits.blog.repeat.y).toBe(1)
    expect(exhibits.blog.repeat.x).toBeCloseTo(2 / (1600 / 600), 5)
    campus.dispose()
  })

  it('batches static blocks into shared meshes while keeping the originals clickable', () => {
    const root = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial()
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)
    b.position.x = 5
    const moving = markDynamic(new THREE.Mesh(new THREE.BoxGeometry(), mat))
    root.add(a, b, moving)
    batchStatic(root)

    const batch = root.getObjectByName('static-batch') as THREE.Mesh
    expect(batch.geometry.attributes.position.count).toBe(48)
    expect(moving.layers.isEnabled(0)).toBe(true)
    expect(a.parent).toBeNull()

    const ray = new THREE.Raycaster(
      new THREE.Vector3(5, 0, 10),
      new THREE.Vector3(0, 0, -1),
    )
    ray.layers.enable(PICK_LAYER)
    expect(ray.intersectObject(b, false).length).toBeGreaterThan(0)
  })

  it('constructs and animates both DJI Cine-Drone (with 3-axis gimbal stabilization) and Walker avatar rigs', () => {
    const rig = createAvatarRig()
    const droneState = {
      ...createInitialKinematicState('drone', 0, 26, 0),
      pitch: 0.24,
      roll: -0.18,
      speedNorm: 0.8,
    }
    rig.update(droneState, 1.0, 0.016)
    expect(rig.droneGroup.visible).toBe(true)
    expect(rig.walkerGroup.visible).toBe(false)

    const walkerState = {
      ...createInitialKinematicState('walker', 4, 20, Math.PI / 2),
      vx: 4.5,
      walkCycle: 1.2,
    }
    rig.update(walkerState, 2.0, 0.016)
    expect(rig.droneGroup.visible).toBe(false)
    expect(rig.walkerGroup.visible).toBe(true)
    rig.dispose()
  })
})
