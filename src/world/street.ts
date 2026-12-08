// The street itself: ground, carriageway, roundabouts, canal and bridge, markings, docking pads,
// and all the street furniture. Every position comes from `layout.ts`.
import * as THREE from 'three'
import type { DistrictId } from '@/lib/world-types'
import type { WorldAssets } from './assets'
import { markDynamic } from './batch'
import { DISTRICTS } from './constants'
import { U } from './env'
import { canvasTex, Kit, lathe, place, sweep } from './kit'
import {
  BAY,
  BENCHES,
  BIKE_RACKS,
  BINS,
  BOLLARDS,
  BRIDGE,
  bridgeHeight,
  CAFES,
  CANAL_ZONE,
  CROSSWALK_HALF,
  CROSSWALKS,
  DOCK_POSTS,
  HYDRANTS,
  LAMPS,
  parasolAt,
  PARASOL_RADIUS,
  PARKED,
  PAVED,
  PLANTERS,
  ROUNDABOUTS,
  SIGNPOSTS,
  SITES,
  STREET,
  TREES,
  type StandSpot,
} from './layout'
import { instanceModel, radialTexture, renderBudget } from './materials'
import { addBox, type Palette, type Track } from './palette'

export interface StreetController {
  groundPickables: THREE.Object3D[]
  pads: Map<THREE.Object3D, DistrictId>
  /** Café seats, measured from the scanned chairs */
  cafeGuests: StandSpot[]
  setActive: (id: DistrictId | null) => void
  update: (nowSec: number, dt: number, focus: THREE.Vector3) => void
}

