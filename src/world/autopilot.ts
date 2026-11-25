import type { DistrictId } from '@/lib/world-types'
import { DISTRICT_BY_ID, type AvatarMode } from './constants'
import { navGrid } from './nav'
import {
  lerpAngle,
  resolveWorldCollisions,
  sampleGroundHeight,
  sampleHoverHeight,
  shortestAngleDelta,
  PHYSICS_PARAMS,
  type ControlInput,
  type KinematicState,
} from './physics'

export interface AutopilotWaypoint {
  x: number
  z: number
}

export interface AutopilotPlan {
  active: boolean
  targetDistrictId: DistrictId | null
  label: string
  waypoints: AutopilotWaypoint[]
  currentWaypointIndex: number
  finalHeading: number | null
  totalDistance: number
}

export function createIdleAutopilot(): AutopilotPlan {
  return {
    active: false,
    targetDistrictId: null,
    label: '',
    waypoints: [],
    currentWaypointIndex: 0,
    finalHeading: null,
    totalDistance: 0,
  }
}

export function hasManualInput(input: ControlInput): boolean {
  return (
    Math.abs(input.forward) > 0.08 ||
    Math.abs(input.right) > 0.08 ||
    input.ascend
  )
}

/**
 * Waypoints from start to destination. Drones fly down the street and around anything tall;
 * walkers keep to the pavements, use the crossings and go round whatever is in the way.
 */
export function buildAutopilotWaypoints(
  startX: number,
  startZ: number,
  destX: number,
  destZ: number,
  mode: AvatarMode,
): AutopilotWaypoint[] {
  const dest = resolveWorldCollisions(destX, destZ, mode)
  const path = navGrid(mode).find(startX, startZ, dest.x, dest.z)
  return path?.length ? path : [{ x: dest.x, z: dest.z }]
}

function measurePathLength(
  startX: number,
  startZ: number,
  waypoints: AutopilotWaypoint[],
): number {
  let len = 0
  let px = startX
  let pz = startZ
  for (const w of waypoints) {
    len += Math.hypot(w.x - px, w.z - pz)
    px = w.x
    pz = w.z
  }
  return len
}

export function planDistrictAutopilot(
  state: KinematicState,
  districtId: DistrictId,
): AutopilotPlan {
  const spec = DISTRICT_BY_ID[districtId]
  const waypoints = buildAutopilotWaypoints(
    state.x,
    state.z,
    spec.padPos[0],
    spec.padPos[2],
    state.mode,
  )
  return {
    active: true,
    targetDistrictId: districtId,
    label: `${spec.num} · ${spec.name}`,
    waypoints,
    currentWaypointIndex: 0,
    finalHeading: spec.dockHeading,
    totalDistance: measurePathLength(state.x, state.z, waypoints),
  }
}

export function planPointAutopilot(
  state: KinematicState,
  x: number,
  z: number,
  label = 'Surface Waypoint',
): AutopilotPlan {
  const waypoints = buildAutopilotWaypoints(state.x, state.z, x, z, state.mode)
  return {
    active: true,
    targetDistrictId: null,
    label,
    waypoints,
    currentWaypointIndex: 0,
    finalHeading: null,
    totalDistance: measurePathLength(state.x, state.z, waypoints),
  }
}

/**
 * Instantly snaps the avatar onto the target destination (used for `prefers-reduced-motion`
 * or the HUD "Snap Now" button).
 */
export function snapToAutopilotTarget(
  state: KinematicState,
  plan: AutopilotPlan,
): { state: KinematicState; plan: AutopilotPlan } {
  if (!plan.active || plan.waypoints.length === 0) {
    return { state, plan: createIdleAutopilot() }
  }
  const last = plan.waypoints[plan.waypoints.length - 1]
  const resolved = resolveWorldCollisions(last.x, last.z, state.mode)
  const groundY =
    state.mode === 'drone'
      ? sampleHoverHeight(resolved.x, resolved.z)
      : sampleGroundHeight(resolved.x, resolved.z)
  const y =
    state.mode === 'drone' ? groundY + PHYSICS_PARAMS.drone.baseHoverY : groundY
  return {
    state: {
      ...state,
      x: resolved.x,
      y,
      z: resolved.z,
      vx: 0,
      vz: 0,
      vy: 0,
      heading: plan.finalHeading ?? state.heading,
      pitch: 0,
      roll: 0,
      speedNorm: 0,
    },
    plan: createIdleAutopilot(),
  }
}

