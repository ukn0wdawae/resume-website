import type { DistrictId } from '@/lib/world-types'
import { DISTRICTS, WORLD_BOUNDS, type AvatarMode } from './constants'
import {
  bridgeHeight,
  BRIDGE,
  CANAL_ZONE,
  COLLIDERS,
  surfaceHeight,
  type BoxCollider,
  type CircleCollider,
  type ObstacleKind,
} from './layout'

export interface ControlInput {
  /** Forward/backward input in [-1, 1] (+1 = forward along camera/view) */
  forward: number
  /** Right/left strafe or turn input in [-1, 1] (+1 = right) */
  right: number
  /** Sprint / boost toggle */
  boost: boolean
  /** Vertical boost / hop */
  ascend: boolean
}

export interface KinematicState {
  x: number
  y: number
  z: number
  vx: number
  vz: number
  vy: number
  /** Heading angle in radians: 0 faces -Z (North), +PI/2 faces +X (East) */
  heading: number
  /** Visual pitch (forward tilt when accelerating) in radians */
  pitch: number
  /** Visual roll (bank into turns) in radians */
  roll: number
  /** Normalized horizontal speed [0..1+] */
  speedNorm: number
  /** Accumulated stride phase for humanoid walk cycle */
  walkCycle: number
  mode: AvatarMode
  /** Seconds of lost control left after hitting something */
  stun: number
  /** Set only on the step a collision happens */
  impact: Impact | null
}

export interface Impact {
  kind: ObstacleKind
  /** Contact point */
  x: number
  y: number
  z: number
  /** Direction away from the obstacle */
  nx: number
  nz: number
  /** Closing speed, m/s */
  speed: number
}

export const PHYSICS_PARAMS = {
  drone: {
    radius: 0.95,
    maxSpeed: 15.5,
    boostMultiplier: 1.55,
    accel: 38.0,
    drag: 6.2,
    baseHoverY: 2.15,
    ascendBoostY: 4.2,
    turnRate: 9.5,
  },
  walker: {
    radius: 0.5,
    maxSpeed: 3.6,
    boostMultiplier: 1.75,
    accel: 22.0,
    drag: 9.0,
    baseHoverY: 0.0,
    jumpVelocity: 5.4,
    gravity: 15.0,
    turnRate: 11.5,
  },
  dockTriggerRadius: 5.6,
} as const

export function createInitialKinematicState(
  mode: AvatarMode = 'drone',
  x = 0,
  z = 26,
  heading = 0,
): KinematicState {
  const groundY = sampleGroundHeight(x, z)
  const y =
    mode === 'drone' ? groundY + PHYSICS_PARAMS.drone.baseHoverY : groundY
  return {
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    vy: 0,
    heading,
    pitch: 0,
    roll: 0,
    speedNorm: 0,
    walkCycle: 0,
    mode,
    stun: 0,
    impact: null,
  }
}

export function normalizeAngle(a: number): number {
  let out = a
  while (out > Math.PI) out -= Math.PI * 2
  while (out < -Math.PI) out += Math.PI * 2
  return out
}

export function shortestAngleDelta(from: number, to: number): number {
  return normalizeAngle(to - from)
}

export function lerpAngle(from: number, to: number, t: number): number {
  return normalizeAngle(from + shortestAngleDelta(from, to) * t)
}

export function isOnBridge(x: number, z: number, margin = 0): boolean {
  return (
    Math.abs(x) <= BRIDGE.halfWidth - margin &&
    z >= BRIDGE.minZ &&
    z <= BRIDGE.maxZ
  )
}

/** Height of the walkable surface at (x, z): street, bridge deck, steps and ground floors. */
export function sampleGroundHeight(x: number, z: number): number {
  return surfaceHeight(x, z)
}

/** Height a hovering drone rides over: it follows the bridge but not doorsteps. */
export function sampleHoverHeight(x: number, z: number): number {
  return bridgeHeight(x, z)
}

/**
 * Push circle (x, z, r) cleanly out of an AABB collider (sliding along edges).
 */
