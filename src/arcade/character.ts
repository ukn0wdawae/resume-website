// The player character: a Microsoft Rocketbox human (MIT, see public/third-party-notices.txt) driven by the motion-capture
// clips cut by scripts/trim-anims.mjs. One copy sits at the desk; a second stands in the scan bay, where the
// body changes material below a rising scan line.
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'

const BASE = '/world-assets/people/'
const MODEL = { file: 'p04.glb', bytes: 582_308 }
const ANIMS = { file: 'anims-arcade.glb', bytes: 273132 }
/** Hip height (cm) of the skeleton the male clips were captured on */
const CLIP_HIP = 89.5
/** Room units per metre: the desk is 1.55 units tall, a 0.75 m desk */
export const CHAR_SCALE = 2.07
/** Standing height in room units, from the feet */
export const CHAR_HEIGHT = 1.79 * CHAR_SCALE

// Keep in step with KEEP in scripts/trim-anims.mjs, which cuts these clips out of the full Rocketbox set
const KEEP = new Set(['m_desk', 'm_sit', 'm_idle', 'm_talk'])

export interface CharacterAssets {
  gltf: GLTF
  clips: Map<string, THREE.AnimationClip>
}

/** Loads the model and its clips; `onProgress` gets 0..1 over both downloads */
export async function loadCharacterAssets(onProgress?: (p: number) => void): Promise<CharacterAssets> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const got = { model: 0, anims: 0 }
  const report = () => onProgress?.(Math.min(1, (got.model + got.anims) / (MODEL.bytes + ANIMS.bytes)))
  const load = (file: string, key: keyof typeof got) =>
    loader.loadAsync(BASE + file, (e) => {
      got[key] = e.loaded
      report()
    })
  const [gltf, anims] = await Promise.all([load(MODEL.file, 'model'), load(ANIMS.file, 'anims')])
  const clips = new Map<string, THREE.AnimationClip>()
  for (const c of anims.animations) if (KEEP.has(c.name)) clips.set(c.name, c)
  return { gltf, clips }
}

// ---------------------------------------------------------------------------------- rig

export interface Rig {
  /** Feet at the origin, facing +z */
  root: THREE.Group
  meshes: THREE.SkinnedMesh[]
  play: (name: string, fade?: number) => void
  /** World point the head turns towards, by `lookWeight` (0..1), within a natural range */
  lookAt: THREE.Vector3
  lookWeight: number
  update: (dt: number) => void
  bone: (name: string) => THREE.Object3D | undefined
}

