// Rigged, textured, motion-captured people. Walkers plan real paths, keep to the right, steer
// around each other, wait at crossings and climb stairs with their feet on the treads; everyone
// else talks, works, studies or sits where the layout puts them. Nobody overlaps anybody.
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import type { MocapSet, PersonAsset, WorldAssets } from './assets'
import { markDynamic } from './batch'
import type { QualityTier } from './constants'
import type { Crossings } from './crossings'
import {
  CIRCLE_COLLIDERS,
  crosswalkAt,
  FLOOR_Y,
  isRoad,
  LINGER,
  SITES,
  STANDERS,
  surfaceHeight,
  type LingerSpot,
  type Placed,
  type StandSpot,
} from './layout'
import { renderBudget } from './materials'
import { navGrid } from './nav'
import { lerpAngle, pushOut } from './physics'

/** Ground speed (m/s) each walk cycle was captured at; playback is scaled so feet never slide. */
const CLIP_SPEED: Record<string, number> = {
  m_walk_a: 1.012,
  m_walk_b: 1.348,
  m_walk_c: 1.048,
  m_run: 3.074,
  f_walk_a: 1.214,
  f_walk_b: 1.322,
  f_walk_c: 1.153,
}

/** Hip height the clips were captured at, so shorter/taller rigs keep their feet on the floor. */
const CLIP_HIP: Record<MocapSet, number> = { m: 89.5, f: 91.9 }

interface Leg {
  thigh: THREE.Object3D
  calf: THREE.Object3D
  foot: THREE.Object3D
  toe: THREE.Object3D | undefined
}

interface Character {
  root: THREE.Group
  /** Attaches or detaches the figure; a hidden one must not cost a scene-graph walk */
  show: (v: boolean) => void
  mixer: THREE.AnimationMixer
  meshes: THREE.SkinnedMesh[]
  legs: Leg[]
  /** How far the hips are raised while on steps */
  lift: number
  has: (clip: string) => boolean
  play: (clip: string, fade?: number) => void
  setRate: (rate: number) => void
}

function createCharacter(
  person: PersonAsset,
  clips: Map<string, THREE.AnimationClip>,
  parent?: THREE.Object3D,
): Character {
  const root = new THREE.Group()
  markDynamic(root)
  const model = cloneSkinned(person.gltf.scene) as THREE.Group
  const meshes: THREE.SkinnedMesh[] = []
  model.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    meshes.push(mesh)
    mesh.castShadow = true
    mesh.receiveShadow = true
    // Culled per person instead: bind-pose bounds do not cover a stride or a seat
    mesh.frustumCulled = false
  })
  // Every mesh of a figure is posed by the same bones: pose them once, not once per mesh
  for (const m of meshes.slice(1)) {
    const same = m.skeleton.boneInverses.every((b, i) =>
      b.equals(meshes[0].skeleton.boneInverses[i]),
    )
    if (same && m.skeleton.bones.length === meshes[0].skeleton.bones.length) {
      m.skeleton = meshes[0].skeleton
    }
  }
  root.add(model)

  const legs: Leg[] = []
  for (const side of ['L', 'R']) {
    const thigh = model.getObjectByName(`Bip01_${side}_Thigh`)
    const calf = model.getObjectByName(`Bip01_${side}_Calf`)
    const foot = model.getObjectByName(`Bip01_${side}_Foot`)
    const toe = model.getObjectByName(`Bip01_${side}_Toe0`)
    if (thigh && calf && foot) legs.push({ thigh, calf, foot, toe })
  }

  const hipBone = model.getObjectByName('Bip01')
  const hipScale = hipBone ? hipBone.position.y / CLIP_HIP[person.set] : 1

  const mixer = new THREE.AnimationMixer(model)
  const actions = new Map<string, THREE.AnimationAction>()
  let currentName = ''

  const getAction = (name: string) => {
    const hit = actions.get(name)
    if (hit) return hit
    const src = clips.get(name)
    if (!src) return null
    let clip = src
    if (Math.abs(hipScale - 1) > 0.004) {
      clip = src.clone()
      for (const t of clip.tracks) {
        if (t.name !== 'Bip01.position') continue
        for (let i = 1; i < t.values.length; i += 3) t.values[i] *= hipScale
      }
    }
    const action = mixer.clipAction(clip)
    actions.set(name, action)
    return action
  }

  return {
    root,
    show(v) {
      if (!parent || (root.parent !== null) === v) return
      if (v) parent.add(root)
      else root.removeFromParent()
    },
    mixer,
    meshes,
    legs,
    lift: 0,
    has: (name) => clips.has(name),
    play(name, fade = 0.28) {
      if (name === currentName) return
      const next = getAction(name)
      if (!next) return
      const prev = actions.get(currentName)
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play()
      if (prev && fade > 0) next.crossFadeFrom(prev, fade, false)
      else prev?.stop()
      currentName = name
    },
    setRate(rate) {
      actions.get(currentName)?.setEffectiveTimeScale(rate)
    },
  }
}