export function resolveBoxCollision(
  x: number,
  z: number,
  radius: number,
  box: BoxCollider,
): { x: number; z: number; hit: boolean } {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX))
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ))
  const dx = x - closestX
  const dz = z - closestZ
  const distSq = dx * dx + dz * dz

  if (distSq >= radius * radius) {
    return { x, z, hit: false }
  }

  // Center is strictly outside the box, push radially away from closest point
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq)
    const push = radius - dist
    return {
      x: x + (dx / dist) * push,
      z: z + (dz / dist) * push,
      hit: true,
    }
  }

  // Center penetrated inside the AABB: push out via nearest face
  const penLeft = x - box.minX
  const penRight = box.maxX - x
  const penTop = z - box.minZ
  const penBottom = box.maxZ - z
  const minPen = Math.min(penLeft, penRight, penTop, penBottom)

  if (minPen === penLeft) return { x: box.minX - radius, z, hit: true }
  if (minPen === penRight) return { x: box.maxX + radius, z, hit: true }
  if (minPen === penTop) return { x, z: box.minZ - radius, hit: true }
  return { x, z: box.maxZ + radius, hit: true }
}

export function resolveCircleCollision(
  x: number,
  z: number,
  radius: number,
  col: CircleCollider,
): { x: number; z: number; hit: boolean } {
  const dx = x - col.x
  const dz = z - col.z
  const minDist = radius + col.radius
  const distSq = dx * dx + dz * dz
  if (distSq >= minDist * minDist) {
    return { x, z, hit: false }
  }
  if (distSq < 1e-8) {
    return { x: col.x + minDist, z: col.z, hit: true }
  }
  const dist = Math.sqrt(distSq)
  return {
    x: col.x + (dx / dist) * minDist,
    z: col.z + (dz / dist) * minDist,
    hit: true,
  }
}

export interface Contact {
  kind: ObstacleKind
  nx: number
  nz: number
}

const blocks = (
  c: { mode?: AvatarMode; groundOnly?: boolean; off?: boolean },
  mode: AvatarMode,
) => !c.off && (c.mode ? c.mode === mode : !(c.groundOnly && mode === 'drone'))

/** Pushes a disc out of everything solid. Shared by the visitor and every pedestrian. */
export function pushOut(
  x: number,
  z: number,
  radius: number,
  mode: AvatarMode,
  boxes: readonly BoxCollider[] = COLLIDERS.boxesNear(z),
  circles: readonly CircleCollider[] = COLLIDERS.circlesNear(z),
): { x: number; z: number; contact: Contact | null } {
  let contact: Contact | null = null
  let depth = 0
  const note = (kind: ObstacleKind, ox: number, oz: number) => {
    const d = Math.hypot(x - ox, z - oz)
    if (d > depth) {
      depth = d
      contact = { kind, nx: (x - ox) / d, nz: (z - oz) / d }
    }
  }
  // Two relaxation passes resolve corners cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      if (!blocks(b, mode)) continue
      const r = resolveBoxCollision(x, z, radius, b)
      if (!r.hit) continue
      const ox = x
      const oz = z
      x = r.x
      z = r.z
      note(b.kind, ox, oz)
    }
    for (const c of circles) {
      if (!blocks(c, mode)) continue
      const r = resolveCircleCollision(x, z, radius, c)
      if (!r.hit) continue
      const ox = x
      const oz = z
      x = r.x
      z = r.z
      note(c.kind, ox, oz)
    }
  }
  return { x, z, contact }
}

/**
 * Resolves world bounds, every collider, and the canal banks (walkers stay on land or the bridge;
 * drones fly freely across the canal).
 */
export function resolveWorldCollisions(
  rawX: number,
  rawZ: number,
  mode: AvatarMode,
): { x: number; z: number; collided: boolean; contact: Contact | null } {
  const radius =
    mode === 'drone'
      ? PHYSICS_PARAMS.drone.radius
      : PHYSICS_PARAMS.walker.radius
  const clampX = (v: number) =>
    Math.max(
      WORLD_BOUNDS.minX + radius,
      Math.min(WORLD_BOUNDS.maxX - radius, v),
    )
  const clampZ = (v: number) =>
    Math.max(
      WORLD_BOUNDS.minZ + radius,
      Math.min(WORLD_BOUNDS.maxZ - radius, v),
    )

  let x = clampX(rawX)
  let z = clampZ(rawZ)
  let collided = x !== rawX || z !== rawZ

  if (mode === 'walker') {
    const inBand = z > CANAL_ZONE.minZ - radius && z < CANAL_ZONE.maxZ + radius
    const edge = BRIDGE.halfWidth - 0.55 - radius
    if (inBand && Math.abs(x) > edge) {
      const deep = z > CANAL_ZONE.minZ && z < CANAL_ZONE.maxZ
      if (deep && Math.abs(x) < BRIDGE.halfWidth + 1.5) {
        x = Math.sign(x) * edge
      } else {
        const mid = (CANAL_ZONE.minZ + CANAL_ZONE.maxZ) * 0.5
        z = z >= mid ? CANAL_ZONE.maxZ + radius : CANAL_ZONE.minZ - radius
      }
      collided = true
    }
  }

  const out = pushOut(x, z, radius, mode)
  if (out.contact) collided = true
  return {
    x: clampX(out.x),
    z: clampZ(out.z),
    collided,
    contact: out.contact,
  }
}