export function createRig(assets: CharacterAssets, opts: { shadows?: boolean; ownMaterials?: boolean } = {}): Rig {
  const root = new THREE.Group()
  const model = cloneSkinned(assets.gltf.scene) as THREE.Group
  model.scale.setScalar(CHAR_SCALE)
  root.add(model)

  const meshes: THREE.SkinnedMesh[] = []
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    meshes.push(m)
    m.castShadow = !!opts.shadows
    m.receiveShadow = !!opts.shadows
    // Bind-pose bounds don't cover the seated pose
    m.frustumCulled = false
    if (opts.ownMaterials) {
      const own = (m.material as THREE.Material).clone()
      // Only the look is wanted, not render state set on the shared originals (e.g. stencil)
      own.stencilWrite = false
      own.stencilFunc = THREE.AlwaysStencilFunc
      m.material = own
    }
    const mat = m.material as THREE.MeshStandardMaterial
    // The scans are lit for daylight; the room is dim and saturated
    mat.envMapIntensity = 0
    if (mat.roughness !== undefined) mat.roughness = Math.max(0.55, mat.roughness)
  })
  // The body, head and lashes share one skeleton: pose it once per frame, not three times
  for (const m of meshes.slice(1)) {
    const same =
      m.skeleton.bones.length === meshes[0].skeleton.bones.length &&
      m.skeleton.boneInverses.every((b, i) => b.equals(meshes[0].skeleton.boneInverses[i]))
    if (same) m.skeleton = meshes[0].skeleton
  }

  const hip = model.getObjectByName('Bip01')
  const hipScale = hip ? hip.position.y / CLIP_HIP : 1
  const mixer = new THREE.AnimationMixer(model)
  const actions = new Map<string, THREE.AnimationAction>()
  let current = ''

  const action = (name: string) => {
    const hit = actions.get(name)
    if (hit) return hit
    const src = assets.clips.get(name)
    if (!src) return null
    let clip = src
    if (Math.abs(hipScale - 1) > 0.004) {
      clip = src.clone()
      for (const t of clip.tracks) {
        if (t.name !== 'Bip01.position') continue
        for (let i = 1; i < t.values.length; i += 3) t.values[i] *= hipScale
      }
    }
    const a = mixer.clipAction(clip)
    actions.set(name, a)
    return a
  }

  const bones = new Map<string, THREE.Object3D>()
  const bone = (name: string) => {
    if (!bones.has(name)) {
      const b = model.getObjectByName(name)
      if (b) bones.set(name, b)
    }
    return bones.get(name)
  }

  // --- head turn, applied on top of the clip
  const qRoot = new THREE.Quaternion()
  const qParent = new THREE.Quaternion()
  const qBone = new THREE.Quaternion()
  const qDelta = new THREE.Quaternion()
  const qTarget = new THREE.Quaternion()

  // Which way the face points, in the head bone's own frame (the rest pose faces +z)
  const headFwd = new THREE.Vector3(0, 0, 1)
  {
    const head = bone('Bip01_Head')
    if (head) {
      model.updateMatrixWorld(true)
      head.getWorldQuaternion(qBone)
      headFwd.applyQuaternion(qBone.invert())
    }
  }
  const hp = new THREE.Vector3()
  const face = new THREE.Vector3()
  const goal = new THREE.Vector3()
  const ident = new THREE.Quaternion()
  /** Turns `b` (by `w`) so the face points along `dir` (world) */
  const turn = (b: THREE.Object3D, dir: THREE.Vector3, w: number, head: THREE.Object3D) => {
    head.getWorldQuaternion(qBone)
    face.copy(headFwd).applyQuaternion(qBone)
    qDelta.setFromUnitVectors(face, dir)
    qDelta.slerp(ident, 1 - w)
    b.getWorldQuaternion(qBone)
    qTarget.multiplyQuaternions(qDelta, qBone)
    b.parent!.getWorldQuaternion(qParent)
    b.quaternion.copy(qTarget.premultiply(qParent.invert()))
    b.updateMatrixWorld(true)
  }
  const look = (target: THREE.Vector3, w: number) => {
    const head = bone('Bip01_Head')
    const neck = bone('Bip01_Neck')
    if (!head) return
    head.updateWorldMatrix(true, false)
    hp.setFromMatrixPosition(head.matrixWorld)
    // Where the target is, as yaw and pitch from the body's facing, clamped to what a neck can do
    goal.subVectors(target, hp).applyQuaternion(qParent.copy(qRoot).invert()).normalize()
    const yaw = THREE.MathUtils.clamp(Math.atan2(goal.x, goal.z), -0.75, 0.75)
    const pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(goal.y, -1, 1)), -0.3, 0.25)
    goal.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(qRoot)
    if (neck) turn(neck, goal, w * 0.4, head)
    turn(head, goal, w, head)
  }

  const rig: Rig = {
    root,
    meshes,
    lookAt: new THREE.Vector3(),
    lookWeight: 0,
    bone,
    play(name, fade = 0.35) {
      if (name === current) return
      const next = action(name)
      if (!next) return
      const prev = actions.get(current)
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play()
      if (prev && fade > 0) next.crossFadeFrom(prev, fade, false)
      else prev?.stop()
      current = name
    },
    update(dt) {
      mixer.update(dt)
      if (rig.lookWeight <= 0.001) return
      root.updateWorldMatrix(true, false)
      root.getWorldQuaternion(qRoot)
      look(rig.lookAt, rig.lookWeight)
    },
  }
  return rig
}

// ---------------------------------------------------------------------------------- scan

export function scanUniforms(color: string, hot: string) {
  return {
    uScanY: { value: -1e4 },
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(color) },
    uHot: { value: new THREE.Color(hot) },
  }
}

// Shade the lit surface in place so the skin, cloth and hair keep their detail and depth.
// Fade the scanlines as they approach the pixel grid, especially on the phone camera.
const SCAN_FRAG = /* glsl */ `
  float below = uScanY - vScanY;
  if (below >= 0.0) {
    float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.4);
    float detail = dot(outgoingLight, vec3(0.30, 0.59, 0.11));
    float lines = 0.5 + 0.5 * sin(vScanY * 195.0 - uTime * 3.0);
    float sweep = 0.5 + 0.5 * sin(vScanY * 8.0 - uTime * 2.0);
    float band = exp(-below * 36.0);
    vec3 body = outgoingLight * 0.26 + uColor * (0.09 + 1.55 * detail + 0.04 * sweep);
    body *= 1.0 - 0.29 * lines * lineVisibility;
    outgoingLight = body + uColor * (rim * 1.3 + 0.6 * exp(-below * 7.0))
      + uHot * (band * 2.0 + rim * 0.09);
  }
`

export function makeScannable(rig: Rig, uniforms: ReturnType<typeof scanUniforms>) {
  for (const m of rig.meshes) {
    const mat = m.material as THREE.MeshStandardMaterial
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vScanY;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvScanY = (modelMatrix * vec4(transformed, 1.0)).y;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uScanY, uTime;
          uniform vec3 uColor, uHot;
          varying float vScanY;`)
        .replace('#include <opaque_fragment>', `
          float lineVisibility = 1.0 - smoothstep(0.008, 0.018, fwidth(vScanY));
          ${SCAN_FRAG}
          #include <opaque_fragment>`)
    }
    mat.customProgramCacheKey = () => 'scan-surface'
  }
}