// ---------------------------------------------------------------------------
// Feet on stairs: analytic two-bone IK
// ---------------------------------------------------------------------------

const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const T = new THREE.Vector3()
const ab = new THREE.Vector3()
const ac = new THREE.Vector3()
const at = new THREE.Vector3()
const bc = new THREE.Vector3()
const ba = new THREE.Vector3()
const axis0 = new THREE.Vector3()
const axis1 = new THREE.Vector3()
const qw = new THREE.Quaternion()
const q0 = new THREE.Quaternion()
const q1 = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const acos = (v: number) => Math.acos(Math.max(-1, Math.min(1, v)))

function solveLeg(leg: Leg, lift: number) {
  leg.thigh.getWorldPosition(A)
  leg.calf.getWorldPosition(B)
  leg.foot.getWorldPosition(C)
  T.copy(C).setY(C.y + lift)
  const lab = A.distanceTo(B)
  const lcb = B.distanceTo(C)
  const lat = Math.min(Math.max(A.distanceTo(T), 0.05), lab + lcb - 0.004)
  ab.copy(B).sub(A).normalize()
  ac.copy(C).sub(A).normalize()
  at.copy(T).sub(A).normalize()
  ba.copy(A).sub(B).normalize()
  bc.copy(C).sub(B).normalize()
  const acAb0 = acos(ac.dot(ab))
  const baBc0 = acos(ba.dot(bc))
  const acAt0 = acos(ac.dot(at))
  const acAb1 = acos((lab * lab + lat * lat - lcb * lcb) / (2 * lab * lat))
  const baBc1 = acos((lab * lab + lcb * lcb - lat * lat) / (2 * lab * lcb))
  axis0.crossVectors(ac, ab)
  if (axis0.lengthSq() < 1e-8) return
  axis0.normalize()
  axis1.crossVectors(ac, at)
  const hasSwing = axis1.lengthSq() > 1e-10
  if (hasSwing) axis1.normalize()

  leg.thigh.getWorldQuaternion(qw).invert()
  q0.setFromAxisAngle(T.copy(axis0).applyQuaternion(qw), acAb1 - acAb0)
  if (hasSwing) {
    q2.setFromAxisAngle(T.copy(axis1).applyQuaternion(qw), acAt0)
  } else q2.identity()
  leg.calf.getWorldQuaternion(qw).invert()
  q1.setFromAxisAngle(T.copy(axis0).applyQuaternion(qw), baBc1 - baBc0)
  leg.thigh.quaternion.multiply(q2.multiply(q0))
  leg.calf.quaternion.multiply(q1)
}

const footLift = (leg: Leg, bodyY: number) => {
  leg.foot.getWorldPosition(C)
  let ground = surfaceHeight(C.x, C.z, false)
  if (leg.toe) {
    // The whole shoe must clear the next riser, so whichever end is higher wins
    leg.toe.getWorldPosition(T)
    ground = Math.max(
      ground,
      surfaceHeight(C.x + (T.x - C.x) * 1.7, C.z + (T.z - C.z) * 1.7, false),
    )
  }
  return ground - bodyY
}

