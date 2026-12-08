// Assembles the world: street, landmarks, shopfronts, interiors, planting, traffic and people.
import * as THREE from 'three'
import type { DistrictId } from '@/lib/world-types'
import { emptyWorldAssets, type WorldAssets } from './assets'
import { batchStatic, markDynamic } from './batch'
import { DISTRICTS, type QualityTier } from './constants'
import { Crossings } from './crossings'
import { createDetail } from './detail'
import { createFoliage, type Rect } from './foliage'
import { buildInfill } from './infill'
import { Kit, place, rng } from './kit'
import { buildLandmarks } from './landmarks'
import {
  CANAL_ZONE,
  INFILL,
  PAVED,
  ROUNDABOUTS,
  SITES,
  STREET,
  toWorld,
  TREES,
  type Placed,
} from './layout'
import { buildLobbies, type Exhibits } from './lobbies'
import { createPalette } from './palette'
import { createCrowd, type CrowdView } from './people'
import { buildStreet } from './street'
import { createCampusVehicles } from './vehicles'

export interface PlayerState extends Placed {
  vx: number
  vz: number
  onGround: boolean
}

export interface CampusWorldScene {
  group: THREE.Group
  groundPickables: THREE.Object3D[]
  districtPickables: Map<THREE.Object3D, DistrictId>
  clickRipple: THREE.Mesh
  vehicleCount: number
  pedestrianCount: number
  /** Live bodies, for collision tests */
  traffic: ReturnType<typeof createCampusVehicles>
  crowd: ReturnType<typeof createCrowd>
  triggerClickRipple: (x: number, y: number, z: number) => void
  setActiveDistrict: (id: DistrictId | null) => void
  /** Scales crowd size and grass to the graphics tier */
  setQuality: (tier: QualityTier) => void
  /** Keeps a walking visitor out of moving people and cars */
  resolveDynamic: (x: number, z: number, radius: number) => Placed
  update: (
    nowSec: number,
    dt: number,
    player: PlayerState,
    view?: CrowdView,
  ) => void
  dispose: () => void
}