export function getRemainingAutopilotDistance(
  state: KinematicState,
  plan: AutopilotPlan,
): number {
  if (!plan.active || plan.currentWaypointIndex >= plan.waypoints.length) {
    return 0
  }
  let rem = 0
  let px = state.x
  let pz = state.z
  for (let i = plan.currentWaypointIndex; i < plan.waypoints.length; i++) {
    const wp = plan.waypoints[i]
    rem += Math.hypot(wp.x - px, wp.z - pz)
    px = wp.x
    pz = wp.z
  }
  return rem
}

/**
 * Advances autonomous steering by `dt` seconds.
 * Smoothly accelerates along campus avenues, cruises at high speed so traversing the campus
 * takes ~1.8-3.2s, banks realistically into turns, and decelerates cleanly onto the docking pad!
 */
export function stepAutopilot(
  state: KinematicState,
  plan: AutopilotPlan,
  dt: number,
  nowSec = 0,
  reducedMotion = false,
): { state: KinematicState; plan: AutopilotPlan; arrived: boolean } {
  if (!plan.active || plan.waypoints.length === 0) {
    return { state, plan: createIdleAutopilot(), arrived: false }
  }

  if (reducedMotion) {
    const snapped = snapToAutopilotTarget(state, plan)
    return { ...snapped, arrived: true }
  }

  const clampedDt = Math.min(Math.max(dt, 0), 0.1)
  if (clampedDt === 0) {
    return { state, plan, arrived: false }
  }

  let wpIdx = plan.currentWaypointIndex
  let wp = plan.waypoints[wpIdx]
  let isFinal = wpIdx === plan.waypoints.length - 1

  let dx = wp.x - state.x
  let dz = wp.z - state.z
  let dist = Math.hypot(dx, dz)

  // Advance through intermediate waypoints smoothly without stopping
  const turnIn = state.mode === 'drone' ? 2.6 : 0.9
  while (!isFinal && dist < turnIn) {
    wpIdx++
    wp = plan.waypoints[wpIdx]
    isFinal = wpIdx === plan.waypoints.length - 1
    dx = wp.x - state.x
    dz = wp.z - state.z
    dist = Math.hypot(dx, dz)
  }

  const cruiseSpeed = state.mode === 'drone' ? 30.0 : 9.5

  // Arrival docking condition on final waypoint
  if (isFinal && dist < 0.28) {
    const groundY =
      state.mode === 'drone'
        ? sampleHoverHeight(wp.x, wp.z)
        : sampleGroundHeight(wp.x, wp.z)
    const targetY =
      state.mode === 'drone'
        ? groundY + PHYSICS_PARAMS.drone.baseHoverY
        : groundY
    const targetHeading = plan.finalHeading ?? state.heading
    const headingDelta = Math.abs(
      shortestAngleDelta(state.heading, targetHeading),
    )

    const nextHeading = lerpAngle(
      state.heading,
      targetHeading,
      1 - Math.exp(-12 * clampedDt),
    )

    if (headingDelta < 0.05) {
      return {
        state: {
          ...state,
          x: wp.x,
          y: targetY,
          z: wp.z,
          vx: 0,
          vz: 0,
          vy: 0,
          heading: targetHeading,
          pitch: 0,
          roll: 0,
          speedNorm: 0,
        },
        plan: createIdleAutopilot(),
        arrived: true,
      }
    }

    return {
      state: {
        ...state,
        x: wp.x,
        y: state.y + (targetY - state.y) * (1 - Math.exp(-8 * clampedDt)),
        z: wp.z,
        vx: 0,
        vz: 0,
        vy: 0,
        heading: nextHeading,
        pitch: state.pitch * 0.8,
        roll: state.roll * 0.8,
        speedNorm: 0,
      },
      plan: { ...plan, currentWaypointIndex: wpIdx },
      arrived: false,
    }
  }

  const dirX = dist > 1e-5 ? dx / dist : 0
  const dirZ = dist > 1e-5 ? dz / dist : -1

  // Smooth arrival ramp on final leg; full cruise through intermediate nodes
  const slowRadius = state.mode === 'drone' ? 13 : 4
  const desiredSpeed = isFinal
    ? cruiseSpeed * Math.min(1, Math.max(0.14, dist / slowRadius))
    : cruiseSpeed

  const desiredVx = dirX * desiredSpeed
  const desiredVz = dirZ * desiredSpeed

  const steerBlend = 1 - Math.exp(-9.5 * clampedDt)
  let vx = state.vx + (desiredVx - state.vx) * steerBlend
  let vz = state.vz + (desiredVz - state.vz) * steerBlend

  // Prevent overshooting final pad in a single frame
  if (isFinal && Math.hypot(vx, vz) * clampedDt > dist) {
    vx = dx / clampedDt
    vz = dz / clampedDt
  }

  const rawX = state.x + vx * clampedDt
  const rawZ = state.z + vz * clampedDt
  const resolved = resolveWorldCollisions(rawX, rawZ, state.mode)

  if (resolved.collided && clampedDt > 1e-5) {
    vx = (resolved.x - state.x) / clampedDt
    vz = (resolved.z - state.z) / clampedDt
  }

  const actualSpeed = Math.hypot(vx, vz)
  const travelHeading =
    actualSpeed > 0.2 ? Math.atan2(vx, -vz) : plan.finalHeading ?? state.heading
  // Blend toward final dock heading as we settle onto the pad
  const desiredHeading =
    isFinal && dist < 2.2 && plan.finalHeading !== null
      ? lerpAngle(travelHeading, plan.finalHeading, 1 - dist / 2.2)
      : travelHeading

  const turnDelta = shortestAngleDelta(state.heading, desiredHeading)
  const heading = lerpAngle(
    state.heading,
    desiredHeading,
    1 - Math.exp(-10.5 * clampedDt),
  )

  const groundY =
    state.mode === 'drone'
      ? sampleHoverHeight(resolved.x, resolved.z)
      : sampleGroundHeight(resolved.x, resolved.z)
  const cruiseAltitudeBoost =
    state.mode === 'drone'
      ? Math.min(1.1, (actualSpeed / cruiseSpeed) * 0.95)
      : 0
  const bob = state.mode === 'drone' ? Math.sin(nowSec * 2.8) * 0.07 : 0
  const targetY =
    state.mode === 'drone'
      ? groundY + PHYSICS_PARAMS.drone.baseHoverY + cruiseAltitudeBoost + bob
      : groundY
  const y =
    state.mode === 'drone'
      ? state.y + (targetY - state.y) * (1 - Math.exp(-7.0 * clampedDt))
      : groundY

  const targetPitch =
    state.mode === 'drone'
      ? Math.min(0.34, (actualSpeed / cruiseSpeed) * 0.28)
      : Math.min(0.1, (actualSpeed / cruiseSpeed) * 0.08)
  const targetRoll =
    state.mode === 'drone' ? Math.max(-0.4, Math.min(0.4, -turnDelta * 0.6)) : 0
  const tiltBlend = 1 - Math.exp(-9.0 * clampedDt)

  return {
    state: {
      x: resolved.x,
      y,
      z: resolved.z,
      vx,
      vz,
      vy: 0,
      heading,
      pitch: state.pitch + (targetPitch - state.pitch) * tiltBlend,
      roll: state.roll + (targetRoll - state.roll) * tiltBlend,
      speedNorm: actualSpeed / PHYSICS_PARAMS.drone.maxSpeed,
      walkCycle:
        state.walkCycle +
        (state.mode === 'walker'
          ? actualSpeed * clampedDt * 2.35
          : clampedDt * 2.0),
      mode: state.mode,
      stun: 0,
      impact: null,
    },
    plan: {
      ...plan,
      currentWaypointIndex: wpIdx,
    },
    arrived: false,
  }
}