/**
 * Plants both feet on the real treads when the body is partway up a flight of steps. The hips rise
 * to the lower foot and only the other leg bends, as a person's would.
 */
function plantFeet(c: Character, bodyY: number) {
  const onSteps = bodyY > 0.02 && bodyY < FLOOR_Y - 0.02 && c.legs.length === 2
  // On level ground with the hips already down there is nothing to solve, and posing the
  // whole skeleton just to find that out was the costliest part of a walker's frame
  if (!onSteps && c.lift === 0) return
  c.root.updateWorldMatrix(true, true)
  const lifts = onSteps ? c.legs.map((l) => footLift(l, bodyY)) : [0, 0]
  c.lift += (Math.min(lifts[0], lifts[1]) - c.lift) * 0.22
  if (Math.abs(c.lift) < 0.002 && !onSteps) {
    c.lift = 0
    return
  }
  c.root.position.y += c.lift
  if (!onSteps) return
  c.root.updateWorldMatrix(true, true)
  c.legs.forEach((leg, i) => {
    const rest = lifts[i] - c.lift
    if (Math.abs(rest) > 0.012) solveLeg(leg, rest)
  })
}

// ---------------------------------------------------------------------------
// Visitor's avatar
// ---------------------------------------------------------------------------

export interface PlayerCharacter {
  group: THREE.Group
  update: (speed: number, airborne: boolean, dt: number) => void
}

export function createPlayerCharacter(
  assets: WorldAssets,
): PlayerCharacter | null {
  if (!assets.player || assets.clips.size === 0) return null
  const c = createCharacter(assets.player, assets.clips)
  const set = assets.player.set
  const walk = `${set}_walk_b`
  const idle = `${set}_idle`
  // Rocketbox rigs face +Z; the avatar rig's forward is -Z
  c.root.rotation.y = Math.PI
  const group = new THREE.Group()
  group.name = 'player-character'
  group.add(c.root)
  c.play(idle, 0)
  const world = new THREE.Vector3()

  return {
    group,
    update(speed, airborne, dt) {
      if (airborne) {
        c.setRate(0.35)
      } else if (speed < 0.18) {
        c.play(idle, 0.22)
      } else if (speed < 2.2) {
        c.play(walk, 0.2)
        c.setRate(speed / CLIP_SPEED[walk])
      } else {
        c.play('m_run', 0.2)
        // Autopilot moves faster than anyone can run; cap the cadence so it still reads
        c.setRate(Math.min(speed / CLIP_SPEED.m_run, 2.1))
      }
      c.mixer.update(dt)
      c.root.position.y = 0
      if (!airborne) {
        group.getWorldPosition(world)
        plantFeet(c, world.y)
      }
    },
  }
}

// ---------------------------------------------------------------------------
// Crowd
// ---------------------------------------------------------------------------

/** Shoulder radius */
export const BODY = 0.34

export interface CrowdAgent {
  x: number
  z: number
}

/** Is (x, z), grown by `radius`, inside a car? */
export type CarProbe = (x: number, z: number, radius: number) => boolean

export interface CrowdView {
  position: THREE.Vector3
  frustum?: THREE.Frustum
}

export interface CrowdController {
  count: number
  /** People on or about to step onto the road, so traffic can give way */
  onRoad: CrowdAgent[]
  /** Every moving person, for collision tests */
  walkers: readonly CrowdAgent[]
  update: (
    dt: number,
    view: CrowdView,
    crossings: Crossings,
    player: { x: number; z: number; vx: number; vz: number } | null,
    inCar?: CarProbe,
  ) => void
  /** Keeps the visitor's body out of everyone else's */
  pushOutPlayer: (x: number, z: number, radius: number) => Placed
  setDensity: (tier: QualityTier) => void
  /** Bodies drawn in the last frame */
  visibleCount: () => number
}

