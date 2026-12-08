import { describe, expect, it } from 'vitest'
import { classifyProjectDomain, worldExhibits } from '@/lib/domain-utils'
import type { WorldItem } from '@/lib/world-types'
import {
  DISTRICTS,
  LIGHT_PRESETS,
  resolveUrlState,
  WORLD_BOUNDS,
} from '@/world/constants'
import { resolveWorldCollisions } from '@/world/physics'

describe('World Campus Configuration & URL Deep-Link Resolution', () => {
  it('defines 6 unique, properly indexed architectural districts within bounds', () => {
    expect(DISTRICTS).toHaveLength(6)
    const ids = new Set(DISTRICTS.map((d) => d.id))
    expect(ids.size).toBe(6)

    DISTRICTS.forEach((d, idx) => {
      expect(d.index).toBe(idx)
      expect(d.accent).toMatch(/^#[0-9a-f]{6}$/i)
      const [px, py, pz] = d.padPos
      expect(py).toBe(0)
      expect(px).toBeGreaterThan(WORLD_BOUNDS.minX)
      expect(px).toBeLessThan(WORLD_BOUNDS.maxX)
      expect(pz).toBeGreaterThan(WORLD_BOUNDS.minZ)
      expect(pz).toBeLessThan(WORLD_BOUNDS.maxZ)
    })
  })

  it('places every district docking pad strictly outside building & canal colliders for both drone and walker', () => {
    for (const d of DISTRICTS) {
      const [px, , pz] = d.padPos
      const droneCheck = resolveWorldCollisions(px, pz, 'drone')
      const walkerCheck = resolveWorldCollisions(px, pz, 'walker')
      expect(droneCheck.collided).toBe(false)
      expect(walkerCheck.collided).toBe(false)
      expect(droneCheck.x).toBeCloseTo(px, 5)
      expect(droneCheck.z).toBeCloseTo(pz, 5)
      expect(walkerCheck.x).toBeCloseTo(px, 5)
      expect(walkerCheck.z).toBeCloseTo(pz, 5)
    }
  })

  it('defines complete lighting presets for morning, golden, and night', () => {
    expect(LIGHT_PRESETS.morning.night).toBe(0)
    expect(LIGHT_PRESETS.golden.night).toBe(0)
    expect(LIGHT_PRESETS.night.night).toBe(1)
    expect(LIGHT_PRESETS.golden.sunI).toBeGreaterThan(2.5)
    expect(LIGHT_PRESETS.night.sunI).toBeLessThan(0.5)
  })

  it('resolves URL query parameters and legacy ?view= aliases cleanly', () => {
    expect(resolveUrlState('')).toEqual({
      districtId: 'about',
      light: 'golden',
      avatar: 'drone',
      surface: 'world',
      quality: undefined,
    })

    expect(
      resolveUrlState(
        '?station=software&light=night&avatar=walker&quality=fast',
      ),
    ).toEqual({
      districtId: 'software',
      light: 'night',
      avatar: 'walker',
      surface: 'world',
      quality: 'fast',
    })

    // Legacy ?view= links from earlier bookmarks
    expect(resolveUrlState('?view=academics&mode=2d')).toEqual({
      districtId: 'academics',
      light: 'golden',
      avatar: 'drone',
      surface: 'editorial',
      quality: undefined,
    })

    expect(resolveUrlState('?mode=editorial&station=mechanical')).toEqual({
      districtId: 'mechanical',
      light: 'golden',
      avatar: 'drone',
      surface: 'editorial',
      quality: undefined,
    })
  })

  it('classifies software vs mechanical projects accurately', () => {
    expect(
      classifyProjectDomain('vasavi-diagnostics', [
        'computer-science-projects',
        'web-development-projects',
      ]),
    ).toBe('software')
    expect(
      classifyProjectDomain('news-classifier-kafka', [
        'machine-learning/ai-projects',
      ]),
    ).toBe('software')
    expect(
      classifyProjectDomain('z-CD-nozzle-simulation', ['physics-simulation']),
    ).toBe('mechanical')
    expect(
      classifyProjectDomain('z-modelling-fea-wrench', [
        'finite-element-analysis',
      ]),
    ).toBe('mechanical')
    expect(classifyProjectDomain('y-automatic-sweet(dhokla)-maker', [])).toBe(
      'mechanical',
    )
    expect(
      classifyProjectDomain('autonomous-ugv-coqui-survey', [
        'robotics-projects',
        'computer-science-projects',
      ]),
    ).toBe('mechanical')
    expect(
      classifyProjectDomain('job-apply-agent', [
        'computer-science-projects',
        'python-projects',
        'machine-learning/ai-projects',
      ]),
    ).toBe('software')
  })
})

describe('worldExhibits', () => {
  const item = (slug: string, imageSrc?: string) =>
    ({ slug, imageSrc }) as WorldItem

  it('shows the newest cover in each lobby and skips entries without one', () => {
    expect(
      worldExhibits({
        softwareProjects: [item('no-picture'), item('agent', '/a.webp'), item('old', '/o.webp')],
        mechanicalProjects: [item('rover', '/r.webp')],
        blog: [],
      }),
    ).toEqual({ software: '/a.webp', mechanical: '/r.webp' })
  })
})
