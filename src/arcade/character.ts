// The player character: a Microsoft Rocketbox human (MIT, see public/third-party-notices.txt) driven by the motion-capture
// clips cut by scripts/trim-anims.mjs. One copy sits at the desk; a second stands in the scan bay, where a
// holographic twin is revealed below a rising scan line.
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'

const BASE = '/world-assets/people/'
/** Young guy in a red track jacket: suits the red/purple room */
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

/** Directions in the character's own frame: +y up, +z forward, -x is their right */
export interface ArmPose {
  upper: THREE.Vector3
  fore: THREE.Vector3
}

export interface Rig {
  /** Feet at the origin, facing +z */
  root: THREE.Group
  meshes: THREE.SkinnedMesh[]
  play: (name: string, fade?: number) => void
  /** 0..1: right arm raised and waving */
  wave: number
  /** World point the head turns towards, by `lookWeight` (0..1), within a natural range */
  lookAt: THREE.Vector3
  lookWeight: number
  update: (dt: number) => void
  bone: (name: string) => THREE.Object3D | undefined
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize()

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
    // Bind-pose bounds don't cover a seated or waving pose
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

  // --- procedural arm overrides, applied on top of the clip
  const qRoot = new THREE.Quaternion()
  const qParent = new THREE.Quaternion()
  const qBone = new THREE.Quaternion()
  const qDelta = new THREE.Quaternion()
  const qTarget = new THREE.Quaternion()
  const pA = new THREE.Vector3()
  const pB = new THREE.Vector3()
  const cur = new THREE.Vector3()
  const want = new THREE.Vector3()

  /** Rotates `b` so the segment to `child` points along `dir` (character frame), by `w` */
  const aim = (b: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, w: number) => {
    b.updateWorldMatrix(true, false)
    child.updateWorldMatrix(false, false)
    pA.setFromMatrixPosition(b.matrixWorld)
    pB.setFromMatrixPosition(child.matrixWorld)
    cur.subVectors(pB, pA).normalize()
    want.copy(dir).applyQuaternion(qRoot)
    qDelta.setFromUnitVectors(cur, want)
    b.getWorldQuaternion(qBone)
    qTarget.multiplyQuaternions(qDelta, qBone)
    b.parent!.getWorldQuaternion(qParent)
    qTarget.premultiply(qParent.invert())
    b.quaternion.slerp(qTarget, w)
    b.updateMatrixWorld(true)
  }

  const arm = (side: 'L' | 'R', pose: ArmPose, w: number) => {
    const up = bone(`Bip01_${side}_UpperArm`)
    const fo = bone(`Bip01_${side}_Forearm`)
    const ha = bone(`Bip01_${side}_Hand`)
    if (!up || !fo || !ha || w <= 0.001) return
    aim(up, fo, pose.upper, w)
    aim(fo, ha, pose.fore, w)
  }

  let clock = 0
  const wavePose: ArmPose = { upper: V(-0.85, 0.32, 0.42), fore: V(-0.1, 1, 0.25) }

  // --- head turn: which way the face points, in the head bone's own frame (the rest pose faces +z)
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
    wave: 0,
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
      clock += dt
      mixer.update(dt)
      if (rig.wave <= 0.001 && rig.lookWeight <= 0.001) return
      root.updateWorldMatrix(true, false)
      root.getWorldQuaternion(qRoot)
      if (rig.lookWeight > 0.001) look(rig.lookAt, rig.lookWeight)
      if (rig.wave > 0.001) {
        const s = Math.sin(clock * 9)
        wavePose.fore.set(-0.1 + s * 0.42, 1, 0.22).normalize()
        arm('R', wavePose, rig.wave)
        const hand = bone('Bip01_R_Hand')
        if (hand) hand.rotateZ(rig.wave * s * 0.25)
      }
    },
  }
  return rig
}

// ---------------------------------------------------------------------------------- scan

export interface ScanUniforms {
  uScanY: { value: number }
  uTime: { value: number }
  uAlpha: { value: number }
  uColor: { value: THREE.Color }
  uHot: { value: THREE.Color }
}

export function scanUniforms(color: string, hot: string): ScanUniforms {
  return {
    uScanY: { value: -1e4 },
    uTime: { value: 0 },
    uAlpha: { value: 1 },
    uColor: { value: new THREE.Color(color) },
    uHot: { value: new THREE.Color(hot) },
  }
}

const HOLO_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec3 vW;
varying vec3 vN;
varying vec3 vV;
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vN = normalize(transformedNormal);
  vV = -mvPosition.xyz;
}
`

const HOLO_FRAG = /* glsl */ `
uniform float uScanY;
uniform float uTime;
uniform float uAlpha;
uniform vec3 uColor;
uniform vec3 uHot;
varying vec3 vW;
varying vec3 vN;
varying vec3 vV;
void main() {
  float below = uScanY - vW.y;
  if (below < 0.0) discard;
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float fres = pow(max(0.0, 1.0 - abs(dot(n, v))), 2.0);
  float stripes = pow(fract(vW.y * 7.0 - uTime * 0.55), 3.0);
  float fine = step(0.5, fract(vW.y * 46.0));
  float line = 1.0 - smoothstep(0.0, 0.07, below);
  // An occasional horizontal glitch band
  float band = step(0.93, fract(sin(floor(vW.y * 6.0 + floor(uTime * 9.0)) * 91.7) * 43758.5));
  float a = (0.06 + 0.7 * fres + 0.32 * stripes + 0.05 * fine + 0.2 * band) * uAlpha;
  vec3 col = uColor * (0.55 + 1.5 * fres) + uHot * line * 2.2;
  gl_FragColor = vec4(col, clamp(a + line * 0.9, 0.0, 1.0));
}
`

/**
 * Splits the rig at a horizontal scan line: the textured body shows above it, a holographic twin
 * below it. Move `uScanY` (world units) from under the feet to over the head to scan.
 */
export function makeScannable(rig: Rig, u: ScanUniforms) {
  const holo = new THREE.ShaderMaterial({
    uniforms: u as unknown as Record<string, THREE.IUniform>,
    vertexShader: HOLO_VERT,
    fragmentShader: HOLO_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
  for (const m of [...rig.meshes]) {
    const mat = m.material as THREE.MeshStandardMaterial
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uScanY = u.uScanY
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vScanY;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvScanY = (modelMatrix * vec4(transformed, 1.0)).y;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uScanY;\nvarying float vScanY;')
        .replace('void main() {', 'void main() {\n  if (vScanY < uScanY) discard;')
    }
    mat.customProgramCacheKey = () => 'scan-split'
    // Lashes and other cut-outs would just smear in the hologram
    if (mat.transparent || mat.alphaTest > 0) continue
    const twin = new THREE.SkinnedMesh(m.geometry, holo)
    twin.bind(m.skeleton, m.bindMatrix)
    twin.bindMode = m.bindMode
    twin.position.copy(m.position)
    twin.quaternion.copy(m.quaternion)
    twin.scale.copy(m.scale)
    twin.frustumCulled = false
    twin.renderOrder = 2
    m.parent!.add(twin)
  }
  return holo
}
