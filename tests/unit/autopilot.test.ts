import { describe, expect, it } from 'vitest'
import {
  hasManualInput,
  planDistrictAutopilot,
  planPointAutopilot,
  snapToAutopilotTarget,
  stepAutopilot,
} from '@/world/autopilot'
import { DISTRICTS } from '@/world/constants'
import {
  createInitialKinematicState,
  shortestAngleDelta,
} from '@/world/physics'

describe('Autonomous Drone & Walker Campus Autopilot (All 60 District Pairs)', () => {
  it('pilots the Drone autonomously between every pair of the 6 districts and docks accurately', () => {
    for (const from of DISTRICTS) {
      for (const to of DISTRICTS) {
        if (from.id === to.id) continue
        let state = createInitialKinematicState(
          'drone',
          from.padPos[0],
          from.padPos[2],
          from.dockHeading,
        )
        let plan = planDistrictAutopilot(state, to.id)
        let arrived = false

        // Simulate up to 16 seconds at 60Hz
        for (let step = 0; step < 960; step++) {
          const res = stepAutopilot(state, plan, 1 / 60, step / 60, false)
          state = res.state
          plan = res.plan
          if (res.arrived) {
            arrived = true
            break
          }
        }

        expect(arrived, `Drone route ${from.id} -> ${to.id}`).toBe(true)
        expect(
          Math.hypot(state.x - to.padPos[0], state.z - to.padPos[2]),
        ).toBeLessThan(0.3)
        expect(
          Math.abs(shortestAngleDelta(state.heading, to.dockHeading)),
        ).toBeLessThan(0.06)
      }
    }
  })

  it('walks the Explorer avatar across bridges & avenues between every pair of the 6 districts', () => {
    for (const from of DISTRICTS) {
      for (const to of DISTRICTS) {
        if (from.id === to.id) continue
        let state = createInitialKinematicState(
          'walker',
          from.padPos[0],
          from.padPos[2],
          from.dockHeading,
        )
        let plan = planDistrictAutopilot(state, to.id)
        let arrived = false

        // Simulate up to 50 seconds at 60Hz: the street is 250 m end to end
        for (let step = 0; step < 3000; step++) {
          const res = stepAutopilot(state, plan, 1 / 60, step / 60, false)
          state = res.state
          plan = res.plan
          if (res.arrived) {
            arrived = true
            break
          }
        }

        expect(arrived, `Walker route ${from.id} -> ${to.id}`).toBe(true)
        expect(
          Math.hypot(state.x - to.padPos[0], state.z - to.padPos[2]),
        ).toBeLessThan(0.3)
      }
    }
  })

  it('pilots to arbitrary surface click points and supports instant snap / reduced-motion', () => {
    let state = createInitialKinematicState('drone', 0, 40, 0)
    let plan = planPointAutopilot(state, -8, -12)
    let arrived = false

    for (let step = 0; step < 300; step++) {
      const res = stepAutopilot(state, plan, 1 / 60, step / 60, false)
      state = res.state
      plan = res.plan
      if (res.arrived) {
        arrived = true
        break
      }
    }
    expect(arrived).toBe(true)
    expect(Math.hypot(state.x - -8, state.z - -12)).toBeLessThan(0.35)

    // Reduced motion / snap arrives in 1 step
    const plan2 = planDistrictAutopilot(state, 'blog')
    const snapped = snapToAutopilotTarget(state, plan2)
    expect(snapped.plan.active).toBe(false)
    expect(snapped.state.x).toBeCloseTo(0, 3)
    expect(snapped.state.z).toBeCloseTo(-209, 3)
  })

  it('detects manual input override accurately', () => {
    expect(
      hasManualInput({ forward: 0, right: 0, boost: false, ascend: false }),
    ).toBe(false)
    expect(
      hasManualInput({ forward: 1, right: 0, boost: false, ascend: false }),
    ).toBe(true)
    expect(
      hasManualInput({ forward: 0, right: 0, boost: false, ascend: true }),
    ).toBe(true)
  })
})