/**
 * Steps manual player kinematics by dt seconds relative to `cameraYaw`
 * (`cameraYaw = 0` means camera is looking toward `-Z` North).
 */
export function stepManualPhysics(
  state: KinematicState,
  input: ControlInput,
  cameraYaw: number,
  dt: number,
  nowSec = 0,
): KinematicState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.1)
  if (clampedDt === 0) return { ...state }

  const cfg =
    state.mode === 'drone' ? PHYSICS_PARAMS.drone : PHYSICS_PARAMS.walker

  // Normalize 2D input vector so diagonal movement isn't sqrt(2) faster
  let stun = Math.max(0, state.stun - clampedDt)
  const grip = stun > 0 ? 0.12 : 1
  let inFwd = input.forward * grip
  let inRight = input.right * grip
  const inLen = Math.hypot(inFwd, inRight)
  if (inLen > 1) {
    inFwd /= inLen
    inRight /= inLen
  }

  // Forward along cameraYaw is (sin(yaw), -cos(yaw)); Right is (cos(yaw), sin(yaw))
  const sinY = Math.sin(cameraYaw)
  const cosY = Math.cos(cameraYaw)
  const wishDirX = inFwd * sinY + inRight * cosY
  const wishDirZ = -inFwd * cosY + inRight * sinY

  const maxSpeed = cfg.maxSpeed * (input.boost ? cfg.boostMultiplier : 1.0)
  const accelMultiplier = input.boost ? 1.35 : 1.0

  let vx = state.vx + wishDirX * cfg.accel * accelMultiplier * clampedDt
  let vz = state.vz + wishDirZ * cfg.accel * accelMultiplier * clampedDt

  // Exponential drag when no input or exceeding speed cap
  const damping = Math.exp(-cfg.drag * clampedDt)
  if (inLen < 0.05) {
    vx *= damping
    vz *= damping
    if (Math.hypot(vx, vz) < 0.04) {
      vx = 0
      vz = 0
    }
  } else {
    // Light air/ground resistance while thrusting so top speed feels crisp
    const activeDrag = Math.exp(-cfg.drag * 0.38 * clampedDt)
    vx *= activeDrag
    vz *= activeDrag
  }

  const speed = Math.hypot(vx, vz)
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed
    vx *= scale
    vz *= scale
  }

  const rawX = state.x + vx * clampedDt
  const rawZ = state.z + vz * clampedDt
  const resolved = resolveWorldCollisions(rawX, rawZ, state.mode)

  let impact: Impact | null = null
  const hit = resolved.contact
  const closing = hit ? -(vx * hit.nx + vz * hit.nz) : 0
  if (state.mode === 'drone' && hit && closing > 2.4) {
    // Bounce: thrown back off the obstacle, most of the sideways speed scrubbed off
    const rebound = Math.max(4.6, closing * 0.55)
    const tx = vx + closing * hit.nx
    const tz = vz + closing * hit.nz
    vx = tx * 0.45 + hit.nx * rebound
    vz = tz * 0.45 + hit.nz * rebound
    if (state.stun < 0.25) {
      stun = Math.min(1.1, 0.6 + closing * 0.025)
      impact = {
        kind: hit.kind,
        x: resolved.x - hit.nx * (cfg.radius - 0.12),
        y: state.y,
        z: resolved.z - hit.nz * (cfg.radius - 0.12),
        nx: hit.nx,
        nz: hit.nz,
        speed: closing,
      }
    }
  } else if (resolved.collided && clampedDt > 1e-5) {
    // Otherwise momentum slides cleanly along whatever is in the way
    vx = (resolved.x - state.x) / clampedDt
    vz = (resolved.z - state.z) / clampedDt
  }

  const finalSpeed = Math.hypot(vx, vz)
  let heading = state.heading
  let turnDelta = 0
  // A stunned drone tumbles backwards without swinging round to face the way it is thrown
  if (finalSpeed > 0.22 && stun <= 0) {
    const targetHeading = Math.atan2(vx, -vz)
    turnDelta = shortestAngleDelta(heading, targetHeading)
    heading = lerpAngle(
      heading,
      targetHeading,
      1 - Math.exp(-cfg.turnRate * clampedDt),
    )
  }

  const groundY =
    state.mode === 'drone'
      ? sampleHoverHeight(resolved.x, resolved.z)
      : sampleGroundHeight(resolved.x, resolved.z)
  let y = state.y
  let vy = state.vy

  if (state.mode === 'drone') {
    const bob = Math.sin(nowSec * 2.4) * 0.09
    const targetY =
      groundY +
      (input.ascend
        ? PHYSICS_PARAMS.drone.ascendBoostY
        : PHYSICS_PARAMS.drone.baseHoverY) +
      bob -
      // Drops after a knock, then climbs back
      Math.min(1, stun / 0.5) * 0.85
    y += (targetY - y) * (1 - Math.exp(-6.5 * clampedDt))
    vy = 0
  } else {
    // Walker vertical jump & ground snap
    const onGround = y <= groundY + 0.03 && vy <= 0
    if (onGround && input.ascend) {
      vy = PHYSICS_PARAMS.walker.jumpVelocity
    }
    if (!onGround || vy > 0) {
      vy -= PHYSICS_PARAMS.walker.gravity * clampedDt
      y += vy * clampedDt
      if (y <= groundY) {
        y = groundY
        vy = 0
      }
    } else {
      y = groundY
      vy = 0
    }
  }

  const speedNorm = finalSpeed / PHYSICS_PARAMS.drone.maxSpeed
  const targetPitch =
    state.mode === 'drone'
      ? Math.min(0.32, (finalSpeed / cfg.maxSpeed) * 0.26)
      : Math.min(0.1, (finalSpeed / cfg.maxSpeed) * 0.08)
  const targetRoll =
    state.mode === 'drone'
      ? Math.max(-0.38, Math.min(0.38, -turnDelta * 0.55))
      : 0

  const smoothTilt = 1 - Math.exp(-8.5 * clampedDt)
  const shake = stun > 0 ? Math.min(1, stun / 0.5) : 0
  const pitch =
    state.pitch +
    (targetPitch * (1 - shake) -
      shake * (0.38 + Math.sin(nowSec * 23) * 0.2) -
      state.pitch) *
      smoothTilt
  const roll =
    state.roll +
    (targetRoll + shake * Math.sin(nowSec * 17) * 0.42 - state.roll) *
      smoothTilt
  const walkCycle =
    state.walkCycle +
    (state.mode === 'walker' ? finalSpeed * clampedDt * 2.35 : clampedDt * 1.5)

  return {
    x: resolved.x,
    y,
    z: resolved.z,
    vx,
    vz,
    vy,
    heading,
    pitch,
    roll,
    speedNorm,
    walkCycle,
    mode: state.mode,
    stun,
    impact,
  }
}

/**
 * Finds which District docking pad (if any) the avatar is currently parked near,
 * plus the closest district overall and distance in metres.
 */
export function detectNearestDistrict(
  x: number,
  z: number,
): {
  dockedDistrictId: DistrictId | null
  nearestDistrictId: DistrictId
  nearestDistance: number
} {
  let nearestDistrictId: DistrictId = DISTRICTS[0].id
  let nearestDistance = Infinity

  for (const d of DISTRICTS) {
    const dist = Math.hypot(x - d.padPos[0], z - d.padPos[2])
    if (dist < nearestDistance) {
      nearestDistance = dist
      nearestDistrictId = d.id
    }
  }

  const dockedDistrictId =
    nearestDistance <= PHYSICS_PARAMS.dockTriggerRadius
      ? nearestDistrictId
      : null

  return { dockedDistrictId, nearestDistrictId, nearestDistance }
}