export function buildCampusScene(
  assets: WorldAssets = emptyWorldAssets(),
  tier: QualityTier = 'high',
  gallery: THREE.Texture[] = [],
  exhibits: Exhibits = {},
): CampusWorldScene {
  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r)
    return r
  }
  const group = new THREE.Group()
  group.name = 'campus-world'
  const mats = createPalette(assets, track)

  const street = buildStreet(group, assets, mats, track)
  const landmarks = buildLandmarks(group, mats, track)
  buildInfill(group, mats, track)
  const lobbies = buildLobbies(group, assets, mats, track, gallery, exhibits)

  // ---------------------------------------------------------------- Skyline
  const rand = rng(202611)
  const sky = new Kit().def(
    'skyTower',
    track(new THREE.BoxGeometry(1, 1, 1)),
    mats.cityGlass,
    { cast: false, receive: false },
  )
  const tints = ['#94a3b8', '#cbd5e1', '#b7c4d0', '#e2e8f0'].map(
    (c) => new THREE.Color(c),
  )
  const tower = (x: number, z: number, hMin: number, hVar: number) => {
    const h = hMin + rand() * hVar
    sky.add(
      'skyTower',
      place(
        x,
        h / 2 - 0.2,
        z,
        rand() * 0.3,
        12 + rand() * 12,
        h,
        12 + rand() * 12,
      ),
      tints[(rand() * tints.length) | 0],
    )
  }
  // Rows down both sides of the street, rising with distance, and beyond each end
  for (let i = 0; i < 17; i++) {
    const z = 110 - i * 25 + (rand() - 0.5) * 12
    for (const s of [-1, 1]) {
      tower(s * (86 + rand() * 22), z, 15, 20)
      tower(s * (140 + rand() * 50), z + 10, 24, 40)
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 25 + (rand() - 0.5) * 12
    const onAxis = Math.abs(x) < 34
    tower(x, -318 - rand() * 60, onAxis ? 12 : 20, onAxis ? 14 : 34)
    tower(x, 150 + rand() * 50, 14, 26)
  }
  sky.build(group)

  // ---------------------------------------------------------------- Planting
  const keepOut: Rect[] = [
    ...PAVED,
    [-STREET.half - 1, STREET.half + 1, STREET.zNorth, STREET.zSouth],
    [-60, 60, CANAL_ZONE.minZ - 0.6, CANAL_ZONE.maxZ + 0.6],
  ]
  for (const s of Object.values(SITES)) {
    const a = toWorld(s, -s.bw / 2 - 0.6, 2.4)
    const b = toWorld(s, s.bw / 2 + 0.6, s.round ? -s.bd / 2 : -s.bd - 0.5)
    keepOut.push([
      Math.min(a[0], b[0]),
      Math.max(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[1], b[1]),
    ])
  }
  for (const b of INFILL) {
    const x0 = b.side > 0 ? STREET.buildingLine : -STREET.buildingLine - b.d
    keepOut.push([x0, x0 + b.d, b.z - b.w / 2, b.z + b.w / 2])
  }
  const foliage = createFoliage(group, assets, TREES, {
    paved: keepOut.map(([a, b, c, d]) => [
      a - 0.25,
      b + 0.25,
      c - 0.25,
      d + 0.25,
    ]),
    discs: [
      ...Object.values(ROUNDABOUTS).map(
        (r) => [r.x, r.z, r.outer + 0.4] as [number, number, number],
      ),
      [SITES.highlights.x, SITES.highlights.z, 9],
      ...DISTRICTS.map(
        (d) => [d.padPos[0], d.padPos[2], 3] as [number, number, number],
      ),
    ],
    grass: tier === 'high',
  })

  // ---------------------------------------------------------------- Life
  const crossings = new Crossings()
  const vehicles = createCampusVehicles(group, assets)
  const crowd = createCrowd(group, assets, street.cafeGuests)

  // ---------------------------------------------------------------- Click feedback
  const rippleMat = track(
    new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  )
  const clickRipple = new THREE.Mesh(
    track(new THREE.RingGeometry(0.55, 0.82, 48).rotateX(-Math.PI / 2)),
    rippleMat,
  )
  clickRipple.visible = false
  clickRipple.userData.noAO = true
  group.add(markDynamic(clickRipple))
  let rippleAge = 99

  const districtPickables = new Map<THREE.Object3D, DistrictId>(street.pads)
  for (const [id, g] of landmarks.groups) {
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) districtPickables.set(o, id)
    })
  }
  for (const g of batchStatic(group)) track(g)
  const detail = createDetail(group)

  const fallback: CrowdView = { position: new THREE.Vector3() }
  const walker = { x: 0, z: 0, vx: 0, vz: 0 }

  return {
    group,
    groundPickables: street.groundPickables,
    districtPickables,
    clickRipple,
    vehicleCount: vehicles.liveCars.length + vehicles.parkedCars.length,
    pedestrianCount: crowd.count,
    traffic: vehicles,
    crowd,
    triggerClickRipple(x, y, z) {
      clickRipple.position.set(x, y + 0.045, z)
      clickRipple.scale.setScalar(0.35)
      rippleMat.opacity = 0.9
      clickRipple.visible = true
      rippleAge = 0
    },
    setActiveDistrict: street.setActive,
    setQuality(q) {
      crowd.setDensity(q)
      foliage.setGrassVisible(q === 'high')
    },
    resolveDynamic(x, z, radius) {
      const a = crowd.pushOutPlayer(x, z, radius)
      return vehicles.pushOut(a.x, a.z, radius)
    },
    update(nowSec, dt, player, view = fallback) {
      if (view === fallback) fallback.position.set(player.x, 3, player.z + 8)
      if (rippleAge < 1.1) {
        rippleAge += Math.max(dt, 0.016)
        const k = Math.min(rippleAge / 1.1, 1)
        clickRipple.scale.setScalar(0.4 + k * 2.4)
        rippleMat.opacity = (1 - k) * 0.85
        if (k >= 1) clickRipple.visible = false
      }
      walker.x = player.x
      walker.z = player.z
      walker.vx = player.vx
      walker.vz = player.vz
      const onFoot = player.onGround ? walker : null

      street.update(nowSec, dt, view.position)
      landmarks.update(nowSec)
      lobbies.update(nowSec, dt, view.position)
      foliage.update(view.position.x, view.position.z)
      detail.update(view.position)
      crossings.beginFrame()
      crowd.update(dt, view, crossings, onFoot, vehicles.contains)
      crossings.update(Math.min(dt, 0.2), vehicles.crossingClear)
      vehicles.update(dt, view.position, onFoot, crowd.onRoad, crossings)
    },
    dispose() {
      vehicles.dispose()
      foliage.dispose()
      for (const d of disposables) d.dispose()
    },
  }
}