export function buildStreet(
  group: THREE.Group,
  assets: WorldAssets,
  mats: Palette,
  track: Track,
): StreetController {
  const groundPickables: THREE.Object3D[] = []
  const pads = new Map<THREE.Object3D, DistrictId>()

  // ---------------------------------------------------------------- Ground
  const flat = (
    w: number,
    d: number,
    x: number,
    z: number,
    y: number,
    mat: THREE.Material,
    pick = true,
  ) => {
    const g = track(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2))
    const m = new THREE.Mesh(g, mat)
    m.position.set(x, y, z)
    m.receiveShadow = true
    group.add(m)
    if (pick) groundPickables.push(m)
    return m
  }
  const canalMid = (CANAL_ZONE.minZ + CANAL_ZONE.maxZ) / 2
  const southLen = 260 - CANAL_ZONE.maxZ
  const northLen = 460 + CANAL_ZONE.minZ
  flat(560, southLen, 0, CANAL_ZONE.maxZ + southLen / 2, 0, mats.grass)
  flat(560, northLen, 0, CANAL_ZONE.minZ - northLen / 2, 0, mats.grass)

  // Paving, split either side of the bridge so nothing spans the water
  for (const [x0, x1, z0, z1] of PAVED) {
    const parts: [number, number][] =
      z0 < BRIDGE.minZ && z1 > BRIDGE.maxZ
        ? [
            [z0, BRIDGE.minZ],
            [BRIDGE.maxZ, z1],
          ]
        : [[z0, z1]]
    for (const [a, b] of parts) {
      flat(x1 - x0, b - a, (x0 + x1) / 2, (a + b) / 2, 0.014, mats.paver)
    }
  }
  for (const [a, b] of [
    [STREET.zNorth, BRIDGE.minZ],
    [BRIDGE.maxZ, STREET.zSouth],
  ]) {
    flat(STREET.half * 2, b - a, 0, (a + b) / 2, 0.018, mats.asphalt)
    // Flush granite kerb with a drainage channel
    for (const s of [-1, 1]) {
      flat(
        0.34,
        b - a,
        s * (STREET.half + 0.1),
        (a + b) / 2,
        0.024,
        mats.concrete,
        false,
      )
      flat(
        0.1,
        b - a,
        s * (STREET.half - 0.16),
        (a + b) / 2,
        0.023,
        mats.darkSteel,
        false,
      )
    }
  }

  // ---------------------------------------------------------------- Roundabouts
  for (const [id, r] of Object.entries(ROUNDABOUTS)) {
    const disc = new THREE.Mesh(
      track(new THREE.CircleGeometry(r.outer, 96).rotateX(-Math.PI / 2)),
      mats.asphalt,
    )
    disc.position.set(r.x, 0.02, r.z)
    disc.receiveShadow = true
    group.add(disc)
    groundPickables.push(disc)
    // Kerb ring, open where the street joins
    const open = Math.asin((STREET.half + 0.2) / r.outer)
    const from = id === 'south' ? Math.PI / 2 + open : -Math.PI / 2 + open
    const ring = new THREE.Mesh(
      track(
        new THREE.RingGeometry(
          r.outer - 0.05,
          r.outer + 0.3,
          120,
          1,
          from,
          Math.PI * 2 - open * 2,
        ).rotateX(-Math.PI / 2),
      ),
      mats.concrete,
    )
    ring.position.set(r.x, 0.026, r.z)
    ring.receiveShadow = true
    group.add(ring)
    // Island: raised kerb, planting
    const island = new THREE.Mesh(
      track(
        lathe(
          [
            [0.001, 0.14],
            [r.island - 0.35, 0.14],
            [r.island - 0.35, 0.17],
            [r.island - 0.08, 0.17],
            [r.island, 0.12],
            [r.island, 0],
          ],
          120,
        ),
      ),
      mats.stone,
    )
    island.position.set(r.x, 0, r.z)
    island.castShadow = true
    island.receiveShadow = true
    group.add(island)
    const lawn = new THREE.Mesh(
      track(
        new THREE.RingGeometry(
          id === 'south' ? 4.95 : 0,
          r.island - 0.35,
          96,
        ).rotateX(-Math.PI / 2),
      ),
      mats.grass,
    )
    lawn.position.set(r.x, 0.152, r.z)
    lawn.receiveShadow = true
    group.add(lawn)
  }
  buildFlowerBed()

  // ---------------------------------------------------------------- Canal
  const canalLen = 260
  flat(canalLen, 6.4, 0, canalMid, -0.95, mats.black, false)
  const water = flat(
    canalLen,
    6.4,
    0,
    canalMid,
    CANAL_ZONE.waterY,
    mats.water,
    false,
  )
  water.userData.noAO = true
  const wall: [number, number][] = [
    [-0.35, -0.95],
    [0.35, -0.95],
    [0.35, 0.2],
    [0.3, 0.24],
    [-0.3, 0.24],
    [-0.35, 0.2],
    [-0.35, -0.95],
  ]
  const abutment = wall.map(([o, h]): [number, number] => [
    o,
    Math.min(h, -0.2),
  ])
  for (const z of [CANAL_ZONE.minZ, CANAL_ZONE.maxZ]) {
    for (const [a, b, p] of [
      [-canalLen / 2, -BRIDGE.halfWidth, wall],
      [-BRIDGE.halfWidth, BRIDGE.halfWidth, abutment],
      [BRIDGE.halfWidth, canalLen / 2, wall],
    ] as [number, number, [number, number][]][]) {
      const m = new THREE.Mesh(
        track(
          sweep(p, [
            [a, z],
            [b, z],
          ]),
        ),
        mats.stone,
      )
      m.castShadow = p === wall
      m.receiveShadow = true
      group.add(m)
    }
  }

  // ---------------------------------------------------------------- Bridge
  const span = BRIDGE.maxZ - BRIDGE.minZ
  const bridgeMid = (BRIDGE.maxZ + BRIDGE.minZ) / 2
  const arched = (
    w: number,
    t: number,
    x: number,
    yTop: number,
    len = span,
  ) => {
    const g = track(new THREE.BoxGeometry(w, t, len, 1, 1, 56))
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      pos.setY(
        i,
        pos.getY(i) - t / 2 + yTop + bridgeHeight(0, bridgeMid + pos.getZ(i)),
      )
    }
    g.computeVertexNormals()
    g.translate(x, 0, bridgeMid)
    return g
  }
  const addArched = (
    mat: THREE.Material,
    w: number,
    t: number,
    x: number,
    yTop: number,
    len = span,
    pick = false,
  ) => {
    const m = new THREE.Mesh(arched(w, t, x, yTop, len), mat)
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
    if (pick) groundPickables.push(m)
  }
  addArched(mats.asphalt, STREET.half * 2, 0.42, 0, 0.02, span, true)
  for (const s of [-1, 1]) {
    const w = BRIDGE.halfWidth - STREET.half
    addArched(mats.paver, w, 0.42, s * (STREET.half + w / 2), 0.02, span, true)
    addArched(mats.concrete, 0.3, 0.1, s * (STREET.half + 0.1), 0.03)
    // Fascia and parapet
    addArched(mats.stone, 0.4, 0.62, s * (BRIDGE.halfWidth - 0.1), 0.12)
    addArched(mats.stone, 0.34, 0.86, s * (BRIDGE.halfWidth - 0.28), 0.86, 18)
    addArched(
      mats.concrete,
      0.5,
      0.12,
      s * (BRIDGE.halfWidth - 0.28),
      0.98,
      18.3,
    )
    for (const z of [-113, -95]) {
      const y = bridgeHeight(0, z)
      addBox(
        group,
        track,
        mats.stone,
        [0.66, 1.3, 0.66],
        [s * (BRIDGE.halfWidth - 0.28), y + 0.65, z],
      )
      addBox(
        group,
        track,
        mats.concrete,
        [0.8, 0.12, 0.8],
        [s * (BRIDGE.halfWidth - 0.28), y + 1.36, z],
      )
    }
  }

  // ---------------------------------------------------------------- Markings
  const marks = new Kit()
    .def('dash', track(new THREE.BoxGeometry(0.14, 0.004, 2.4)), mats.stripe, {
      cast: false,
    })
    .def(
      'zebra',
      track(new THREE.BoxGeometry(0.5, 0.004, CROSSWALK_HALF * 2)),
      mats.stripe,
      { cast: false },
    )
    .def('stop', track(new THREE.BoxGeometry(3.5, 0.004, 0.3)), mats.stripe, {
      cast: false,
    })
    .def('bay', track(new THREE.BoxGeometry(0.09, 0.004, 1)), mats.stripe, {
      cast: false,
    })
  for (let z = -10.5; z > -168; z -= 6) {
    if (CROSSWALKS.some((c) => Math.abs(c - z) < 4.6)) continue
    const y = bridgeHeight(0, z)
    const slope = Math.atan2(bridgeHeight(0, z - 1) - bridgeHeight(0, z + 1), 2)
    marks.add(
      'dash',
      place(0, y + 0.024, z).multiply(new THREE.Matrix4().makeRotationX(slope)),
    )
  }
  for (const c of CROSSWALKS) {
    for (let x = -3.5; x <= 3.51; x += 1) marks.add('zebra', place(x, 0.023, c))
    for (const s of [-1, 1]) {
      marks.add('stop', place(s * 2, 0.023, c + s * (CROSSWALK_HALF + 0.8)))
    }
  }
  for (const p of PARKED) {
    const x = p.side * BAY.x
    for (const k of [-1, 1]) {
      marks.add(
        'bay',
        place(x, 0.02, p.z + k * BAY.halfL, Math.PI / 2, 1, 1, BAY.halfW * 2),
      )
    }
    marks.add(
      'bay',
      place(x + p.side * BAY.halfW, 0.02, p.z, 0, 1, 1, BAY.halfL * 2),
    )
    flat(BAY.halfW * 2, BAY.halfL * 2, x, p.z, 0.0165, mats.asphalt, false)
  }
  marks.build(group)

  // ---------------------------------------------------------------- Docking pads
  const padGeo = track(new THREE.CylinderGeometry(2.42, 2.46, 0.04, 96))
  const inlayGeo = track(
    new THREE.CircleGeometry(2.3, 64).rotateX(-Math.PI / 2),
  )
  const postGeo = track(
    lathe(
      [
        [0.001, 0],
        [0.19, 0],
        [0.19, 0.03],
        [0.125, 0.045],
        [0.12, 0.72],
        [0.11, 0.74],
        [0.11, 0.79],
        [0.12, 0.81],
        [0.12, 0.93],
        [0.1, 0.975],
        [0.001, 0.985],
      ],
      40,
    ),
  )
  const bandGeo = track(new THREE.CylinderGeometry(0.114, 0.114, 0.045, 40))
  const rings = new Map<
    DistrictId,
    { ring: THREE.Mesh; mat: THREE.MeshBasicMaterial }
  >()
  for (const spec of DISTRICTS) {
    const [px, , pz] = spec.padPos
    const pad = new THREE.Mesh(padGeo, mats.darkStone)
    pad.position.set(px, 0.026, pz)
    pad.receiveShadow = true
    pads.set(pad, spec.id)
    group.add(pad)

    const inlay = track(
      canvasTex(512, 512, (g, w) => {
        const c = w / 2
        g.clearRect(0, 0, w, w)
        g.translate(c, c)
        g.strokeStyle = g.fillStyle = '#ffffff'
        g.globalAlpha = 0.5
        for (let i = 0; i < 72; i++) {
          const long = i % 6 === 0
          g.lineWidth = long ? 3 : 1.6
          g.beginPath()
          g.moveTo(0, -c * (long ? 0.72 : 0.76))
          g.lineTo(0, -c * 0.8)
          g.stroke()
          g.rotate((Math.PI * 2) / 72)
        }
        g.globalAlpha = 0.75
        g.font = '600 150px ui-monospace, monospace'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(spec.num, 0, 8)
      }),
    )
    const inlayMesh = new THREE.Mesh(
      inlayGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: inlay,
          color: '#b9b3a8',
          roughness: 0.5,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      ),
    )
    inlayMesh.rotation.y = -spec.dockHeading
    inlayMesh.position.set(px, 0.047, pz)
    inlayMesh.receiveShadow = true
    inlayMesh.userData.noAO = true
    group.add(inlayMesh)

    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: spec.accent,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
    )
    const ring = new THREE.Mesh(
      track(new THREE.RingGeometry(2.2, 2.28, 96).rotateX(-Math.PI / 2)),
      ringMat,
    )
    ring.position.set(px, 0.05, pz)
    ring.userData.noAO = true
    group.add(markDynamic(ring))
    rings.set(spec.id, { ring, mat: ringMat })

    const at = DOCK_POSTS[spec.id]
    const post = new THREE.Mesh(postGeo, mats.darkSteel)
    post.position.set(at.x, 0.016, at.z)
    post.castShadow = true
    const band = new THREE.Mesh(
      bandGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: spec.accent,
          emissive: spec.accent,
          emissiveIntensity: 1.2,
        }),
      ),
    )
    band.position.set(at.x, 0.781, at.z)
    pads.set(post, spec.id)
    group.add(post, band)
  }

  // ---------------------------------------------------------------- Lamps
  const lampModel = assets.props.get('lamp')
  if (lampModel) {
    // The scan's panes are near-opaque; make them real glass so the bulb shows through
    lampModel.traverse((o) => {
      const m = (o as THREE.Mesh).material as
        | THREE.MeshStandardMaterial
        | undefined
      if (!m?.name?.includes('glass')) return
      m.map = null
      m.alphaMap = null
      m.color.set('#fff6e8')
      m.transparent = true
      m.opacity = 0.12
      m.roughness = 0.05
      m.metalness = 0
      m.depthWrite = false
      m.needsUpdate = true
    })
    instanceModel(
      group,
      lampModel,
      LAMPS.map(({ x, z }, i) =>
        place(x, bridgeHeight(x, z) + 0.015, z, (i % 2) * (Math.PI / 2)),
      ),
    )
  } else {
    const kit = new Kit().def(
      'lampPost',
      track(
        new THREE.CylinderGeometry(0.05, 0.09, 3.2, 12).translate(0, 1.6, 0),
      ),
      mats.darkSteel,
    )
    for (const { x, z } of LAMPS)
      kit.add('lampPost', place(x, bridgeHeight(x, z), z))
    kit.build(group)
  }
  const haloTex = track(
    radialTexture([
      [0, 'rgba(255,240,214,1)'],
      [0.1, 'rgba(255,220,170,0.5)'],
      [0.3, 'rgba(255,205,140,0.16)'],
      [0.6, 'rgba(255,195,120,0.04)'],
      [1, 'rgba(255,190,110,0)'],
    ]),
  )
  const haloMat = track(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      fog: false,
    }),
  )
  const poolMat = track(
    new THREE.MeshBasicMaterial({
      map: haloTex,
      color: '#ffd2a0',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
  )
  const poolGeo = track(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2))
  const bulbs = new Kit().def(
    'lampBulb',
    track(new THREE.SphereGeometry(0.125, 24, 18)),
    mats.lampGlobe,
    { cast: false, noAO: true },
  )
  for (const { x, z } of LAMPS) {
    const y = bridgeHeight(x, z)
    bulbs.add('lampBulb', place(x, y + 3.36, z))
    const halo = new THREE.Sprite(haloMat)
    halo.position.set(x, y + 3.36, z)
    halo.scale.setScalar(1.9)
    halo.userData.noAO = true
    const pool = new THREE.Mesh(poolGeo, poolMat)
    pool.position.set(x, y + 0.06, z)
    pool.userData.noAO = true
    pool.renderOrder = 2
    group.add(halo, pool)
  }
  bulbs.build(group)

  // A few real lights travel along with the visitor, always at the nearest lamps
  const travelling = Array.from({ length: renderBudget.lite ? 2 : 4 }, () => {
    const l = new THREE.PointLight('#ffd9a8', 0, 26, 2)
    l.visible = false
    group.add(l)
    return { light: l, lamp: -1, k: 0 }
  })
  const order = LAMPS.map((_, i) => i)

  // ---------------------------------------------------------------- Benches
  const benchKit = new Kit()
    .def('slat', track(new THREE.BoxGeometry(1.8, 0.035, 0.075)), mats.wood)
    .def('frame', track(new THREE.BoxGeometry(0.06, 0.04, 0.5)), mats.darkSteel)
    .def('leg', track(new THREE.BoxGeometry(0.06, 0.43, 0.05)), mats.darkSteel)
    .def('back', track(new THREE.BoxGeometry(0.06, 0.5, 0.04)), mats.darkSteel)
  for (const b of BENCHES) {
    const base = place(b.x, 0.015, b.z, b.yaw)
    const put = (part: string, m: THREE.Matrix4) =>
      benchKit.add(part, base.clone().multiply(m))
    for (let i = 0; i < 5; i++) put('slat', place(0, 0.44, -0.2 + i * 0.095))
    for (let i = 0; i < 4; i++) {
      put(
        'slat',
        place(0, 0.55 + i * 0.1, -0.265 - i * 0.02).multiply(
          new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.2),
        ),
      )
    }
    for (const sx of [-0.72, 0.72]) {
      put('frame', place(sx, 0.41, 0))
      put('leg', place(sx, 0.21, -0.2))
      put('leg', place(sx, 0.21, 0.2))
      put(
        'back',
        place(sx, 0.67, -0.31).multiply(
          new THREE.Matrix4().makeRotationX(-0.2),
        ),
      )
    }
  }
  benchKit.build(group)

  // ---------------------------------------------------------------- Small furniture
  const small = new Kit()
    .def(
      'bollard',
      track(
        lathe(
          [
            [0.001, 0],
            [0.12, 0],
            [0.12, 0.02],
            [0.07, 0.03],
            [0.066, 0.82],
            [0.074, 0.83],
            [0.074, 0.87],
            [0.055, 0.91],
            [0.001, 0.92],
          ],
          28,
        ),
      ),
      mats.darkSteel,
    )
    .def(
      'bin',
      track(
        lathe(
          [
            [0.001, 0],
            [0.2, 0],
            [0.205, 0.02],
            [0.225, 0.78],
            [0.24, 0.8],
            [0.24, 0.84],
            [0.2, 0.9],
            [0.13, 0.93],
            [0.125, 0.9],
            [0.001, 0.88],
          ],
          40,
        ),
      ),
      mats.darkSteel,
    )
    .def('soil', track(new THREE.BoxGeometry(1.65, 0.04, 0.55)), mats.soil, {
      cast: false,
    })
    .def('pit', track(new THREE.BoxGeometry(1.5, 0.02, 1.5)), mats.soil, {
      cast: false,
    })
    .def(
      'grate',
      track(
        new THREE.RingGeometry(0.78, 1.12, 4, 1)
          .rotateZ(Math.PI / 4)
          .rotateX(-Math.PI / 2),
      ),
      mats.rubber,
      { cast: false },
    )
  for (const { x, z } of BOLLARDS) small.add('bollard', place(x, 0.012, z))
  for (const { x, z } of BINS) small.add('bin', place(x, 0.012, z))
  for (const t of TREES) {
    if (!t.grate) continue
    small.add('pit', place(t.x, 0.02, t.z))
    small.add('grate', place(t.x, 0.034, t.z))
  }
  const planterM: THREE.Matrix4[] = []
  const shrubM: THREE.Matrix4[] = []
  const flowerM: THREE.Matrix4[] = []
  for (const p of PLANTERS) {
    planterM.push(place(p.x, 0.012, p.z, p.yaw, 1.55, 1.25, 1.55))
    small.add('soil', place(p.x, 0.5, p.z, p.yaw))
    for (let i = 0; i < 2; i++) {
      const u = (i - 0.5) * 0.75 - 0.35
      shrubM.push(
        place(
          p.x + Math.cos(p.yaw) * u,
          0.5,
          p.z - Math.sin(p.yaw) * u,
          p.yaw + i * 1.9,
          2.1,
          2.6,
          2.1,
        ),
      )
    }
    flowerM.push(place(p.x, 0.66, p.z, p.yaw, 0.85, 0.8, 0.45))
  }
  small.build(group)
  instanceModel(group, assets.props.get('planter'), planterM)
  instanceModel(group, assets.props.get('shrub'), shrubM, {
    cast: false,
    decor: true,
  })
  instanceModel(group, assets.props.get('flowers'), flowerM, {
    cast: false,
    decor: true,
  })
  instanceModel(
    group,
    assets.props.get('hydrant'),
    HYDRANTS.map(({ x, z }, i) => place(x + 0.22, 0.012, z, i * 0.8)),
    {
      decor: true,
      filter: (m) => !(m.material as THREE.Material).name.includes('aged'),
    },
  )

  // ---------------------------------------------------------------- Wayfinding
  const bladeGeo = track(new THREE.BoxGeometry(0.98, 0.184, 0.03))
  const poleGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 3.3, 24))
  const labels: [string, DistrictId][] = [
    ['Plaza', 'about'],
    ['Highlights', 'highlights'],
    ['Software & AI', 'software'],
    ['Foundry', 'mechanical'],
    ['Academics', 'academics'],
    ['Press', 'blog'],
  ]
  for (const p of SIGNPOSTS) {
    const pole = new THREE.Mesh(poleGeo, mats.darkSteel)
    pole.position.set(p.x, 1.65, p.z)
    pole.castShadow = true
    group.add(pole)
    const near = labels
      .map(([label, id]) => ({ label, s: SITES[id] }))
      .sort((a, b) => Math.abs(a.s.z - p.z) - Math.abs(b.s.z - p.z))
      .slice(0, 4)
    near.forEach(({ label, s }, k) => {
      const ang = Math.atan2(-(s.z - p.z), s.x - p.x)
      const tex = track(
        canvasTex(512, 96, (g, w, h) => {
          g.fillStyle = '#1c2a26'
          g.fillRect(0, 0, w, h)
          g.fillStyle = '#f2efe6'
          g.font = '600 44px Geist, system-ui, sans-serif'
          g.textBaseline = 'middle'
          g.fillText(label, 26, h / 2 + 2)
        }),
      )
      const face = track(
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
      )
      const blade = new THREE.Mesh(bladeGeo, face)
      blade.position.set(
        p.x + Math.cos(ang) * 0.52,
        2.36 + k * 0.22,
        p.z - Math.sin(ang) * 0.52,
      )
      blade.rotation.y = ang
      blade.castShadow = true
      group.add(blade)
    })
  }

  // ---------------------------------------------------------------- Bikes
  const wheelGeo = track(new THREE.TorusGeometry(0.33, 0.02, 12, 48))
  const tubeGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.78, 12))
  const loopGeo = track(new THREE.TorusGeometry(0.38, 0.024, 12, 40, Math.PI))
  const barGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.46, 8))
  const frameMats = ['#b3261e', '#1d6fa5', '#c98a12', '#23805a'].map((c) =>
    track(
      new THREE.MeshStandardMaterial({
        color: c,
        metalness: 0.4,
        roughness: 0.35,
      }),
    ),
  )
  for (const r of BIKE_RACKS) {
    const cluster = new THREE.Group()
    cluster.position.set(r.x, 0.012, r.z)
    cluster.rotation.y = r.yaw
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.72
      const loop = new THREE.Mesh(loopGeo, mats.aluminum)
      loop.position.set(0, 0.36, z)
      cluster.add(loop)
      if (i === 2) continue
      const bike = new THREE.Group()
      bike.position.set(0, 0.35, z + 0.16)
      bike.rotation.x = 0.06
      const part = (
        g: THREE.BufferGeometry,
        m: THREE.Material,
        x: number,
        y: number,
        rz = 0,
        sy = 1,
        rx = 0,
      ) => {
        const mesh = new THREE.Mesh(g, m)
        mesh.position.set(x, y, 0)
        mesh.rotation.set(rx, 0, rz)
        mesh.scale.y = sy
        mesh.castShadow = true
        bike.add(mesh)
      }
      const f = frameMats[i]
      part(wheelGeo, mats.rubber, 0.48, 0)
      part(wheelGeo, mats.rubber, -0.48, 0)
      part(tubeGeo, f, 0, 0.24, Math.PI / 2)
      part(tubeGeo, f, -0.22, 0.18, 0.25, 0.65)
      part(tubeGeo, f, 0.36, 0.22, -0.22, 0.75)
      part(barGeo, mats.aluminum, 0.3, 0.48, 0, 1, Math.PI / 2)
      cluster.add(bike)
    }
    group.add(cluster)
  }

  // ---------------------------------------------------------------- Cafés
  const cafeGuests: StandSpot[] = []
  const cafeModel = assets.props.get('cafe')
  let tableTop = 0.72
  if (cafeModel) {
    cafeModel.updateMatrixWorld(true)
    const chairs: THREE.Vector3[] = []
    const table = new THREE.Vector3()
    cafeModel.traverse((o) => {
      if (!o.name.startsWith('outdoor_table')) return
      const box = new THREE.Box3().setFromObject(o)
      if (box.isEmpty()) return
      const c = box.getCenter(new THREE.Vector3())
      if (/chair_0\d$/.test(o.name)) chairs.push(c)
      else if (/table$/.test(o.name)) {
        table.copy(c)
        tableTop = box.max.y
      }
    })
    const at: THREE.Matrix4[] = []
    for (const cafe of CAFES) {
      const m = place(cafe.x, 0.014, cafe.z, cafe.yaw)
      at.push(m)
      for (const ch of chairs.slice(0, cafe.guests)) {
        const seat = ch.clone().setY(0).applyMatrix4(m)
        const t = table.clone().setY(0).applyMatrix4(m)
        cafeGuests.push({
          x: seat.x,
          z: seat.z,
          yaw: Math.atan2(t.x - seat.x, t.z - seat.z),
          pose: 'sit',
          seated: true,
        })
      }
    }
    instanceModel(group, cafeModel, at)
  }
  const fabric = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
  )
  // Eight-panel parasol: panels sag between the ribs, with a hanging valance
  const canopyGeo = track(
    new THREE.PlaneGeometry(1, 1, 64, 10) as THREE.BufferGeometry,
  )
  {
    const p = canopyGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const a = (p.getX(i) + 0.5) * Math.PI * 2
      const r = 0.5 - p.getY(i)
      const rib = Math.abs(Math.sin(a * 4))
      const radius = PARASOL_RADIUS * r * (1 - 0.076 * rib)
      p.setXYZ(
        i,
        Math.sin(a) * radius,
        0.26 - 0.52 * r - rib * r * r * 0.06,
        Math.cos(a) * radius,
      )
    }
    canopyGeo.computeVertexNormals()
  }
  // Valance hangs from the canopy's own scalloped edge
  const valanceGeo = track(
    new THREE.PlaneGeometry(1, 1, 64, 1) as THREE.BufferGeometry,
  )
  {
    const p = valanceGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const a = (p.getX(i) + 0.5) * Math.PI * 2
      const rib = Math.abs(Math.sin(a * 4))
      const radius = PARASOL_RADIUS * (1 - 0.076 * rib)
      const drop = p.getY(i) > 0 ? 0 : 0.14
      p.setXYZ(
        i,
        Math.sin(a) * radius,
        -0.26 - rib * 0.06 - drop,
        Math.cos(a) * radius,
      )
    }
    valanceGeo.computeVertexNormals()
  }
  const cafeKit = new Kit()
    .def(
      'pole',
      track(new THREE.CylinderGeometry(0.026, 0.026, 2.5, 16)),
      mats.darkSteel,
    )
    .def(
      'base',
      track(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 32)),
      mats.darkSteel,
    )
    .def('canopy', canopyGeo, fabric, { receive: false })
    .def('valance', valanceGeo, fabric, { cast: false, receive: false })
    .def(
      'mug',
      track(new THREE.CylinderGeometry(0.042, 0.034, 0.095, 20)),
      mats.white,
      { cast: false },
    )
  for (const c of CAFES) {
    const col = new THREE.Color(c.color)
    const { x, z } = parasolAt(c)
    cafeKit.add('base', place(x, 0.05, z))
    cafeKit.add('pole', place(x, 1.26, z))
    cafeKit.add('canopy', place(x, 2.5, z), col)
    cafeKit.add('valance', place(x, 2.5, z), col)
    const m = place(c.x, 0.014, c.z, c.yaw)
    cafeKit.add('mug', m.clone().multiply(place(0.2, tableTop + 0.048, 0.1)))
    cafeKit.add('mug', m.clone().multiply(place(-0.18, tableTop + 0.048, 0.24)))
  }
  cafeKit.build(group)

  // ---------------------------------------------------------------- Canal boats
  const boats: { g: THREE.Group; phase: number }[] = []
  for (const [bx, phase] of [
    [-24, 0],
    [25, 2.1],
  ]) {
    const boat = new THREE.Group()
    const hull = new THREE.Shape()
    hull.moveTo(-1.9, -0.6)
    hull.lineTo(0.9, -0.62)
    hull.quadraticCurveTo(1.75, -0.45, 2.15, 0)
    hull.quadraticCurveTo(1.75, 0.45, 0.9, 0.62)
    hull.lineTo(-1.9, 0.6)
    hull.closePath()
    const hullGeo = track(
      new THREE.ExtrudeGeometry(hull, {
        depth: 0.3,
        bevelEnabled: true,
        bevelSize: 0.06,
        bevelThickness: 0.06,
        bevelSegments: 4,
        curveSegments: 20,
      }),
    )
    hullGeo.rotateX(-Math.PI / 2)
    hullGeo.translate(0, -0.16, 0)
    const hullMesh = new THREE.Mesh(hullGeo, mats.white)
    hullMesh.castShadow = true
    boat.add(hullMesh)
    addBox(boat, track, mats.wood, [2.7, 0.06, 1.06], [-0.45, 0.21, 0])
    boat.position.set(bx, -0.46, canalMid)
    group.add(markDynamic(boat))
    boats.push({ g: boat, phase })
  }

  function buildFlowerBed() {
    const r = ROUNDABOUTS.north
    const beds: THREE.Matrix4[] = []
    const shrubs: THREE.Matrix4[] = []
    for (let i = 0; i < 26; i++) {
      const a = i * 2.399
      const d = Math.sqrt((i + 0.5) / 26) * 3.9
      const m = place(
        r.x + Math.sin(a) * d,
        0.16,
        r.z + Math.cos(a) * d,
        a,
        1.2,
        1.3,
        1.2,
      )
      if (i % 3 === 0)
        shrubs.push(m.clone().multiply(place(0, 0, 0, 0, 1.8, 2.2, 1.8)))
      else beds.push(m)
    }
    instanceModel(group, assets.props.get('flowers'), beds, {
      cast: false,
      decor: true,
    })
    instanceModel(group, assets.props.get('shrub'), shrubs, {
      cast: false,
      decor: true,
    })
    const bed = new THREE.Mesh(
      track(new THREE.CircleGeometry(4.3, 64).rotateX(-Math.PI / 2)),
      mats.soil,
    )
    bed.position.set(r.x, 0.156, r.z)
    bed.receiveShadow = true
    group.add(bed)
  }

  let active: DistrictId | null = 'about'
  return {
    groundPickables,
    pads,
    cafeGuests,
    setActive(id) {
      active = id
    },
    update(nowSec, dt, focus) {
      const night = U.uNight.value
      mats.lampGlobe.emissiveIntensity = 0.35 + night * 7
      mats.cyan.emissiveIntensity = 0.35 + night * 1.5
      mats.amber.emissiveIntensity = 0.45 + night * 1.2
      haloMat.opacity = night * 0.8
      poolMat.opacity = night * 0.3
      haloMat.visible = poolMat.visible = night > 0.02

      order.sort(
        (a, b) =>
          (LAMPS[a].x - focus.x) ** 2 +
          (LAMPS[a].z - focus.z) ** 2 -
          (LAMPS[b].x - focus.x) ** 2 -
          (LAMPS[b].z - focus.z) ** 2,
      )
      const want = order.slice(0, travelling.length)
      const step = 1 - Math.exp(-5 * dt)
      for (const t of travelling) {
        const keep = want.includes(t.lamp)
        t.k += ((keep ? 1 : 0) - t.k) * step
        if (!keep && t.k < 0.04) {
          const next = want.find((i) => !travelling.some((o) => o.lamp === i))
          if (next !== undefined) {
            t.lamp = next
            const l = LAMPS[next]
            t.light.position.set(l.x, bridgeHeight(l.x, l.z) + 3.36, l.z)
          }
        }
        t.light.intensity = t.k * night * 60
        t.light.visible = night > 0.02
      }

      for (const [id, e] of rings) {
        const on = id === active
        e.ring.scale.setScalar(
          on
            ? 1.08 + Math.sin(nowSec * 3.8) * 0.06
            : 1 + Math.sin(nowSec * 2) * 0.02,
        )
        e.mat.opacity = on ? 0.92 : 0.45 + night * 0.25
      }
      for (const b of boats) {
        b.g.position.y = -0.47 + Math.sin(nowSec * 1.6 + b.phase) * 0.035
        b.g.rotation.z = Math.sin(nowSec * 1.2 + b.phase) * 0.025
        b.g.rotation.x = Math.cos(nowSec * 1.4 + b.phase) * 0.02
      }
    },
  }
}
