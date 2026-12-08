import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { cheapGlass } from '@/world/assets'
import { buildCampusScene } from '@/world/campus-scene'
import { startingTier } from '@/world/engine'
import { SITES } from '@/world/layout'
import { mergedParts } from '@/world/materials'
import { CROWD_BUDGET } from '@/world/people'
import { stubAssets } from './stub-assets'

describe('mid-range laptop budget', () => {
  it('starts laptop integrated graphics on balanced, not high', () => {
    const integrated = [
      'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'ANGLE (Intel, Mesa Intel(R) Graphics (ADL GT2), OpenGL 4.6)',
      'ANGLE (AMD, AMD Radeon(TM) Graphics (radeonsi, renoir, LLVM 15.0.7), OpenGL 4.6)',
      'ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)',
    ]
    for (const name of integrated) expect(startingTier(name, false, false)).toBe('balanced')

    const discrete = [
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002560) Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'ANGLE (AMD, AMD Radeon RX 6600M Direct3D11 vs_5_0 ps_5_0, D3D11)',
    ]
    for (const name of discrete) expect(startingTier(name, false, false)).toBe('high')

    expect(startingTier('Google SwiftShader', true, false)).toBe('fast')
    expect(startingTier('Apple GPU', false, true)).toBe('balanced')
  })

  it('never draws more people than the tier allows', () => {
    const campus = buildCampusScene(stubAssets(), 'high')
    const site = SITES.highlights
    const player = { x: site.x, z: site.z + 12, vx: 0, vz: 0, onGround: true }
    // Skinned figures are the most expensive thing on screen
    expect(campus.pedestrianCount).toBeGreaterThan(CROWD_BUDGET.high.visible)

    for (const tier of ['high', 'balanced', 'fast'] as const) {
      campus.setQuality(tier)
      for (let i = 0; i < 20; i++) campus.update(1 + i * 0.1, 0.1, player)
      const shown = campus.crowd.visibleCount()
      expect(shown).toBeGreaterThan(0)
      expect(shown).toBeLessThanOrEqual(CROWD_BUDGET[tier].visible)
    }
    expect(CROWD_BUDGET.balanced.visible).toBeLessThan(CROWD_BUDGET.high.visible)
    campus.dispose()
  })

  it('welds a model’s meshes that share a material into one draw', () => {
    const wood = new THREE.MeshStandardMaterial()
    const steel = new THREE.MeshStandardMaterial()
    const model = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), wood)
      leg.position.set(i, 0.5, 0)
      model.add(leg)
    }
    model.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), steel))

    const parts = mergedParts(model)
    expect(parts).toHaveLength(2)
    const legs = parts.find((p) => p.material === wood)!
    expect(legs.geometry.attributes.position.count).toBe(3 * 24)
    // Welded legs keep their own positions
    legs.geometry.computeBoundingBox()
    expect(legs.geometry.boundingBox!.max.x).toBeCloseTo(2.05, 5)
    // Cached: the same parts come back for the same model
    expect(mergedParts(model)).toBe(parts)
  })

  it('keeps compressed models full size when welding them (the street lamp)', () => {
    // Like gltfpack output: 16-bit normalised positions, scaled back up by the node (×1.935)
    const quantized = (y0: number, y1: number) => {
      const g = new THREE.BufferGeometry()
      const s = 32767
      g.setAttribute(
        'position',
        new THREE.BufferAttribute(
          new Int16Array([0, y0 * s, 0, 0.05 * s, y1 * s, 0, -0.05 * s, y1 * s, 0].map(Math.round)),
          3,
          true,
        ),
      )
      return g
    }
    const metal = new THREE.MeshStandardMaterial()
    const node = new THREE.Group()
    node.position.y = 1.935
    node.scale.setScalar(1.935)
    node.add(new THREE.Mesh(quantized(-1, 0.9), metal), new THREE.Mesh(quantized(0.9, 1), metal))
    const lamp = new THREE.Group().add(node)

    const [post] = mergedParts(lamp)
    post.geometry.computeBoundingBox()
    const box = post.geometry.boundingBox!
    expect(box.min.y).toBeCloseTo(0, 2)
    expect(box.max.y).toBeCloseTo(1.935 * 2, 2)
  })
})

describe('glass', () => {
  it('drops refraction, which would render the scene twice, for plain transparency', () => {
    const glass = new THREE.MeshPhysicalMaterial({ transmission: 1, roughness: 0.1 })
    cheapGlass(glass)
    expect(glass.transmission).toBe(0)
    expect(glass.transparent).toBe(true)
    expect(glass.opacity).toBeCloseTo(0.35, 5)
    expect(glass.depthWrite).toBe(false)

    const paint = new THREE.MeshStandardMaterial({ opacity: 1 })
    cheapGlass(paint)
    expect(paint.transparent).toBe(false)
  })
})