interface Walker extends CrowdAgent {
  c: Character
  set: MocapSet
  clip: string
  vx: number
  vz: number
  y: number
  heading: number
  speed: number
  path: Placed[]
  step: number
  goal: number
  pause: number
  pausePose: string
  crossing: number
  wasOnRoad: boolean
  slowFor: number
  acc: number
  active: boolean
}

interface Stander extends CrowdAgent {
  c: Character
  acc: number
  y: number
  site: StandSpot['site']
  collider: number
  active: boolean
}

/**
 * How busy the street is at each graphics tier. `walkers` stroll between destinations, `standers`
 * is the share of the placed people (huddles, benches, cafés, staff indoors) who are present, and
 * `visible` caps how many bodies are drawn in one frame, nearest first. Every skinned figure is
 * drawn in the colour, shadow and ambient-occlusion passes and has its whole skeleton walked each
 * time, so this cap is what keeps a crowded view affordable on a mid-range laptop.
 */
export const CROWD_BUDGET: Record<
  QualityTier | 'lite' | 'lowPower',
  { walkers: number; standers: number; visible: number }
> = {
  high: { walkers: 12, standers: 1, visible: 18 },
  balanced: { walkers: 8, standers: 0.7, visible: 12 },
  fast: { walkers: 5, standers: 0.4, visible: 8 },
  /** Phones and tablets */
  lite: { walkers: 6, standers: 1, visible: 9 },
  /** No GPU at all */
  lowPower: { walkers: 3, standers: 0.16, visible: 5 },
}

const budgetFor = (tier: QualityTier) =>
  renderBudget.lowPower
    ? CROWD_BUDGET.lowPower
    : renderBudget.lite
      ? CROWD_BUDGET.lite
      : CROWD_BUDGET[tier]

const showRange = () => (renderBudget.lite ? 58 : 80)
const shadowRange = () => (renderBudget.lite ? 13 : 22)
/** A body already on screen keeps its place against one this much nearer, so nobody flickers */
const STAY = 0.8
const sphere = new THREE.Sphere()

