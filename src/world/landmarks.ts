// The six landmark buildings. Each is modelled in its own frame: front door at the origin, street
// along +Z, building running back along -Z. Interiors are added by `lobbies.ts`.
import * as THREE from 'three'
import type { DistrictId } from '@/lib/world-types'
import { markDynamic } from './batch'
import { U } from './env'
import { arc, canvasTex, Kit, lathe, place, sweep } from './kit'
import {
  FLOOR_Y,
  NOZZLE,
  PORCH_DEPTH,
  porchHalf,
  ROTUNDA,
  ROUNDABOUTS,
  SITES,
  TREAD,
  type Site,
} from './layout'
import { LOBBIES } from './lobby-data'
import {
  addBox,
  addBrickWindows,
  makeSign,
  type Palette,
  type Track,
} from './palette'

export interface LandmarksController {
  /** Building group per district, for click-to-travel */
  groups: Map<DistrictId, THREE.Group>
  update: (nowSec: number) => void
}

export function buildLandmarks(
  parent: THREE.Group,
  mats: Palette,
  track: Track,
): LandmarksController {
  const groups = new Map<DistrictId, THREE.Group>()
  const site = (id: DistrictId) => {
    const s = SITES[id]
    const g = new THREE.Group()
    g.name = `site-${id}`
    g.position.set(s.x, 0, s.z)
    g.rotation.y = s.yaw
    parent.add(g)
    groups.set(id, g)
    return g
  }

  /** Plinth, porch, three steps, canopy and its columns. */
  const porch = (
    g: THREE.Group,
    s: Site,
    o: { canopyY: number; accent: THREE.Material; stone?: THREE.Material },
  ) => {
    const stone = o.stone ?? mats.stone
    const w = porchHalf(s.id) * 2
    addBox(
      g,
      track,
      stone,
      [s.bw + 0.5, FLOOR_Y, s.bd + 0.2],
      [0, FLOOR_Y / 2, -s.bd / 2 - 0.1],
    )
    addBox(
      g,
      track,
      stone,
      [w, FLOOR_Y, PORCH_DEPTH],
      [0, FLOOR_Y / 2, PORCH_DEPTH / 2],
    )
    addBox(g, track, stone, [w, 0.3, TREAD], [0, 0.15, PORCH_DEPTH + TREAD / 2])
    addBox(
      g,
      track,
      stone,
      [w, 0.15, TREAD],
      [0, 0.075, PORCH_DEPTH + TREAD * 1.5],
    )
    // Contrasting nosings, as on any public stair
    for (const [y, z] of [
      [FLOOR_Y, PORCH_DEPTH],
      [0.3, PORCH_DEPTH + TREAD],
      [0.15, PORCH_DEPTH + TREAD * 2],
    ]) {
      addBox(
        g,
        track,
        mats.darkStone,
        [w, 0.012, 0.05],
        [0, y + 0.004, z - 0.03],
        { cast: false },
      )
    }
    addBox(
      g,
      track,
      mats.canopy,
      [w + 0.5, 0.16, PORCH_DEPTH + 0.5],
      [0, o.canopyY, PORCH_DEPTH / 2 + 0.2],
    )
    addBox(
      g,
      track,
      o.accent,
      [w + 0.5, 0.04, 0.05],
      [0, o.canopyY - 0.02, PORCH_DEPTH + 0.46],
      { cast: false },
    )
    addBox(
      g,
      track,
      mats.ceilingGlow,
      [w * 0.7, 0.03, 0.16],
      [0, o.canopyY - 0.09, PORCH_DEPTH * 0.55],
      { cast: false },
    )
    const col = track(
      new THREE.CylinderGeometry(0.085, 0.085, o.canopyY - FLOOR_Y, 24),
    )
    for (const k of [-1, 1]) {
      const m = new THREE.Mesh(col, mats.darkSteel)
      m.position.set(
        k * (w / 2 - 0.25),
        (o.canopyY + FLOOR_Y) / 2,
        PORCH_DEPTH - 0.25,
      )
      m.castShadow = true
      g.add(m)
    }
  }

  const sign = (
    g: THREE.Group,
    title: string,
    sub: string,
    accent: string,
    y: number,
    z: number,
    w = 6.4,
    h = 1.3,
  ) => {
    const m = makeSign(track, title, sub, accent, w, h)
    m.position.set(0, y, z)
    g.add(m)
  }

  // ======================================================== 01 Command Pavilion
  {
    const s = SITES.about
    const l = LOBBIES.about
    const g = site('about')
    const top = FLOOR_Y + l.h + 0.8
    porch(g, s, { canopyY: FLOOR_Y + l.h + 0.1, accent: mats.amber })
    const wing = (s.bw - l.w) / 2
    for (const k of [-1, 1]) {
      addBox(
        g,
        track,
        mats.pavilionGlass,
        [wing, top - FLOOR_Y, s.bd],
        [k * (l.w / 2 + wing / 2), (top + FLOOR_Y) / 2, -s.bd / 2],
      )
    }
    addBox(
      g,
      track,
      mats.pavilionGlass,
      [l.w, top - FLOOR_Y, s.bd - l.d],
      [0, (top + FLOOR_Y) / 2, -(s.bd + l.d) / 2],
    )
    addBox(g, track, mats.stone, [l.w, 0.8, l.d], [0, top - 0.4, -l.d / 2])
    addBox(
      g,
      track,
      mats.stone,
      [s.bw + 2.6, 0.55, s.bd + 3.4],
      [0, top + 0.27, -s.bd / 2 + 0.6],
    )
    addBox(
      g,
      track,
      mats.bronze,
      [s.bw + 2.7, 0.16, s.bd + 3.5],
      [0, top + 0.62, -s.bd / 2 + 0.6],
    )
    const col = track(new THREE.CylinderGeometry(0.18, 0.22, top, 32))
    for (const x of [-12.9, 12.9]) {
      for (const z of [1.5, -s.bd + 0.6]) {
        const m = new THREE.Mesh(col, mats.bronze)
        m.position.set(x, top / 2, z)
        m.castShadow = true
        g.add(m)
      }
    }
    sign(
      g,
      'MANVITH REDDY DAYAM',
      '01 · COMMAND PAVILION',
      '#f59e0b',
      top + 1.45,
      1.6,
      8.2,
      1.5,
    )
  }

  // Fountain and kinetic sculpture in the first roundabout
  const basin = new THREE.Group()
  basin.position.set(ROUNDABOUTS.south.x, 0.12, ROUNDABOUTS.south.z)
  const rim = new THREE.Mesh(
    track(
      sweep(
        [
          [-0.4, 0],
          [0.4, 0],
          [0.4, 0.42],
          [0.34, 0.48],
          [-0.34, 0.48],
          [-0.4, 0.42],
          [-0.4, 0],
        ],
        arc(0, 0, 4.5, 0, Math.PI * 2, 128),
        { closed: true },
      ),
    ),
    mats.stone,
  )
  rim.castShadow = true
  rim.receiveShadow = true
  const pool = new THREE.Mesh(
    track(new THREE.CircleGeometry(4.2, 96).rotateX(-Math.PI / 2)),
    mats.water,
  )
  pool.position.y = 0.34
  pool.userData.noAO = true
  const pedestal = new THREE.Mesh(
    track(
      lathe(
        [
          [0.001, 0],
          [0.85, 0],
          [0.7, 0.6],
          [0.42, 1.4],
          [0.001, 1.45],
        ],
        48,
      ),
    ),
    mats.bronze,
  )
  pedestal.castShadow = true
  const ringA = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.55, 0.075, 24, 128)),
    mats.aluminum,
  )
  const ringB = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.08, 0.06, 24, 96)),
    mats.brass,
  )
  const orb = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.4, 64, 48)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: '#e9edf0',
        metalness: 1,
        roughness: 0.04,
      }),
    ),
  )
  for (const m of [ringA, ringB, orb]) {
    m.position.y = 2.95
    m.castShadow = true
  }
  basin.add(
    rim,
    pool,
    pedestal,
    markDynamic(ringA),
    markDynamic(ringB),
    markDynamic(orb),
  )
  parent.add(basin)

  // ======================================================== 02 Signature Rotunda
  {
    const g = site('highlights')
    const [s0, s1, s2] = ROTUNDA.steps
    for (const [r, h] of [
      [s2, 0.15],
      [s1, 0.3],
      [s0, FLOOR_Y],
    ]) {
      const step = new THREE.Mesh(
        track(new THREE.CylinderGeometry(r, r, h, 128)),
        mats.concrete,
      )
      step.position.y = h / 2
      step.castShadow = true
      step.receiveShadow = true
      const nosing = new THREE.Mesh(
        track(
          new THREE.RingGeometry(r - 0.06, r + 0.004, 128).rotateX(
            -Math.PI / 2,
          ),
        ),
        mats.darkStone,
      )
      nosing.position.y = h + 0.005
      g.add(step, nosing)
    }
    const H = LOBBIES.highlights.h
    const colGeo = track(
      lathe(
        [
          [0.001, 0],
          [0.42, 0],
          [0.42, 0.16],
          [0.34, 0.26],
          [0.35, 2],
          [0.29, H - 0.45],
          [0.44, H - 0.15],
          [0.44, H],
          [0.001, H],
        ],
        28,
      ),
    )
    const kit = new Kit().def('rotundaCol', colGeo, mats.stone)
    for (let i = 0; i < ROTUNDA.columnCount; i++) {
      const a = ((i + 0.5) / ROTUNDA.columnCount) * Math.PI * 2
      kit.add(
        'rotundaCol',
        place(
          Math.sin(a) * ROTUNDA.columns,
          FLOOR_Y,
          Math.cos(a) * ROTUNDA.columns,
        ),
      )
    }
    kit.build(g)
    const R = ROTUNDA.columns
    const ent = new THREE.Mesh(
      track(
        sweep(
          [
            [-0.45, 0],
            [0.45, 0],
            [0.5, 0.35],
            [0.7, 0.7],
            [0.7, 0.95],
            [-0.45, 0.95],
            [-0.45, 0],
          ],
          arc(0, 0, R, 0, Math.PI * 2, 96),
          { closed: true, y: FLOOR_Y + H },
        ),
      ),
      mats.stone,
    )
    ent.castShadow = true
    ent.receiveShadow = true
    g.add(ent)
    const dome: [number, number][] = [
      [0.001, 0],
      [R + 0.1, 0],
      [R + 0.1, 0.35],
    ]
    for (let i = 0; i <= 20; i++) {
      const t = ((i / 20) * Math.PI) / 2
      dome.push([R * Math.cos(t), 0.35 + 4 * Math.sin(t)])
    }
    dome.push([0.35, 4.6], [0.3, 5.1], [0.001, 5.3])
    const domeMesh = new THREE.Mesh(track(lathe(dome, 96)), mats.bronze)
    domeMesh.position.y = FLOOR_Y + H + 0.95
    domeMesh.castShadow = true
    g.add(domeMesh)
    sign(
      g,
      'SIGNATURE ROTUNDA',
      '02 · SELECTED SYSTEMS & ESSAYS',
      '#fbbf24',
      FLOOR_Y + H + 0.5,
      R + 0.85,
      6,
      1.1,
    )
  }

  // ======================================================== 03 Software & AI Tower
  {
    const s = SITES.software
    const l = LOBBIES.software
    const g = site('software')
    const ground = FLOOR_Y + l.h
    porch(g, s, {
      canopyY: ground + 0.1,
      accent: mats.cyan,
      stone: mats.concrete,
    })
    const pier = (s.bw - l.w) / 2
    for (const k of [-1, 1]) {
      addBox(
        g,
        track,
        mats.towerGlass,
        [pier, l.h, s.bd],
        [k * (l.w / 2 + pier / 2), FLOOR_Y + l.h / 2, -s.bd / 2],
      )
    }
    addBox(
      g,
      track,
      mats.towerGlass,
      [l.w, l.h, s.bd - l.d],
      [0, FLOOR_Y + l.h / 2, -(s.bd + l.d) / 2],
    )
    const slab = (w: number, y: number) =>
      addBox(
        g,
        track,
        mats.concrete,
        [w + 0.6, 0.38, w + 0.6],
        [0, y + 0.19, -s.bd / 2],
      )
    slab(s.bw, ground)
    let y = ground + 0.38
    for (const [w, h] of [
      [15.2, 4.6],
      [12, 7.4],
      [9, 5.6],
    ]) {
      addBox(g, track, mats.towerGlass, [w, h, w], [0, y + h / 2, -s.bd / 2])
      slab(w, y + h)
      y += h + 0.38
    }
    for (const x of [-5.475, 5.475]) {
      addBox(
        g,
        track,
        mats.cyan,
        [0.12, 11.6, 0.14],
        [x, ground + 6.2, -0.08],
        { cast: false },
      )
    }
    const mast = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.08, 0.22, 5.5, 16)),
      mats.aluminum,
    )
    mast.position.set(0, y + 2.7, -s.bd / 2)
    mast.castShadow = true
    const beacon = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.2, 20, 16)),
      mats.cyan,
    )
    beacon.position.set(0, y + 5.5, -s.bd / 2)
    g.add(mast, beacon)
    addBox(
      g,
      track,
      mats.steel,
      [2.2, 1.35, 1.65],
      [2.2, y + 0.68, -s.bd / 2 - 1.5],
    )
    sign(
      g,
      'SOFTWARE & AI TOWER',
      '03 · FULL-STACK · KAFKA ML · VISION',
      '#38bdf8',
      ground + 1.0,
      1.0,
    )
  }

  // ======================================================== 04 Mechatronics Foundry
  const plumeMat = track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: { uTime: U.uTime, uNight: U.uNight },
      vertexShader: `
        varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){
          vUv = uv; vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime, uNight; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){
          float t = clamp(vUv.y, 0.0, 1.0);
          float core = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6);
          float diamonds = 0.45 + 0.55 * pow(abs(cos(t * 15.0)), 6.0);
          float flick = 0.9 + 0.1 * sin(uTime * 37.0 + t * 20.0);
          float a = core * diamonds * pow(1.0 - t, 1.5) * flick;
          vec3 col = mix(vec3(0.75, 0.95, 1.0), vec3(0.25, 0.55, 1.0), t);
          gl_FragColor = vec4(col * a * (0.5 + uNight * 0.9), 1.0);
        }`,
    }),
  )
  let plume: THREE.Mesh
  {
    const s = SITES.mechanical
    const l = LOBBIES.mechanical
    const g = site('mechanical')
    const top = 7.2
    const ground = FLOOR_Y + l.h
    porch(g, s, {
      canopyY: ground + 0.12,
      accent: mats.amber,
      stone: mats.concrete,
    })
    const pier = (s.bw - l.w) / 2
    for (const k of [-1, 1]) {
      addBox(
        g,
        track,
        mats.brick,
        [pier, top - FLOOR_Y, s.bd],
        [k * (l.w / 2 + pier / 2), (top + FLOOR_Y) / 2, -s.bd / 2],
      )
    }
    addBox(
      g,
      track,
      mats.brick,
      [l.w, top - FLOOR_Y, s.bd - l.d],
      [0, (top + FLOOR_Y) / 2, -(s.bd + l.d) / 2],
    )
    addBox(
      g,
      track,
      mats.brick,
      [l.w, top - ground, l.d],
      [0, (top + ground) / 2, -l.d / 2],
    )
    addBox(
      g,
      track,
      mats.darkSteel,
      [l.w + 0.5, 0.34, 0.36],
      [0, ground + 0.1, 0.02],
    )
    addBrickWindows(g, track, mats, {
      w: s.bw,
      d: s.bd,
      cz: -s.bd / 2,
      yBase: 1.7,
      ww: 1.5,
      wh: 3.6,
      pitch: 2.6,
      faces: ['+x', '-x', '-z'],
    })
    addBox(
      g,
      track,
      mats.concrete,
      [s.bw + 0.5, 0.3, s.bd + 0.5],
      [0, top + 0.1, -s.bd / 2],
    )
    // Sawtooth roof: zinc slopes, north-light glazing
    const saw = new THREE.Shape()
    saw.moveTo(-2.2, 0)
    saw.lineTo(2.2, 0)
    saw.lineTo(-0.9, 2.1)
    saw.closePath()
    const sawGeo = track(
      new THREE.ExtrudeGeometry(saw, { depth: s.bw, bevelEnabled: false }),
    )
    sawGeo.rotateY(Math.PI / 2)
    sawGeo.translate(-s.bw / 2, 0, 0)
    const seams = new Kit().def(
      'seam',
      track(new THREE.BoxGeometry(0.035, 0.05, 2.55)),
      mats.steel,
      { cast: false },
    )
    const glazing = track(new THREE.BoxGeometry(s.bw - 1, 1.9, 0.06))
    for (const z of [-2.3, -6.8, -11.3]) {
      const m = new THREE.Mesh(sawGeo, mats.steel)
      m.position.set(0, top + 0.25, z)
      m.castShadow = true
      m.receiveShadow = true
      g.add(m)
      const slope = Math.atan2(2.1, 3.1)
      for (let x = -s.bw / 2 + 0.3; x < s.bw / 2; x += 0.6) {
        seams.add(
          'seam',
          place(x, top + 1.32, z - 0.65)
            .multiply(new THREE.Matrix4().makeRotationX(-slope))
            .multiply(new THREE.Matrix4().makeScale(1, 1, 1.42)),
        )
      }
      const glass = new THREE.Mesh(glazing, mats.windowGlass)
      glass.position.set(0, top + 1.25, z + 1.58)
      glass.rotation.x = -Math.atan2(1.3, 2.1)
      g.add(glass)
    }
    seams.build(g)
    sign(
      g,
      'MECHATRONICS FOUNDRY',
      '04 · CFD · FEA · ROBOTICS',
      '#34d399',
      top - 0.15,
      0.3,
      6.2,
      1.1,
    )

    // Rocket nozzle on its stand, firing skyward
    const rig = new THREE.Group()
    rig.position.set(NOZZLE.x, 0.012, NOZZLE.z)
    const profile: [number, number][] = [
      [0.001, 0],
      [0.56, 0],
      [0.6, 0.04],
      [0.6, 0.16],
      [0.5, 0.17],
      [0.5, 0.55],
      [0.46, 0.8],
      [0.37, 1.05],
      [0.31, 1.25], // Sonic throat
      [0.36, 1.45],
      [0.5, 1.85],
      [0.66, 2.3],
      [0.79, 2.75],
      [0.86, 3.1],
      [0.835, 3.1],
      [0.76, 2.75],
      [0.63, 2.3],
      [0.46, 1.85],
      [0.31, 1.45],
      [0.26, 1.25],
      [0.001, 1.1],
    ]
    const nozzleMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#b98a5e',
        metalness: 1,
        roughness: 0.3,
        side: THREE.DoubleSide,
      }),
    )
    const nozzle = new THREE.Mesh(track(lathe(profile, 72)), nozzleMat)
    nozzle.position.y = 1.0
    nozzle.castShadow = true
    rig.add(nozzle)
    for (const [y, r] of [
      [0.3, 0.515],
      [0.62, 0.505],
      [1.62, 0.43],
      [2.05, 0.585],
      [2.5, 0.735],
      [3.05, 0.865],
    ]) {
      const hoop = new THREE.Mesh(
        track(new THREE.TorusGeometry(r, 0.022, 12, 72).rotateX(Math.PI / 2)),
        mats.aluminum,
      )
      hoop.position.y = 1 + y
      rig.add(hoop)
    }
    addBox(rig, track, mats.concrete, [2.2, 0.34, 2.2], [0, 0.17, 0])
    const strut = track(new THREE.CylinderGeometry(0.06, 0.06, 1, 16))
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      const from = new THREE.Vector3(
        Math.cos(a) * 0.95,
        0.34,
        Math.sin(a) * 0.95,
      )
      const to = new THREE.Vector3(Math.cos(a) * 0.5, 1.4, Math.sin(a) * 0.5)
      const m = new THREE.Mesh(strut, mats.darkSteel)
      m.position.copy(from).add(to).multiplyScalar(0.5)
      m.scale.y = from.distanceTo(to)
      m.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        to.sub(from).normalize(),
      )
      m.castShadow = true
      rig.add(m)
    }
    plume = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.1, 0.7, 2.6, 48, 1, true)),
      plumeMat,
    )
    plume.position.y = 5.3
    plume.userData.noAO = true
    rig.add(markDynamic(plume))
    parent.add(rig)
  }

  // ======================================================== 05 Academic hall
  let drawClock = () => {}
  let clockMinute = -1
  const clockMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f4ead6',
      emissive: '#ffe2b0',
      emissiveIntensity: 0.1,
      roughness: 0.6,
    }),
  )
  {
    const s = SITES.academics
    const l = LOBBIES.academics
    const g = site('academics')
    const top = 6
    const ground = FLOOR_Y + l.h
    porch(g, s, { canopyY: ground + 0.12, accent: mats.amber })
    const pier = (s.bw - l.w) / 2
    for (const k of [-1, 1]) {
      addBox(
        g,
        track,
        mats.brick,
        [pier, top - FLOOR_Y, s.bd],
        [k * (l.w / 2 + pier / 2), (top + FLOOR_Y) / 2, -s.bd / 2],
      )
    }
    addBox(
      g,
      track,
      mats.brick,
      [l.w, top - FLOOR_Y, s.bd - l.d],
      [0, (top + FLOOR_Y) / 2, -(s.bd + l.d) / 2],
    )
    addBox(
      g,
      track,
      mats.brick,
      [l.w, top - ground, l.d],
      [0, (top + ground) / 2, -l.d / 2],
    )
    addBox(
      g,
      track,
      mats.stone,
      [l.w + 0.6, 0.34, 0.3],
      [0, ground + 0.12, 0.05],
    )
    addBrickWindows(g, track, mats, {
      w: s.bw,
      d: s.bd,
      cz: -s.bd / 2,
      yBase: 1.5,
      ww: 1.4,
      wh: 3.2,
      pitch: 2.4,
      faces: ['+x', '-x', '-z'],
    })
    addBox(
      g,
      track,
      mats.stone,
      [s.bw + 0.5, 0.4, s.bd + 0.5],
      [0, top + 0.2, -s.bd / 2],
    )
    addBox(
      g,
      track,
      mats.cloisterGlass,
      [s.bw - 2, 3.2, s.bd - 2],
      [0, top + 2, -s.bd / 2],
    )
    addBox(
      g,
      track,
      mats.stone,
      [s.bw - 1.2, 0.5, s.bd - 1.2],
      [0, top + 3.85, -s.bd / 2],
    )
    for (const x of [-4, -1.2, 1.6]) {
      const panel = addBox(
        g,
        track,
        mats.towerGlass,
        [2.1, 0.08, 1.25],
        [x, top + 4.4, -s.bd / 2 + 1],
      )
      panel.rotation.x = 0.32
    }
    // Bell tower
    const tx = -5.6
    const tz = -s.bd + 3.2
    addBox(g, track, mats.brick, [3.8, 18.5, 3.8], [tx, 9.25, tz])
    addBox(g, track, mats.stone, [4.2, 0.4, 4.2], [tx, 18.3, tz])
    const cap = new THREE.Mesh(
      track(new THREE.ConeGeometry(2.9, 2.8, 4)),
      mats.bronze,
    )
    cap.rotation.y = Math.PI / 4
    cap.position.set(tx, 19.9, tz)
    cap.castShadow = true
    g.add(cap)
    // Working clock: the visitor's local time
    let ctx: CanvasRenderingContext2D | null = null
    const paint = (c: CanvasRenderingContext2D) => {
      const now = new Date()
      clockMinute = now.getMinutes()
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.fillStyle = '#f4ead6'
      c.fillRect(0, 0, 256, 256)
      c.translate(128, 128)
      c.fillStyle = '#1b1a18'
      for (let i = 0; i < 60; i++) {
        c.save()
        c.rotate((i / 60) * Math.PI * 2)
        const major = i % 5 === 0
        c.fillRect(major ? -3.5 : -1, -114, major ? 7 : 2, major ? 22 : 9)
        c.restore()
      }
      const hand = (turn: number, len: number, w: number) => {
        c.save()
        c.rotate(turn * Math.PI * 2)
        c.fillRect(-w / 2, -len, w, len + 16)
        c.restore()
      }
      hand(((now.getHours() % 12) + clockMinute / 60) / 12, 62, 9)
      hand(clockMinute / 60, 94, 6)
      c.beginPath()
      c.arc(0, 0, 8, 0, Math.PI * 2)
      c.fill()
    }
    const tex = track(
      canvasTex(256, 256, (c) => {
        ctx = c
        paint(c)
      }),
    )
    clockMat.map = tex
    clockMat.emissiveMap = tex
    clockMat.color.set('#ffffff')
    drawClock = () => {
      if (!ctx) return
      paint(ctx)
      tex.needsUpdate = true
    }
    const face = track(new THREE.CircleGeometry(1.15, 64))
    const bezel = track(new THREE.TorusGeometry(1.17, 0.09, 16, 72))
    for (const [dx, dz, ry] of [
      [1.93, 0, Math.PI / 2],
      [-1.93, 0, -Math.PI / 2],
      [0, 1.93, 0],
    ]) {
      const f = new THREE.Mesh(face, clockMat)
      f.position.set(tx + dx, 15.6, tz + dz)
      f.rotation.y = ry
      const b = new THREE.Mesh(bezel, mats.bronze)
      b.position.copy(f.position)
      b.rotation.y = ry
      g.add(f, b)
    }
    sign(
      g,
      'ACADEMIC HALL',
      '05 · COMPUTER SCIENCE & MECHANICAL ENGINEERING',
      '#a78bfa',
      ground + 0.95,
      0.35,
      6.4,
      1.1,
    )
  }

  // ======================================================== 06 Press & observatory
  const dish = new THREE.Group()
  {
    const s = SITES.blog
    const l = LOBBIES.blog
    const g = site('blog')
    const top = FLOOR_Y + l.h + 1.2
    porch(g, s, { canopyY: FLOOR_Y + l.h + 0.1, accent: mats.amber })
    const wing = (s.bw - l.w) / 2
    for (const k of [-1, 1]) {
      addBox(
        g,
        track,
        mats.pressGlass,
        [wing, top - FLOOR_Y, s.bd],
        [k * (l.w / 2 + wing / 2), (top + FLOOR_Y) / 2, -s.bd / 2],
      )
    }
    addBox(
      g,
      track,
      mats.pressGlass,
      [l.w, top - FLOOR_Y, s.bd - l.d],
      [0, (top + FLOOR_Y) / 2, -(s.bd + l.d) / 2],
    )
    addBox(g, track, mats.concrete, [l.w, 1.2, l.d], [0, top - 0.6, -l.d / 2])
    addBox(
      g,
      track,
      mats.concrete,
      [s.bw + 2, 0.5, s.bd + 2.6],
      [0, top + 0.25, -s.bd / 2 + 0.5],
    )
    for (const x of [-8.5, -6, 6, 8.5]) {
      const panel = addBox(
        g,
        track,
        mats.towerGlass,
        [2.1, 0.08, 1.25],
        [x, top + 0.85, -s.bd / 2 + 1],
      )
      panel.rotation.x = 0.32
    }
    const ped = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.75, 1.15, 2.2, 48)),
      mats.darkSteel,
    )
    ped.position.set(0, top + 1.6, -s.bd / 2)
    ped.castShadow = true
    g.add(ped)
    dish.position.set(0, top + 3.1, -s.bd / 2)
    const tilt = Math.PI * 0.34
    const bowl = new THREE.Mesh(
      track(
        lathe(
          [
            [0.001, 0],
            [1.2, 0.18],
            [2.3, 0.68],
            [3.1, 1.42],
            [3.02, 1.48],
            [1.15, 0.25],
            [0.001, 0.08],
          ],
          64,
        ).rotateX(tilt),
      ),
      mats.aluminum,
    )
    bowl.castShadow = true
    const horn = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.12, 0.18, 2.2, 20)),
      mats.darkSteel,
    )
    horn.rotation.x = tilt
    horn.position.set(0, 1.1, 1.3)
    const tip = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.2, 20, 16)),
      mats.amber,
    )
    tip.position.set(0, 1.85, 2.15)
    dish.add(bowl, horn, tip)
    g.add(markDynamic(dish))
    sign(
      g,
      'EDITORIAL PRESS & COMMS',
      '06 · ARTICLES · TAGS · CONTACT',
      '#f472b6',
      top + 1.1,
      1.5,
      7.4,
      1.3,
    )
  }

  return {
    groups,
    update(nowSec) {
      ringA.rotation.y = nowSec * 0.42
      ringA.rotation.x = Math.sin(nowSec * 0.3) * 0.25
      ringB.rotation.z = -nowSec * 0.68
      ringB.rotation.y = nowSec * 0.5
      const p = 0.97 + Math.sin(nowSec * 23) * 0.03
      plume.scale.set(p, 1, p)
      dish.rotation.y = Math.sin(nowSec * 0.22) * 0.65
      clockMat.emissiveIntensity = 0.06 + U.uNight.value * 0.9
      if (new Date().getMinutes() !== clockMinute) drawClock()
    },
  }
}
