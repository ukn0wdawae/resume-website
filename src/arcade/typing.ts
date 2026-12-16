import * as THREE from 'three'
import type { Rig } from './character'
import { smoothstep } from './util'

// Each hand has its own rhythm. Times mark contact, with a short pause between phrases.
// [seconds, finger (index to little), key instance on the 15-column keyboard]
type Stroke = [number, number, number]
const period = 4.8
const left: Stroke[] = [
  [0.12, 1, 35], [0.39, 3, 18], [0.68, 2, 34], [1.02, 1, 51], [1.26, 2, 19],
  [1.8, 4, 32], [2.16, 1, 20], [2.5, 2, 49], [2.81, 1, 35],
  [3.31, 3, 33], [3.59, 1, 21], [3.92, 2, 34], [4.23, 1, 50],
]
const right: Stroke[] = [
  [0.25, 2, 25], [0.55, 1, 39], [0.84, 3, 56], [1.16, 1, 24], [1.44, 2, 40],
  [1.96, 1, 38], [2.31, 3, 26], [2.64, 2, 40], [2.95, 4, 42],
  [3.46, 1, 54], [3.76, 2, 25], [4.09, 3, 41], [4.45, 1, 39],
]

// From the wrist to each fingertip on the seated model, measured in keyboard space
// at the bottom of a press. The thumb rests over the spacebar.
const fingers = [
  { inward: 0.125, reach: 0.26, curl: 0.53 },
  { inward: 0.082, reach: 0.314, curl: 0.36 },
  { inward: 0.016, reach: 0.297, curl: 0.41 },
  { inward: -0.033, reach: 0.263, curl: 0.47 },
]

/** Keep the captured torso and shoulders. Solve each elbow and wrist against real key positions. */
export function createTyping(rig: Rig, keys: THREE.InstancedMesh) {
  keys.updateWorldMatrix(true, false)
  const orientation = keys.getWorldQuaternion(new THREE.Quaternion())
  const matrix = new THREE.Matrix4()
  const shoulder = new THREE.Vector3()
  const elbow = new THREE.Vector3()
  const wrist = new THREE.Vector3()
  const axis = new THREE.Vector3()
  const bend = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const x = new THREE.Vector3()
  const y = new THREE.Vector3()
  const parent = new THREE.Quaternion()
  const world = new THREE.Quaternion()

  const arm = (side: number, pattern: Stroke[]) => {
    const bone = (part: string) => rig.bone(`Bip01_${side > 0 ? 'R' : 'L'}_${part}`)!
    const upper = bone('UpperArm')
    const forearm = bone('Forearm')
    const hand = bone('Hand')
    const a = upper.getWorldPosition(shoulder).distanceTo(forearm.getWorldPosition(elbow))
    const b = hand.getWorldPosition(wrist).distanceTo(elbow)
    const palm = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2 + side * 0.25, Math.PI, 'YXZ'))
    palm.premultiply(orientation).multiply(new THREE.Quaternion().setFromAxisAngle(x.set(0, 0, 1), -0.055))
    const digits = [0, 1, 2, 3, 4].map((i) => [bone('Finger' + i), bone('Finger' + i + '1'), bone('Finger' + i + '2')])
    const strokes = pattern.map(([time, finger, key]) => {
      const { inward, reach } = fingers[finger - 1]
      keys.getMatrixAt(key, matrix)
      const target = new THREE.Vector3().setFromMatrixPosition(matrix)
      target.x += side * inward
      target.y += 0.11
      target.z += reach
      return { time, finger, key, rest: matrix.clone(), target: keys.localToWorld(target) }
    })
    // Interpolate across the end of the loop as well.
    const last = strokes[strokes.length - 1]
    const loop = [{ ...last, time: last.time - period }, ...strokes, { ...strokes[0], time: strokes[0].time + period }]
    let pressed: typeof last | undefined

    return (time: number) => {
      let i = 0
      while (loop[i + 1].time <= time) i++
      const from = loop[i]
      const to = loop[i + 1]
      const nearest = time - from.time < to.time - time ? from : to
      const distance = Math.abs(time - nearest.time)
      const press = 1 - smoothstep(0, 0.095, distance)
      const depth = 1 - smoothstep(0, 0.045, distance)
      if (pressed && (pressed !== nearest || !depth)) {
        keys.setMatrixAt(pressed.key, pressed.rest)
        keys.instanceMatrix.needsUpdate = true
        pressed = undefined
      }
      if (depth) {
        pressed = nearest
        matrix.copy(pressed.rest)
        matrix.elements[13] -= 0.013 * depth
        keys.setMatrixAt(pressed.key, matrix)
        keys.instanceMatrix.needsUpdate = true
      }

      wrist.lerpVectors(from.target, to.target, smoothstep(from.time, to.time, time))
      wrist.y += 0.046 * smoothstep(0, 0.135, distance)
      upper.getWorldPosition(shoulder)
      axis.subVectors(wrist, shoulder)
      const d = axis.length()
      axis.normalize()
      // The elbow lies on the intersection of the two arm-length spheres, down and slightly out.
      const along = (a * a - b * b + d * d) / (2 * d)
      bend.set(0.2 * side, -1, 0.3).applyQuaternion(orientation)
      normal.crossVectors(axis, bend).normalize()
      bend.crossVectors(normal, axis)
      elbow.copy(shoulder).addScaledVector(axis, along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)))

      // The Rocketbox arm bones extend along local X and bend around Z.
      x.subVectors(elbow, shoulder).normalize()
      world.setFromRotationMatrix(matrix.makeBasis(x, y.crossVectors(normal, x), normal))
      upper.quaternion.copy(upper.parent!.getWorldQuaternion(parent).invert()).multiply(world)
      parent.copy(world).invert()
      x.subVectors(wrist, elbow).normalize()
      world.setFromRotationMatrix(matrix.makeBasis(x, y.crossVectors(normal, x), normal))
      forearm.quaternion.copy(parent).multiply(world)
      hand.quaternion.copy(world).invert().multiply(palm)

      digits[0][0].rotation.set(-side * 1.32, -side * 0.38, -0.5)
      digits[0][1].rotation.z = 0.26
      digits[0][2].rotation.z = 0.18
      for (let j = 1; j <= 4; j++) {
        const [base, mid, tip] = digits[j]
        const curl = nearest.finger === j ? fingers[j - 1].curl * press : 0
        base.rotation.set(0, side * (j - 2) * 0.08, 0.13 + curl)
        mid.rotation.z = 0.48
        tip.rotation.z = 0.31
      }
      return i
    }
  }

  const typeLeft = arm(-1, left)
  const typeRight = arm(1, right)
  return (clock: number) => {
    const t = clock % period
    return Math.floor(clock / period) * (left.length + right.length) + typeLeft(t) + typeRight(t)
  }
}