export function createCrowd(
  parent: THREE.Group,
  assets: WorldAssets,
  cafeGuests: StandSpot[],
): CrowdController {
  const crowdGroup = markDynamic(new THREE.Group())
  crowdGroup.name = 'crowd'
  parent.add(crowdGroup)
  const walkers: Walker[] = []
  const standers: Stander[] = []
  const onRoad: CrowdAgent[] = []
  const cast = assets.people
  const street = cast.filter((p) => p.id[0] === 'p')
  const pool = street.length ? street : cast
  const reserved = new Set<number>()
  let seed = 20261
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const grid = cast.length && assets.clips.size ? navGrid('npc') : null
  const spots: LingerSpot[] = grid
    ? LINGER.filter((l) => grid.isFree(l.x, l.z))
    : []

  // ---------------------------------------------------------------- Planning
  const plan = (w: Walker, range = 62): boolean => {
    if (!grid) return false
    for (let tries = 0; tries < 8; tries++) {
      const i = Math.floor(rnd() * spots.length)
      const s = spots[i]
      const d = Math.abs(s.z - w.z)
      if (reserved.has(i) || i === w.goal || d > range) continue
      if (Math.hypot(s.x - w.x, s.z - w.z) < 5) continue
      const path = grid.find(w.x, w.z, s.x, s.z)
      if (!path || path.length === 0) continue
      // Keep right, so people heading opposite ways do not share a line
      let px = w.x
      let pz = w.z
      let from: Placed = { x: w.x, z: w.z }
      w.path = path.map((p, k) => {
        const len = Math.hypot(p.x - px, p.z - pz) || 1
        const rx = -(p.z - pz) / len
        const rz = (p.x - px) / len
        px = p.x
        pz = p.z
        if (k === path.length - 1) return p
        for (const o of [0.38, 0.2]) {
          const q = { x: p.x + rx * o, z: p.z + rz * o }
          if (
            grid.isFree(q.x, q.z) &&
            grid.lineClear(from, q) &&
            grid.lineClear(q, path[k + 1])
          ) {
            from = q
            return q
          }
        }
        from = p
        return p
      })
      if (w.goal >= 0) reserved.delete(w.goal)
      w.goal = i
      w.step = 0
      w.slowFor = 0
      reserved.add(i)
      return true
    }
    return false
  }

  // ---------------------------------------------------------------- Casting
  if (grid && spots.length > 4) {
    // Only as many as the richest tier this device can reach will ever show
    const crowdSize = budgetFor('high').walkers
    for (let i = 0; i < crowdSize; i++) {
      const person = pool[i % pool.length]
      const c = createCharacter(person, assets.clips, crowdGroup)
      const clip = `${person.set}_walk_${'abc'[(i * 7) % 3]}`
      // Start everyone somewhere different, already on their way
      let s = Math.floor((i * spots.length) / crowdSize)
      while (reserved.has(s)) s = (s + 1) % spots.length
      const w: Walker = {
        c,
        set: person.set,
        clip,
        x: spots[s].x,
        z: spots[s].z,
        vx: 0,
        vz: 0,
        y: 0,
        heading: rnd() * 6.28,
        speed: CLIP_SPEED[clip] * (0.94 + rnd() * 0.16),
        path: [],
        step: 0,
        goal: s,
        pause: rnd() * 5,
        pausePose: 'idle',
        crossing: -1,
        wasOnRoad: false,
        slowFor: 0,
        acc: 0,
        active: true,
      }
      reserved.add(s)
      if (i % 3) {
        // Part-way through a stroll
        if (plan(w)) {
          const k = Math.floor(w.path.length * 0.4)
          if (w.path[k] && !isRoad(w.path[k].x, w.path[k].z)) {
            w.x = w.path[k].x
            w.z = w.path[k].z
            w.step = k + 1
          }
          w.pause = 0
        }
      }
      c.play(`${person.set}_idle`, 0)
      c.mixer.setTime(rnd() * 9)
      walkers.push(w)
    }
  }

  const colliderOf = (i: number) =>
    CIRCLE_COLLIDERS.findIndex((c) => c.id === `person-${i}`)
  if (cast.length && assets.clips.size) {
    const all = [...STANDERS, ...cafeGuests]
    for (const c of CIRCLE_COLLIDERS) if (c.kind === 'person') c.off = false
    all.forEach((s, i) => {
      if (renderBudget.lite && (i * 0.618) % 1 >= 0.42) {
        // Not on phones; leave no invisible body behind either
        const k = i < STANDERS.length ? colliderOf(i) : -1
        if (k >= 0) CIRCLE_COLLIDERS[k].off = true
        return
      }
      const person =
        s.who?.map((id) => cast.find((p) => p.id === id)).find(Boolean) ??
        (s.set ? pool.find((p) => p.set === s.set) : undefined) ??
        pool[(i * 5 + 2) % pool.length]
      const c = createCharacter(person, assets.clips, crowdGroup)
      const y = surfaceHeight(s.x, s.z)
      c.root.position.set(s.x, y + (s.site ? 0.008 : 0.014), s.z)
      c.root.rotation.y = s.yaw
      const clip = `${person.set}_${s.pose}`
      c.play(
        c.has(clip) ? clip : `${person.set}_${s.seated ? 'sit' : 'idle'}`,
        0,
      )
      c.mixer.setTime((i * 2.63) % 11)
      standers.push({
        c,
        acc: 0,
        x: s.x,
        z: s.z,
        y,
        site: s.site,
        collider: i < STANDERS.length ? colliderOf(i) : -1,
        active: true,
      })
    })
  }

  // ---------------------------------------------------------------- Simulation
  const simulate = (
    dt: number,
    crossings: Crossings,
    player: { x: number; z: number; vx: number; vz: number } | null,
    inCar: CarProbe,
  ) => {
    for (const w of walkers) {
      if (!w.active) continue
      let dx = 0
      let dz = 0
      let going = false

      if (w.pause > 0) {
        w.pause -= dt
        if (w.pause <= 0 && !plan(w)) w.pause = 2
      } else if (w.step < w.path.length) {
        let p = w.path[w.step]
        let d = Math.hypot(p.x - w.x, p.z - w.z)
        const last = w.step === w.path.length - 1
        if (d < (last ? 0.3 : 0.55)) {
          w.step++
          if (w.step >= w.path.length) {
            w.pause = 4 + rnd() * 8
            w.pausePose = rnd() > 0.7 ? 'phone' : 'idle'
          } else {
            p = w.path[w.step]
            d = Math.hypot(p.x - w.x, p.z - w.z)
          }
        }
        if (w.pause <= 0 && d > 1e-3) {
          dx = (p.x - w.x) / d
          dz = (p.z - w.z) / d
          going = true
        }
      } else if (!plan(w)) {
        w.pause = 2
      }

      // Zebra crossings
      const roadHere = isRoad(w.x, w.z)
      if (w.crossing >= 0 && w.wasOnRoad && !roadHere) w.crossing = -1
      if (going && !roadHere && w.crossing < 0) {
        const px = w.x + dx * 0.75
        const pz = w.z + dz * 0.75
        if (isRoad(px, pz)) {
          const i = crosswalkAt(px, pz, 0.6)
          if (i >= 0) {
            if (crossings.canStart(i)) w.crossing = i
            else {
              crossings.reportWaiting(i)
              going = false
              dx = dz = 0
              w.slowFor = 0
            }
          }
        }
      }
      // Nobody walks into the side of a car, whatever the lights say
      if (
        going &&
        w.crossing >= 0 &&
        (inCar(w.x + dx * 0.5, w.z + dz * 0.5, BODY + 0.1) ||
          inCar(w.x + dx * 1.0, w.z + dz * 1.0, BODY + 0.1))
      ) {
        going = false
        dx = dz = 0
        w.vx *= 0.5
        w.vz *= 0.5
      }
      if (w.crossing >= 0) crossings.reportCrossing(w.crossing)
      w.wasOnRoad = roadHere

      // Anticipate collisions and steer past, preferring the right
      let sx = 0
      let sz = 0
      if (going) {
        const consider = (
          ox: number,
          oz: number,
          ovx: number,
          ovz: number,
          R: number,
        ) => {
          const rx = ox - w.x
          const rz = oz - w.z
          const dist2 = rx * rx + rz * rz
          if (dist2 > 9 || dist2 < 1e-6) return
          const rvx = w.vx - ovx
          const rvz = w.vz - ovz
          const a = rvx * rvx + rvz * rvz
          const b = rx * rvx + rz * rvz
          if (b <= 0 || a < 1e-4) return
          const disc = b * b - a * (dist2 - R * R)
          if (disc <= 0) return
          const t = Math.max(0, (b - Math.sqrt(disc)) / a)
          if (t > 2.4) return
          // Direction that opens the gap at the closest approach
          let nx = w.x + w.vx * t - (ox + ovx * t)
          let nz = w.z + w.vz * t - (oz + ovz * t)
          const nl = Math.hypot(nx, nz) || 1
          nx /= nl
          nz /= nl
          const k = ((2.4 - t) / 2.4) ** 2 * 3.4
          sx += (nx * 0.7 - dz * 0.55) * k
          sz += (nz * 0.7 + dx * 0.55) * k
        }
        for (const o of walkers) {
          if (o !== w && o.active)
            consider(o.x, o.z, o.vx, o.vz, BODY * 2 + 0.16)
        }
        if (player)
          consider(player.x, player.z, player.vx, player.vz, BODY + 0.62)
      }

      const ease = 1 - Math.exp(-6 * dt)
      w.vx += (dx * w.speed - w.vx) * ease + sx * dt
      w.vz += (dz * w.speed - w.vz) * ease + sz * dt
      const v = Math.hypot(w.vx, w.vz)
      const cap = going ? w.speed * 1.12 : w.speed * 0.5
      if (v > cap) {
        w.vx *= cap / v
        w.vz *= cap / v
      }
    }

    // Move, then separate until nobody overlaps
    for (const w of walkers) {
      if (!w.active) continue
      const ox = w.x
      const oz = w.z
      w.x += w.vx * dt
      w.z += w.vz * dt
      if (!isRoad(ox, oz) && isRoad(w.x, w.z) && w.crossing < 0) {
        // Never jostled off the kerb
        w.x = ox
        w.z = oz
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < walkers.length; i++) {
        const a = walkers[i]
        if (!a.active) continue
        for (let j = i + 1; j < walkers.length; j++) {
          const b = walkers[j]
          if (!b.active) continue
          const dx = b.x - a.x
          const dz = b.z - a.z
          const d2 = dx * dx + dz * dz
          const R = BODY * 2
          if (d2 >= R * R) continue
          const d = Math.sqrt(d2) || 1e-3
          const push = (R - d) / 2
          const nx = d2 > 1e-8 ? dx / d : 1
          const nz = d2 > 1e-8 ? dz / d : 0
          a.x -= nx * push
          a.z -= nz * push
          b.x += nx * push
          b.z += nz * push
        }
      }
      for (const w of walkers) {
        if (!w.active) continue
        if (player) {
          const dx = w.x - player.x
          const dz = w.z - player.z
          const d = Math.hypot(dx, dz)
          const R = BODY + 0.4
          if (d < R) {
            const k = d > 1e-4 ? R / d : 1
            w.x = player.x + (d > 1e-4 ? dx : 1) * k
            w.z = player.z + (d > 1e-4 ? dz : 0) * k
          }
        }
        const r = pushOut(w.x, w.z, BODY - 0.02, 'walker')
        w.x = r.x
        w.z = r.z
        if (w.crossing < 0 && !w.wasOnRoad && isRoad(w.x, w.z)) {
          // Back over the kerb they came from
          const s = Math.sign(w.x) || 1
          if (Math.abs(w.x) < 5 && w.z < 4 && w.z > -176) w.x = s * 4.4
        }
      }
    }

    for (const w of walkers) {
      if (!w.active) continue
      const v = Math.hypot(w.vx, w.vz)
      const walking = w.pause <= 0 && w.step < w.path.length
      w.slowFor = walking && v < 0.35 ? w.slowFor + dt : 0
      if (w.slowFor > 4 && w.crossing < 0) {
        // Boxed in: go somewhere else
        if (!plan(w)) w.pause = 1.5
        w.slowFor = 0
      }
    }
  }

  // ---------------------------------------------------------------- Posing
  type Body = { c: Character; x: number; z: number; y: number; acc: number }
  /** Squared distance to the camera when in range and in view, otherwise -1 */
  const inView = (o: Body, view: CrowdView): number => {
    const d2 = (o.x - view.position.x) ** 2 + (o.z - view.position.z) ** 2
    if (d2 >= showRange() ** 2) return -1
    if (d2 > 144 && view.frustum) {
      sphere.center.set(o.x, o.y + 0.9, o.z)
      sphere.radius = 1.7
      if (!view.frustum.intersectsSphere(sphere)) return -1
    }
    return d2
  }
  const reveal = (o: Body, d2: number) => {
    o.c.show(true)
    const shadow = d2 < shadowRange() ** 2
    const noAO = d2 > 400
    for (const m of o.c.meshes) {
      m.castShadow = shadow
      m.userData.noAO = noAO || (m.material as THREE.Material).alphaTest > 0
    }
  }
  let visibleCap = budgetFor('high').visible
  // Reused every frame: who could be drawn, and how near they are
  const drawList: { o: Walker | Stander; d2: number; score: number }[] = []
  let candidates = 0
  const offer = (o: Walker | Stander, d2: number) => {
    const slot = drawList[candidates] ?? (drawList[candidates] = { o, d2, score: 0 })
    slot.o = o
    slot.d2 = d2
    slot.score = o.c.root.parent ? d2 * STAY : d2
    candidates++
  }
  const byScore = (
    a: { score: number },
    b: { score: number },
  ): number => a.score - b.score
  /** Animates nearby people every frame and distant ones at a reduced rate. */
  const tick = (o: { c: Character; acc: number }, dt: number, d2: number) => {
    o.acc += dt
    if (o.acc < (d2 > 3000 ? 0.1 : d2 > 1000 ? 0.05 : 0)) return false
    o.c.mixer.update(o.acc)
    o.acc = 0
    return true
  }

  return {
    count: walkers.length + standers.length,
    onRoad,
    walkers,
    setDensity(tier) {
      const n = budgetFor(tier)
      visibleCap = n.visible
      walkers.forEach((w, i) => {
        w.active = i < n.walkers
        if (!w.active) w.c.show(false)
      })
      const share = n.standers
      standers.forEach((s, i) => {
        s.active = (i * 0.618) % 1 < share
        if (!s.active) s.c.show(false)
        if (s.collider >= 0) CIRCLE_COLLIDERS[s.collider].off = !s.active
      })
    },
    pushOutPlayer(x, z, radius) {
      for (const w of walkers) {
        if (!w.active) continue
        const dx = x - w.x
        const dz = z - w.z
        const R = radius + BODY
        const d = Math.hypot(dx, dz)
        if (d >= R) continue
        const k = d > 1e-4 ? R / d : 1
        x = w.x + (d > 1e-4 ? dx : 1) * k
        z = w.z + (d > 1e-4 ? dz : 0) * k
      }
      return { x, z }
    },
    update(dt, view, crossings, player, inCar = () => false) {
      const total = Math.min(dt, 0.2)
      const n = Math.max(1, Math.ceil(total / 0.05))
      for (let i = 0; i < n; i++) simulate(total / n, crossings, player, inCar)

      onRoad.length = 0
      candidates = 0
      for (const w of walkers) {
        if (!w.active) continue
        if (w.crossing >= 0 || isRoad(w.x, w.z)) onRoad.push(w)
        const v = Math.hypot(w.vx, w.vz)
        w.y = surfaceHeight(w.x, w.z)
        const target =
          v > 0.2
            ? Math.atan2(w.vx, w.vz)
            : w.pause > 0 && w.goal >= 0
              ? spots[w.goal].yaw
              : w.heading
        w.heading = lerpAngle(w.heading, target, 1 - Math.exp(-5 * total))
        const d2 = inView(w, view)
        if (d2 >= 0) offer(w, d2)
        else w.c.show(false)
      }
      for (const s of standers) {
        if (!s.active) continue
        if (s.site) {
          // People indoors are only drawn while their room is
          const r = SITES[s.site]
          const near =
            (r.x - view.position.x) ** 2 + (r.z - view.position.z) ** 2 <
            46 * 46
          if (!near) {
            s.c.show(false)
            continue
          }
        }
        const d2 = inView(s, view)
        if (d2 >= 0) offer(s, d2)
        else s.c.show(false)
      }

      // Nearest first, up to the cap; anyone further stays in the simulation but is not drawn
      drawList.length = candidates
      drawList.sort(byScore)
      for (let i = 0; i < drawList.length; i++) {
        const { o, d2 } = drawList[i]
        if (i >= visibleCap) {
          o.c.show(false)
          continue
        }
        reveal(o, d2)
        if (!('path' in o)) {
          tick(o, total, d2)
          continue
        }
        const w = o
        const v = Math.hypot(w.vx, w.vz)
        w.c.root.position.set(w.x, w.y + 0.012, w.z)
        w.c.root.rotation.y = w.heading
        if (v > 0.2) {
          w.c.play(w.clip, 0.3)
          w.c.setRate(Math.max(0.55, Math.min(1.4, v / CLIP_SPEED[w.clip])))
        } else {
          w.c.play(`${w.set}_${w.pause > 0 ? w.pausePose : 'idle'}`, 0.35)
        }
        if (tick(w, total, d2) && d2 < 900) plantFeet(w.c, w.y)
      }
    },
    visibleCount() {
      let n = 0
      for (const o of [...walkers, ...standers]) if (o.c.root.parent) n++
      return n
    },
  }
}
