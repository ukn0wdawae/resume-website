// Authored concept cars (full interiors, ~100k triangles up close, ~18k far away) with layered
// flake paint, steering and rolling wheels, brake lights, body roll and night headlights. Traffic
// drives one long loop up the street and back, stopping for crossings, people and other cars.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CarId, WorldAssets } from './assets'
import { markDynamic } from './batch'
import type { Crossings } from './crossings'
import { U } from './env'
import {
  BAY,
  bridgeHeight,
  carLoop,
  CROSSWALK_HALF,
  CROSSWALKS,
  PARKED,
  ROUNDABOUTS,
  type Placed,
} from './layout'
import { radialTexture, renderBudget } from './materials'
import type { CrowdAgent } from './people'

/**
 * Moving cars by device class. Each car is dozens of draw calls in every pass, so the street
 * carries only a handful; phones and GPU-less browsers fewer still.
 */
export const LIVE_CARS = { desktop: 5, lite: 3, lowPower: 2 } as const

export const liveCarCount = () =>
  renderBudget.lowPower
    ? LIVE_CARS.lowPower
    : renderBudget.lite
      ? LIVE_CARS.lite
      : LIVE_CARS.desktop

export interface CampusVehiclesController {
  group: THREE.Group
  liveCars: THREE.Group[]
  parkedCars: THREE.Group[]
  /** True when every car near crossing `i` has stopped or is too far off to matter */
  crossingClear: (i: number) => boolean
  /** Is (x, z), grown by `radius`, inside a moving car? */
  contains: (x: number, z: number, radius: number) => boolean
  /** Moves a point out of any moving car's body */
  pushOut: (x: number, z: number, radius: number) => Placed & { hit: boolean }
  update: (
    dt: number,
    camera: THREE.Vector3,
    player: Placed | null,
    people: readonly CrowdAgent[],
    crossings: Crossings,
  ) => void
  dispose: () => void
}

interface Wheel {
  spin: THREE.Object3D[]
  hub: THREE.Object3D[]
  radius: number
  front: boolean
}

interface BuiltCar {
  root: THREE.Group
  /** Sprung mass: everything that rolls and pitches on the suspension */
  chassis: THREE.Group
  lod0: THREE.Object3D
  lod1: THREE.Object3D
  wheels: Wheel[]
  wheelbase: number
  brakeMat: THREE.MeshStandardMaterial
  halfLength: number
}

export function createCampusVehicles(
  parentGroup: THREE.Group,
  assets: WorldAssets,
): CampusVehiclesController {
  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r)
    return r
  }

  const group = new THREE.Group()
  group.name = 'campus-vehicles'
  parentGroup.add(group)

  // ---- Materials. Geometry carries ray-traced AO in its vertex colours.
  const phys = (o: THREE.MeshPhysicalMaterialParameters) =>
    track(new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }))
  const std = (o: THREE.MeshStandardMaterialParameters) =>
    track(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }))

  const shared: Record<string, THREE.Material> = {
    paint2: phys({
      color: '#0b0c0e',
      roughness: 0.28,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    }),
    gloss: phys({
      color: '#060709',
      roughness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    }),
    matte: std({ color: '#141518', roughness: 0.72 }),
    metal: std({ color: '#3b3e43', metalness: 0.9, roughness: 0.42 }),
    chrome: std({ color: '#e4e7ea', metalness: 1, roughness: 0.1 }),
    interior: std({ color: '#131417', roughness: 0.62 }),
    trim: std({ color: '#4a1512', roughness: 0.5 }),
    rim: std({ color: '#b7bcc3', metalness: 1, roughness: 0.24 }),
    rim2: std({ color: '#111215', metalness: 0.5, roughness: 0.34 }),
    tire: std({ color: '#0e0f10', roughness: 0.9 }),
    disc: std({ color: '#84888e', metalness: 1, roughness: 0.36 }),
    caliper: phys({ color: '#b01019', roughness: 0.32, clearcoat: 0.8 }),
    mirror: std({ color: '#ffffff', metalness: 1, roughness: 0.03 }),
    glass: track(
      new THREE.MeshPhysicalMaterial({
        color: '#05080b',
        roughness: 0.02,
        metalness: 0,
        specularIntensity: 1,
        ior: 1.52,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
    ),
    lens: track(
      new THREE.MeshPhysicalMaterial({
        color: '#e9f0f6',
        roughness: 0.02,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    ),
    signal: track(
      new THREE.MeshStandardMaterial({
        color: '#ff8a1e',
        emissive: '#ff7a10',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }),
    ),
  }
  const headMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#eef6ff',
      emissiveIntensity: 2,
      roughness: 0.2,
    }),
  )
  shared.head = headMat

  const flakePaint = (hex: string, metalness = 0.6, roughness = 0.34) => {
    const m = phys({
      color: hex,
      metalness,
      roughness,
      clearcoat: 1,
      clearcoatRoughness: 0.025,
      envMapIntensity: 1.15,
    })
    m.customProgramCacheKey = () => 'campus-flake-paint-v1'
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFlake;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvFlake = position;',
        )
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vFlake;
          vec3 fh3(vec3 p){ p = vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6))); return fract(sin(p) * 43758.5453) - 0.5; }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            // Metallic flakes perturb only the base coat; the clear coat stays mirror smooth
            vec3 fp = vFlake * 420.0;
            float ff = 1.0 - smoothstep(0.25, 1.1, length(fwidth(fp)));
            normal = normalize(normal + fh3(floor(fp)) * 0.16 * ff);
          }`,
        )
    }
    return m
  }

  // Far LOD: fold every opaque trim material into one vertex-coloured mesh per moving part, so a
  // distant car costs 8 draws instead of 32. Geometry is cached and shared per model.
  const trimMat = std({ color: '#ffffff', metalness: 0.35, roughness: 0.42 })
  const trimCache = new Map<string, THREE.BufferGeometry>()
  const flattenTrim = (
    id: CarId,
    lod: THREE.Object3D,
    paint: THREE.Material,
    brake: THREE.Material,
  ) => {
    const keep = new Set<THREE.Material>([
      paint,
      brake,
      shared.glass,
      shared.lens,
      headMat,
    ])
    const parents = new Map<THREE.Object3D, THREE.Mesh[]>()
    lod.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || keep.has(mesh.material as THREE.Material)) return
      const p = mesh.parent ?? lod
      const list = parents.get(p)
      if (list) list.push(mesh)
      else parents.set(p, [mesh])
    })
    for (const [parent, meshes] of parents) {
      if (meshes.length < 2) continue
      const key = `${id}/${parent.name}`
      let geo = trimCache.get(key)
      if (!geo) {
        const c = new THREE.Color()
        const parts = meshes.map((mesh) => {
          const src = mesh.geometry
          const n = src.attributes.position.count
          const pos = new Float32Array(n * 3)
          const nor = new Float32Array(n * 3)
          const col = new Float32Array(n * 3)
          c.copy((mesh.material as THREE.MeshStandardMaterial).color)
          for (let i = 0; i < n; i++) {
            pos.set(
              [
                src.attributes.position.getX(i),
                src.attributes.position.getY(i),
                src.attributes.position.getZ(i),
              ],
              i * 3,
            )
            nor.set(
              [
                src.attributes.normal.getX(i),
                src.attributes.normal.getY(i),
                src.attributes.normal.getZ(i),
              ],
              i * 3,
            )
            const ao = src.attributes.color?.getX(i) ?? 1
            col.set([c.r * ao, c.g * ao, c.b * ao], i * 3)
          }
          const g = new THREE.BufferGeometry()
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
          g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
          g.setAttribute('color', new THREE.BufferAttribute(col, 3))
          g.setIndex(
            src.index
              ? Array.from(src.index.array)
              : Array.from({ length: n }, (_, i) => i),
          )
          mesh.updateMatrix()
          return g.applyMatrix4(mesh.matrix)
        })
        const merged = mergeGeometries(parts)
        if (!merged) continue
        geo = track(merged)
        trimCache.set(key, geo)
      }
      const out = new THREE.Mesh(geo, trimMat)
      out.castShadow = true
      out.receiveShadow = true
      out.userData.noAO = true
      for (const m of meshes) m.removeFromParent()
      parent.add(out)
    }
  }

  // ---- Assemble a car from its authored LODs
  const build = (
    id: CarId,
    paint: THREE.Material,
    overrides: Record<string, THREE.Material> = {},
  ): BuiltCar | null => {
    const src = assets.cars.get(id)
    if (!src) return null
    const model = src.clone(true)
    const brakeMat = track(
      new THREE.MeshStandardMaterial({
        color: '#5a0508',
        emissive: '#ff1522',
        emissiveIntensity: 0.6,
        roughness: 0.3,
      }),
    )
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const name = (mesh.material as THREE.Material).name
      mesh.material =
        name === 'paint'
          ? paint
          : name === 'tail'
            ? brakeMat
            : overrides[name] ?? shared[name] ?? shared.matte
      const solid = name !== 'glass' && name !== 'lens'
      mesh.castShadow =
        solid &&
        (name === 'paint' ||
          name === 'tire' ||
          name === 'gloss' ||
          name === 'paint2')
      mesh.receiveShadow = solid
      if (!solid) mesh.userData.noAO = true
    })

    const lod1 = model.getObjectByName('lod1')
    if (!lod1) return null
    // The phone pack ships only the lighter model
    const lod0 = model.getObjectByName('lod0') ?? new THREE.Group()
    // AO is baked into the vertex colours, so cars sit out the screen-space pass
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.userData.noAO = true
    })
    flattenTrim(id, lod1, paint, brakeMat)

    const root = new THREE.Group()
    root.name = `car-${id}`
    markDynamic(root)
    const chassis = new THREE.Group()
    root.add(chassis)
    const wheels: Wheel[] = []
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      const w: Wheel = { spin: [], hub: [], radius: 0.42, front: k[0] === 'F' }
      for (const lod of [lod0, lod1]) {
        const hub = lod.getObjectByName(`wheel_${k}_${lod.name}`)
        const spin = lod.getObjectByName(`spin_${k}_${lod.name}`)
        if (!hub || !spin) continue
        w.radius = (hub.userData.radius as number) ?? w.radius
        w.hub.push(hub)
        w.spin.push(spin)
      }
      wheels.push(w)
    }
    // Bodies ride on the chassis; wheels stay planted on the road
    const unsprung = new THREE.Group()
    root.add(unsprung)
    for (const lod of [lod0, lod1]) {
      const shell = new THREE.Group()
      const hubs = new THREE.Group()
      for (const ch of [...lod.children]) {
        ;(ch.name.startsWith('wheel_') ? hubs : shell).add(ch)
      }
      chassis.add(shell)
      unsprung.add(hubs)
      lod.userData.parts = [shell, hubs]
    }
    const zs = wheels.map((w) => w.hub[0]?.position.z ?? 0)
    group.add(root)
    return {
      root,
      chassis,
      lod0,
      lod1,
      wheels,
      wheelbase: Math.max(1, Math.max(...zs) - Math.min(...zs)),
      brakeMat,
      halfLength: 2.4,
    }
  }

  const setLod = (car: BuiltCar, near: boolean) => {
    const swap = (lod: THREE.Object3D, on: boolean) => {
      const [shell, hubs] = lod.userData.parts as THREE.Object3D[]
      if ((shell.parent !== null) === on) return
      if (on) {
        car.chassis.add(shell)
        car.root.add(hubs)
      } else {
        shell.removeFromParent()
        hubs.removeFromParent()
      }
    }
    swap(car.lod0, near)
    swap(car.lod1, !near)
  }

  // ---- Soft contact shadow + night light pools (additive decals, no extra lights)
  const blobTex = track(
    radialTexture([
      [0, 'rgba(0,0,0,0.85)'],
      [0.55, 'rgba(0,0,0,0.5)'],
      [1, 'rgba(0,0,0,0)'],
    ]),
  )
  const beamTex = track(
    radialTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.35, 'rgba(255,255,255,0.42)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  )
  const flat = track(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
  const blobMat = track(
    new THREE.MeshBasicMaterial({
      map: blobTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  )
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      map: beamTex,
      color: '#dfeaff',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
  )
  const tailPoolMat = track(
    new THREE.MeshBasicMaterial({
      map: beamTex,
      color: '#ff2a2a',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
  )
  const dressCar = (car: BuiltCar, lights: boolean) => {
    const blob = new THREE.Mesh(flat, blobMat)
    blob.scale.set(2.5, 1, 5.5)
    blob.position.y = 0.012
    blob.userData.noAO = true
    blob.renderOrder = 1
    car.root.add(blob)
    if (!lights) return
    for (const sx of [-0.62, 0.62]) {
      const beam = new THREE.Mesh(flat, beamMat)
      beam.scale.set(2.2, 1, 12.5)
      beam.position.set(sx * 1.25, 0.02, 7.6)
      beam.userData.noAO = true
      beam.renderOrder = 2
      car.root.add(beam)
    }
    const tail = new THREE.Mesh(flat, tailPoolMat)
    tail.scale.set(2.6, 1, 2.8)
    tail.position.set(0, 0.02, -3.2)
    tail.userData.noAO = true
    tail.renderOrder = 2
    car.root.add(tail)
  }

  // ---- Colourways
  const rosso = flakePaint('#8f0a10', 0.55, 0.3)
  const pearl = flakePaint('#cfd5da', 0.35, 0.3)
  const midnight = flakePaint('#0a1e45', 0.7, 0.32)
  const silver = flakePaint('#8d949c', 0.85, 0.32)
  const graphite = flakePaint('#1d2126', 0.8, 0.34)
  const emerald = flakePaint('#05382c', 0.7, 0.32)
  const amber = flakePaint('#b0570a', 0.6, 0.3)
  const tan = std({ color: '#7a5233', roughness: 0.5 })
  const ivory = std({ color: '#b9b2a4', roughness: 0.52 })

  // =========================================================================
  // LIVE TRAFFIC: one loop, north on the right, round, and back
  // =========================================================================
  const loop = new THREE.CatmullRomCurve3(
    carLoop().map(([x, z]) => new THREE.Vector3(x, bridgeHeight(x, z), z)),
    true,
    'centripetal',
  )
  loop.arcLengthDivisions = 4000
  const L = loop.getLength()
  const wrap = (s: number) => ((s % L) + L) % L
  const at = (s: number, out: THREE.Vector3) =>
    loop.getPointAt(wrap(s) / L, out)

  // Distance along the loop of each crossing, in each direction
  const crossingAt: { i: number; s: number }[] = []
  {
    const p = new THREE.Vector3()
    const q = new THREE.Vector3()
    for (let s = 0; s < L; s += 0.25) {
      at(s, p)
      at(s + 0.25, q)
      CROSSWALKS.forEach((z, i) => {
        if (Math.abs(p.x) < 3 && (p.z - z) * (q.z - z) <= 0 && p.z !== q.z) {
          if (!crossingAt.some((c) => c.i === i && Math.abs(c.s - s) < 2)) {
            crossingAt.push({ i, s })
          }
        }
      })
    }
  }
  const HALF = 2.45
  /** From a car's centre to where it must stop, short of the stripes */
  const STOP = CROSSWALK_HALF + 1.1 + HALF

  interface Traffic {
    car: BuiltCar
    s: number
    cruise: number
    v: number
    steer: number
    roll: number
    pitch: number
    brake: number
    stopping: boolean
  }
  const traffic: Traffic[] = []
  const liveCars: THREE.Group[] = []
  const addLive = (car: BuiltCar | null, u: number, cruise: number) => {
    if (!car) return
    dressCar(car, true)
    liveCars.push(car.root)
    traffic.push({
      car,
      s: u * L,
      cruise,
      v: cruise,
      steer: 0,
      roll: 0,
      pitch: 0,
      brake: 0,
      stopping: false,
    })
  }
  // A calm street: a handful of cars spread evenly round the loop
  const fleet: [CarId, THREE.Material, Record<string, THREE.Material>, number][] =
    [
      ['concept', rosso, { trim: tan }, 8.6],
      ['ev', pearl, {}, 8.0],
      ['hyper', amber, {}, 9.0],
      ['gt', emerald, {}, 8.1],
      ['ev', midnight, {}, 8.3],
    ]
  const fleetSize = Math.min(fleet.length, liveCarCount())
  for (let k = 0; k < fleetSize; k++) {
    const [id, paint, extra, cruise] = fleet[k]
    addLive(build(id, paint, extra), 0.04 + k / fleetSize, cruise)
  }

  // =========================================================================
  // PARKED along the kerb, with charging posts
  // =========================================================================
  const parkedCars: THREE.Group[] = []
  const parked: BuiltCar[] = []
  const postMat = track(
    new THREE.MeshStandardMaterial({
      color: '#2a2d31',
      roughness: 0.4,
      metalness: 0.5,
    }),
  )
  const screenMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0a0f14',
      emissive: '#39d0a0',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  )
  const postGeo = track(new RoundedBoxGeometry(0.2, 1.32, 0.34, 5, 0.05))
  const screenGeo = track(new RoundedBoxGeometry(0.02, 0.34, 0.22, 3, 0.008))
  const models: [CarId, THREE.Material, Record<string, THREE.Material>][] = [
    ['hyper', rosso, {}],
    ['concept', graphite, { trim: tan }],
    ['gt', midnight, {}],
    ['concept', emerald, { trim: ivory }],
    ['ev', silver, {}],
    ['hyper', midnight, {}],
    ['gt', amber, {}],
  ]
  PARKED.forEach((p, i) => {
    const x = p.side * BAY.x
    const post = new THREE.Mesh(postGeo, postMat)
    post.position.set(
      p.side * (BAY.x + BAY.halfW + 0.1),
      0.66,
      p.z - p.side * 2.3,
    )
    post.castShadow = true
    const screen = new THREE.Mesh(screenGeo, screenMat)
    screen.position.set(post.position.x - p.side * 0.105, 1.05, post.position.z)
    group.add(post, screen)
    if (p.empty) return
    const [id, paint, extra] = models[i % models.length]
    const car = build(id, paint, extra)
    if (!car) return
    dressCar(car, false)
    car.root.position.set(x, 0.02, p.z)
    // Facing with the traffic on its side of the road
    car.root.rotation.y = p.side > 0 ? Math.PI : 0
    for (const w of car.wheels) {
      if (w.front) for (const h of w.hub) h.rotation.y = i % 2 ? 0.2 : -0.12
    }
    car.brakeMat.emissiveIntensity = 0.12
    parked.push(car)
    parkedCars.push(car.root)
  })

  const LOD_NEAR = renderBudget.lowPower || renderBudget.lite ? 0 : 17 * 17
  const pos = new THREE.Vector3()
  const ahead = new THREE.Vector3()
  const far = new THREE.Vector3()

  /** Past this, the front bumper is about to touch the stripes: no stopping now */
  const COMMITTED = -1.0

  const inside = (t: Traffic, x: number, z: number, radius: number) => {
    const r = t.car.root
    const dx = x - r.position.x
    const dz = z - r.position.z
    if (dx * dx + dz * dz > 25) return false
    const c = Math.cos(r.rotation.y)
    const n = Math.sin(r.rotation.y)
    return (
      Math.abs(dx * c - dz * n) < 1.12 + radius &&
      Math.abs(dx * n + dz * c) < HALF + radius
    )
  }

  /** Free road ahead of the bumper, metres. */
  const clearAhead = (
    t: Traffic,
    player: Placed | null,
    people: readonly CrowdAgent[],
    range: number,
  ): number => {
    let best = range
    // From the bumper forward: someone alongside is not in the way
    for (let d = HALF - 0.2; d <= range + HALF; d += 1) {
      const gap = Math.max(0, d - HALF)
      if (gap >= best) break
      at(t.s + d, ahead)
      const blockedBy = (x: number, z: number, r: number) =>
        (ahead.x - x) ** 2 + (ahead.z - z) ** 2 < r * r
      if (player && blockedBy(player.x, player.z, 2.15))
        best = Math.min(best, gap)
      for (const p of people) {
        if (blockedBy(p.x, p.z, 1.95)) best = Math.min(best, gap)
      }
    }
    for (const o of traffic) {
      if (o === t) continue
      const gap = wrap(o.s - t.s)
      if (gap < range + HALF * 2)
        best = Math.min(best, Math.max(0, gap - HALF * 2 - 0.9))
    }
    return best
  }

  return {
    group,
    liveCars,
    parkedCars,
    crossingClear(i) {
      for (const c of crossingAt) {
        if (c.i !== i) continue
        for (const t of traffic) {
          const to = wrap(c.s - t.s)
          const room = to - STOP
          // On top of the stripes, just leaving them, or unable to stop in time
          if (room < COMMITTED + 0.05) return false
          if (L - to < CROSSWALK_HALF + HALF + 0.8) return false
          if (room < 26 && t.v > 0.4 && room < (t.v * t.v) / 6 + 0.6)
            return false
        }
      }
      return true
    },
    contains(x, z, radius) {
      return traffic.some((t) => inside(t, x, z, radius))
    },
    pushOut(x, z, radius) {
      let hit = false
      for (const t of traffic) {
        const r = t.car.root
        const dx = x - r.position.x
        const dz = z - r.position.z
        if (dx * dx + dz * dz > 25) continue
        const c = Math.cos(r.rotation.y)
        const n = Math.sin(r.rotation.y)
        let lx = dx * c - dz * n
        let lz = dx * n + dz * c
        const hx = 1.12 + radius
        const hz = HALF + radius
        if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue
        hit = true
        if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = Math.sign(lx || 1) * hx
        else lz = Math.sign(lz || 1) * hz
        x = r.position.x + lx * c + lz * n
        z = r.position.z - lx * n + lz * c
      }
      return { x, z, hit }
    },
    update(dt, camera, player, people, crossings) {
      const step = Math.min(Math.max(dt, 0.001), 0.1)
      const night = U.uNight.value
      headMat.emissiveIntensity = 1.6 + night * 6
      ;(shared.signal as THREE.MeshStandardMaterial).emissiveIntensity =
        0.3 + night * 0.8
      beamMat.opacity = night * 0.26
      tailPoolMat.opacity = night * 0.16
      beamMat.visible = tailPoolMat.visible = night > 0.02
      blobMat.opacity = 0.75 - night * 0.2

      for (const t of traffic) {
        const range = 5 + t.v * 1.6 + (t.v * t.v) / 9
        const gap = clearAhead(t, player, people, range)
        let goal =
          gap < range
            ? Math.min(t.cruise, Math.sqrt(Math.max(0, gap - 1.3) * 7))
            : t.cruise

        // Crossings
        let need = 0
        for (const c of crossingAt) {
          if (!crossings.holdsCars(c.i)) continue
          const room = wrap(c.s - t.s) - STOP
          if (room > 30 || room < COMMITTED) continue
          // Already too close to stop: carry on through (walkers are held until it has gone)
          if (room - COMMITTED < (t.v * t.v) / 17) continue
          goal = Math.min(goal, Math.sqrt(Math.max(0, room) * 5.6))
          if (room < 9)
            need = Math.max(need, (t.v * t.v) / (2 * Math.max(room, 0.12)))
        }

        // Slow for the roundabouts
        at(t.s, pos)
        at(t.s + 2.2, ahead)
        at(t.s + 4.4, far)
        const h0 = Math.atan2(ahead.x - pos.x, ahead.z - pos.z)
        const h1 = Math.atan2(far.x - ahead.x, far.z - ahead.z)
        let curve = h1 - h0
        if (curve > Math.PI) curve -= Math.PI * 2
        if (curve < -Math.PI) curve += Math.PI * 2
        const k = curve / 2.2
        if (Math.abs(k) > 0.01)
          goal = Math.min(goal, Math.sqrt(3.4 / Math.abs(k)))
        for (const r of Object.values(ROUNDABOUTS)) {
          const d = Math.hypot(pos.x - r.x, pos.z - r.z)
          if (d < r.outer + 8) goal = Math.min(goal, 5.6)
        }

        const accel = THREE.MathUtils.clamp(
          Math.min((goal - t.v) * 2.6, need > 1.6 ? -need : Infinity),
          -9,
          2.4,
        )
        t.v = Math.max(0, t.v + accel * step)
        if (goal < 0.12 && t.v < 0.3) t.v = 0
        const ds = t.v * step
        t.s = wrap(t.s + ds)

        // Rear axle on the lane, body aimed at the front axle, as a real car tracks
        const wb = t.car.wheelbase
        at(t.s - wb * 0.5, pos)
        at(t.s + wb * 0.5, ahead)
        const yaw = Math.atan2(ahead.x - pos.x, ahead.z - pos.z)
        const r = t.car.root
        r.position.set(
          (pos.x + ahead.x) * 0.5,
          (pos.y + ahead.y) * 0.5 + 0.02,
          (pos.z + ahead.z) * 0.5,
        )
        r.rotation.set(-Math.atan2(ahead.y - pos.y, wb), yaw, 0, 'YXZ')

        const steerTarget = THREE.MathUtils.clamp(
          Math.atan(k * wb),
          -0.55,
          0.55,
        )
        t.steer += (steerTarget - t.steer) * (1 - Math.exp(-7 * step))
        t.roll +=
          (THREE.MathUtils.clamp(k * t.v * t.v * 0.0045, -0.035, 0.035) -
            t.roll) *
          (1 - Math.exp(-5 * step))
        t.pitch +=
          (THREE.MathUtils.clamp(-accel * 0.0032, -0.014, 0.026) - t.pitch) *
          (1 - Math.exp(-6 * step))
        t.car.chassis.rotation.set(t.pitch, 0, t.roll)

        const braking = accel < -0.7 || (t.v < 0.3 && goal < 0.3) ? 1 : 0
        t.brake += (braking - t.brake) * (1 - Math.exp(-14 * step))
        t.car.brakeMat.emissiveIntensity = 0.5 + night * 1.6 + t.brake * 4.2

        for (const w of t.car.wheels) {
          const spin = ds / w.radius
          for (const o of w.spin) o.rotation.x += spin
          if (w.front) for (const o of w.hub) o.rotation.y = t.steer
        }
        const d2 =
          (r.position.x - camera.x) ** 2 + (r.position.z - camera.z) ** 2
        r.visible = d2 < 190 * 190
        setLod(t.car, d2 < LOD_NEAR)
      }
      for (const c of parked) {
        const d2 =
          (c.root.position.x - camera.x) ** 2 +
          (c.root.position.z - camera.z) ** 2
        c.root.visible = d2 < 140 * 140
        setLod(c, d2 < LOD_NEAR)
      }
    },
    dispose() {
      for (const d of disposables) d.dispose()
    },
  }
}
