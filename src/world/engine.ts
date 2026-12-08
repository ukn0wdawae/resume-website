// Main campus engine:
// - Streams authored assets, then ACES tone mapping + HalfFloat MSAA composer
//   (SelectiveGTAO -> UnrealBloom -> OutputPass -> film grade)
// - Smooth chase + orbit camera, WASD / thumbstick / click-to-pilot / district autopilot
// - Exposes `window.__app` & `window.__ready` for Playwright E2E
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { readDeviceSignals } from '@/lib/phone-entry'
import type { DistrictId } from '@/lib/world-types'
import {
  emptyWorldAssets,
  loadWorldAssets,
  type LoadProgress,
  type WorldAssets,
} from './assets'
import {
  createIdleAutopilot,
  getRemainingAutopilotDistance,
  hasManualInput,
  planDistrictAutopilot,
  planPointAutopilot,
  snapToAutopilotTarget,
  stepAutopilot,
  type AutopilotPlan,
} from './autopilot'
import { createAvatarRig, type AvatarRig } from './avatars'
import { PICK_LAYER } from './batch'
import { buildCampusScene, type CampusWorldScene } from './campus-scene'
import {
  DISTRICT_BY_ID,
  DISTRICTS,
  type AvatarMode,
  type LightPresetName,
  type QualityTier,
} from './constants'
import { createEffects } from './effects'
import { createEnvironment, U } from './env'
import { ceilingAt, COLLIDERS } from './layout'
import type { Exhibits } from './lobbies'
import { renderBudget } from './materials'
import {
  createInitialKinematicState,
  detectNearestDistrict,
  lerpAngle,
  sampleGroundHeight,
  sampleHoverHeight,
  stepManualPhysics,
  PHYSICS_PARAMS,
  type ControlInput,
  type KinematicState,
} from './physics'

/** Ambient occlusion at half resolution, skipping surfaces that gain nothing from it. */
class SelectiveGTAO extends GTAOPass {
  override setSize(width: number, height: number) {
    super.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
  }
  private hidden: THREE.Object3D[] = []

  override overrideVisibility() {
    const walk = (o: THREE.Object3D) => {
      if (!o.visible) return
      const drawn = o as THREE.Object3D & {
        isPoints?: boolean
        isLine?: boolean
      }
      if (o.userData.noAO || drawn.isPoints || drawn.isLine) {
        o.visible = false
        this.hidden.push(o)
        return
      }
      for (const c of o.children) if (!(c as THREE.Bone).isBone) walk(c)
    }
    walk(this.scene)
  }

  override restoreVisibility() {
    for (const o of this.hidden) o.visible = true
    this.hidden.length = 0
  }
}

/** Film finish: gentle S-curve, split tone, vignette, and an edge-aware sharpen. */
const GRADE_SHADER = {
  name: 'CampusGrade',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uPx: { value: new THREE.Vector2(1 / 1600, 1 / 900) },
    uNight: U.uNight,
  },
  vertexShader: `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uPx; uniform float uNight; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uPx.y)).rgb
             + texture2D(tDiffuse, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.0)).rgb;
      vec3 detail = c - n * 0.25;
      c += clamp(detail, -0.06, 0.06) * 0.55;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.07);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      c += mix(vec3(-0.004, 0.001, 0.010), vec3(0.010, 0.004, -0.008), smoothstep(0.1, 0.8, l)) * (1.0 - 0.5 * uNight);
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.86);
      c *= 1.0 - smoothstep(0.30, 0.86, length(d)) * 0.34;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
}

export interface WorldTelemetrySnapshot {
  x: number
  y: number
  z: number
  heading: number
  speed: number
  avatar: AvatarMode
  light: LightPresetName
  quality: QualityTier
  activeDistrictId: DistrictId
  dockedDistrictId: DistrictId | null
  autopilotActive: boolean
  autopilotLabel: string
  autopilotRemainingMeters: number
  autopilotTargetDistrictId: DistrictId | null
  /** Collisions so far this session */
  impacts: number
}

export interface CampusEngineCallbacks {
  onReady?: () => void
  /** The browser took the GPU away; nothing more can be drawn */
  onContextLost?: () => void
  onProgress?: (progress: LoadProgress) => void
  onTelemetry?: (snapshot: WorldTelemetrySnapshot) => void
  onArrivalDistrict?: (districtId: DistrictId) => void
  onSelectDistrict?: (districtId: DistrictId) => void
}

export interface CampusEngineOptions {
  initialDistrict?: DistrictId
  initialLight?: LightPresetName
  initialAvatar?: AvatarMode
  initialQuality?: QualityTier
  /** Start idle: nothing downloads until `setPaused(false)` */
  deferLoad?: boolean
  /** Project images to hang in the gallery */
  gallery?: string[]
  /** One cover image per district, shown on that lobby's big screen */
  exhibits?: Partial<Record<DistrictId, string>>
}

export interface CampusEngineHandle {
  flyToDistrict: (districtId: DistrictId, instant?: boolean) => void
  pilotToPoint: (x: number, z: number) => void
  snapAutopilot: () => void
  setLightPreset: (preset: LightPresetName) => void
  setAvatarMode: (mode: AvatarMode) => void
  setQualityTier: (tier: QualityTier) => void
  setVirtualInput: (
    forward: number,
    right: number,
    boost?: boolean,
    ascend?: boolean,
  ) => void
  setPaused: (paused: boolean) => void
  getSnapshot: () => WorldTelemetrySnapshot
  /** True when the browser is rendering without a GPU */
  lowPower: boolean
  dispose: () => void
}

declare global {
  interface Window {
    __ready?: boolean
    __app?: {
      renderer: THREE.WebGLRenderer
      scene: THREE.Scene
      camera: THREE.PerspectiveCamera
      getState: () => WorldTelemetrySnapshot
      flyToDistrict: (id: DistrictId, instant?: boolean) => void
      pilotToPoint: (x: number, z: number) => void
      snapAutopilot: () => void
      setLight: (name: LightPresetName) => void
      setAvatar: (mode: AvatarMode) => void
      setQuality: (tier: QualityTier) => void
      /** What the street is drawing right now, for performance tests */
      getLife: () => { people: number; cars: number }
    }
  }
}

/** Lets the loading screen paint before a long synchronous step. */
const nextTask = () => new Promise<void>((r) => setTimeout(r, 30))

/**
 * Graphics shared with the CPU: Intel UHD / Iris / Arc, AMD APUs (Radeon Graphics, Vega, 680M),
 * entry-level GeForce MX, and mobile GPUs. These are what mid-range laptops ship with.
 */
const INTEGRATED_GPU =
  /intel|radeon\(tm\) graphics|radeon graphics|vega \d|radeon \d{3}m|geforce mx|mali|adreno|powervr/i

/** The tier a device starts on; the frame-time watchdog can still step it down from there. */
export function startingTier(
  rendererName: string,
  isSoftwareGl: boolean,
  isTouch: boolean,
): QualityTier {
  if (isSoftwareGl) return 'fast'
  if (isTouch || INTEGRATED_GPU.test(rendererName)) return 'balanced'
  return 'high'
}

/** Frame time, averaged over a couple of seconds, above which the watchdog drops a tier (50 fps). */
export const DOWNGRADE_FRAME_S = 1 / 50

function fitFov(aspect: number, base = 42, baseAspect = 16 / 9): number {
  if (aspect >= baseAspect) return base
  const h = Math.tan(THREE.MathUtils.degToRad(base) / 2) * baseAspect
  return Math.min(THREE.MathUtils.radToDeg(2 * Math.atan(h / aspect)), 74)
}

export function createCampusEngine(
  canvas: HTMLCanvasElement,
  options: CampusEngineOptions = {},
  callbacks: CampusEngineCallbacks = {},
): CampusEngineHandle {
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
  // Judged by how the device is used, not how wide the window is: a phone on its side is a phone
  const isTouch = readDeviceSignals().coarse

  const startSpec =
    DISTRICT_BY_ID[options.initialDistrict ?? 'about'] ?? DISTRICTS[0]
  const startAvatar: AvatarMode = options.initialAvatar ?? 'drone'
  const startLight: LightPresetName = options.initialLight ?? 'golden'

  // ---- WebGLRenderer + ACES Filmic Tone Mapping
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
  })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false

  // Detect software rasterizers (SwiftShader / llvmpipe) so VMs & headless browsers stay fast
  const gl = renderer.getContext()
  const dbgExt = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererName = dbgExt
    ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || '')
    : String(gl.getParameter(gl.RENDERER) || '')
  const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererName)

  let quality: QualityTier =
    options.initialQuality ?? startingTier(rendererName, isSoftwareGl, isTouch)

  // No GPU at all: render small, skip shadows and post, and use single-sample materials
  renderBudget.lowPower = isSoftwareGl
  renderBudget.lite = isTouch
  if (isSoftwareGl) renderer.shadowMap.enabled = false

  const ratioFor = (q: QualityTier) => {
    const dpr = window.devicePixelRatio || 1
    if (isSoftwareGl) return 0.45
    if (isTouch)
      return Math.min(dpr, q === 'high' ? 1.6 : q === 'balanced' ? 1.3 : 0.95)
    return q === 'high'
      ? Math.min(dpr, 1.5)
      : q === 'balanced'
        ? Math.min(dpr, 1.25)
        : Math.min(dpr, 1)
  }
  let pixelRatio = ratioFor(quality)
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(window.innerWidth, window.innerHeight, false)

  const scene = new THREE.Scene()
  // Several passes draw the scene each frame; its matrices only need working out once
  scene.matrixWorldAutoUpdate = false
  const camera = new THREE.PerspectiveCamera(
    fitFov(window.innerWidth / Math.max(window.innerHeight, 1)),
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.35,
    4000,
  )

  // ---- Sky + PMREM IBL + Shadows + Campus Architecture + Avatars
  const env = createEnvironment(renderer, scene, {
    preset: startLight,
    scale: 120,
  })
  // Built once assets have streamed in; see `boot`
  let campus: CampusWorldScene | null = null
  let avatarRig: AvatarRig | null = null
  let assets: WorldAssets = emptyWorldAssets()
  const galleryTex: THREE.Texture[] = []
  const exhibitTex: Exhibits = {}
  const effects = createEffects()
  scene.add(effects.group)
  let shake = 0

  // ---- Post-Processing Stack: HalfFloat MSAA -> SelectiveGTAO -> UnrealBloom -> OutputPass
  const bufSize = renderer.getDrawingBufferSize(new THREE.Vector2())
  const maxSamples = renderer.capabilities.maxSamples || 0
  const composerTarget = new THREE.WebGLRenderTarget(
    Math.max(1, bufSize.x),
    Math.max(1, bufSize.y),
    {
      type: THREE.HalfFloatType,
      samples: Math.min(isTouch ? 2 : 4, maxSamples),
    },
  )
  const composer = new EffectComposer(renderer, composerTarget)
  composer.addPass(new RenderPass(scene, camera))

  const gtao = new SelectiveGTAO(
    scene,
    camera,
    Math.max(1, bufSize.x),
    Math.max(1, bufSize.y),
  )
  gtao.updateGtaoMaterial({
    radius: 0.95,
    distanceExponent: 1.5,
    thickness: 1.2,
    scale: 1.0,
    samples: 14,
  })
  gtao.updatePdMaterial({ radius: 6, rings: 2, samples: 12 })
  gtao.blendIntensity = 0.76
  composer.addPass(gtao)

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, bufSize.x), Math.max(1, bufSize.y)),
    0.14,
    0.48,
    0.88,
  )
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const grade = new ShaderPass(GRADE_SHADER)
  composer.addPass(grade)

  // ---- Kinematic, Autopilot & Chase/Orbit Camera State
  let kState: KinematicState = createInitialKinematicState(
    startAvatar,
    startSpec.padPos[0],
    startSpec.padPos[2],
    startSpec.dockHeading,
  )
  let autopilot: AutopilotPlan = createIdleAutopilot()
  let activeDistrictId: DistrictId = startSpec.id
  let lastDockedId: DistrictId | null = startSpec.id
  // Camera orbit spherical state around the avatar (`cameraYaw = 0` looks toward `-Z` North)
  let cameraYaw = startSpec.dockHeading
  const CAMERA = {
    drone: { distance: 9.6, pitch: 0.2, lift: 0.75 },
    walker: { distance: 4.9, pitch: 0.13, lift: 1.42 },
  } as const
  let cameraPitch: number = CAMERA[startAvatar].pitch
  let cameraDistance: number = CAMERA[startAvatar].distance
  let userOrbiting = false
  let lastOrbitTime = -10
  const camTarget = new THREE.Vector3(kState.x, kState.y + 1.1, kState.z)

  function syncCameraImmediate() {
    camTarget.set(kState.x, kState.y + CAMERA[kState.mode].lift, kState.z)
    const horizDist = Math.cos(cameraPitch) * cameraDistance
    const vertDist = Math.sin(cameraPitch) * cameraDistance
    camera.position.set(
      camTarget.x - Math.sin(cameraYaw) * horizDist,
      Math.max(1.2, camTarget.y + vertDist),
      camTarget.z + Math.cos(cameraYaw) * horizDist,
    )
    camera.lookAt(camTarget)
  }
  syncCameraImmediate()

  function resize() {
    const w = Math.max(1, window.innerWidth)
    const h = Math.max(1, window.innerHeight)
    camera.aspect = w / h
    camera.fov = fitFov(camera.aspect)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(w, h, false)
    composer.setPixelRatio(pixelRatio)
    composer.setSize(w, h)
    ;(grade.uniforms.uPx.value as THREE.Vector2).set(
      1 / (w * pixelRatio),
      1 / (h * pixelRatio),
    )
  }

  function setQualityTier(q: QualityTier) {
    quality = q
    pixelRatio = ratioFor(q)
    gtao.enabled = q === 'high' && !isTouch
    bloom.enabled = !isTouch
    // Multisampling a half-float target is mostly memory traffic, which shared-memory GPUs lack
    const samples = Math.min(isTouch || q !== 'high' ? 2 : 4, maxSamples)
    for (const t of [composer.renderTarget1, composer.renderTarget2]) {
      if (t.samples === samples) continue
      t.samples = samples
      t.dispose()
    }
    const shadowRes = isTouch ? 1024 : q === 'high' ? 4096 : 2048
    if (env.sun.shadow.mapSize.x !== shadowRes) {
      env.sun.shadow.mapSize.set(shadowRes, shadowRes)
      env.sun.shadow.map?.dispose()
      env.sun.shadow.map = null
    }
    campus?.setQuality(q)
    resize()
  }
  setQualityTier(quality)

  let disposed = false
  let paused = false

  // ---- Keyboard, Mouse/Touch Orbit & Raycast Click-to-Pilot Controls
  const keys = new Set<string>()
  const virtualInput = { forward: 0, right: 0, boost: false, ascend: false }

  const isTypingInInput = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable
    )
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (isTypingInInput(e.target)) return
    keys.add(e.code)
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault()
    }
    const numIdx = [
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Digit5',
      'Digit6',
    ].indexOf(e.code)
    if (numIdx >= 0 && DISTRICTS[numIdx]) {
      flyToDistrict(DISTRICTS[numIdx].id)
    }
  }

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code)
  }

  const onBlur = () => {
    keys.clear()
  }

  // Pointer drag orbit vs short click-to-pilot raycasting
  let pointerDown = false
  let pointerId = -1
  let downX = 0
  let downY = 0
  let lastPtrX = 0
  let lastPtrY = 0
  let dragDistance = 0
  const raycaster = new THREE.Raycaster()
  raycaster.layers.enable(PICK_LAYER)
  const ndc = new THREE.Vector2()

  // Two fingers on the canvas zoom; the gesture never turns into a tap or an orbit
  const touches = new Map<number, { x: number; y: number }>()
  let pinchGap = 0
  const gapOf = () => {
    const [a, b] = [...touches.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const zoomBy = (factor: number) => {
    cameraDistance = THREE.MathUtils.clamp(
      cameraDistance * factor,
      kState.mode === 'drone' ? 4.8 : 2.4,
      28,
    )
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size >= 2) {
        pinchGap = gapOf()
        pointerDown = false
        userOrbiting = false
        return
      }
    }
    pointerDown = true
    pointerId = e.pointerId
    downX = lastPtrX = e.clientX
    downY = lastPtrY = e.clientY
    dragDistance = 0
  }

  const onPointerMove = (e: PointerEvent) => {
    const touch = touches.get(e.pointerId)
    if (touch) {
      touch.x = e.clientX
      touch.y = e.clientY
      if (touches.size >= 2) {
        const gap = gapOf()
        if (pinchGap > 0 && gap > 0) zoomBy(pinchGap / gap)
        pinchGap = gap
        return
      }
    }
    if (!pointerDown || e.pointerId !== pointerId) return
    const dx = e.clientX - lastPtrX
    const dy = e.clientY - lastPtrY
    lastPtrX = e.clientX
    lastPtrY = e.clientY
    dragDistance += Math.hypot(dx, dy)
    if (dragDistance > 5) {
      userOrbiting = true
      lastOrbitTime = performance.now() / 1000
      cameraYaw -= dx * 0.0062
      cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.0045, 0.02, 1.08)
    }
  }

  const onPointerUp = (e: PointerEvent) => {
    touches.delete(e.pointerId)
    pinchGap = touches.size >= 2 ? gapOf() : 0
    if (e.type === 'pointercancel') {
      if (e.pointerId === pointerId) pointerDown = userOrbiting = false
      return
    }
    if (!pointerDown || e.pointerId !== pointerId) return
    pointerDown = false
    userOrbiting = false

    if (!campus) return
    const world = campus
    // Short tap/click on canvas -> raycast landmark buildings first, then ground plaza/roads!
    if (
      dragDistance < 6 &&
      Math.hypot(e.clientX - downX, e.clientY - downY) < 6
    ) {
      const rect = canvas.getBoundingClientRect()
      ndc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1
      ndc.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1
      raycaster.setFromCamera(ndc, camera)

      const bldgMeshes = Array.from(world.districtPickables.keys())
      const bldgHits = raycaster.intersectObjects(bldgMeshes, false)
      if (bldgHits.length > 0) {
        const hitDistrict = world.districtPickables.get(bldgHits[0].object)
        if (hitDistrict) {
          flyToDistrict(hitDistrict)
          callbacks.onSelectDistrict?.(hitDistrict)
          return
        }
      }

      const groundHits = raycaster.intersectObjects(
        world.groundPickables,
        false,
      )
      if (groundHits.length > 0) {
        const pt = groundHits[0].point
        world.triggerClickRipple(pt.x, pt.y, pt.z)
        pilotToPoint(pt.x, pt.z)
      }
    }
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    cameraDistance = THREE.MathUtils.clamp(
      cameraDistance + e.deltaY * 0.012,
      kState.mode === 'drone' ? 4.8 : 2.4,
      28.0,
    )
  }

  window.addEventListener('resize', resize)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  canvas.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  // Phones reclaim GPU memory from background tabs, or when it runs short
  const onContextLost = (e: Event) => {
    e.preventDefault()
    if (disposed) return
    paused = true
    callbacks.onContextLost?.()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('wheel', onWheel, { passive: false })

  // ---- Engine Actions
  function flyToDistrict(districtId: DistrictId, instant = false) {
    activeDistrictId = districtId
    campus?.setActiveDistrict(districtId)
    const plan = planDistrictAutopilot(kState, districtId)
    if (instant || reducedMotion) {
      const snapped = snapToAutopilotTarget(kState, plan)
      kState = snapped.state
      autopilot = snapped.plan
      cameraYaw = DISTRICT_BY_ID[districtId].dockHeading
      lastDockedId = districtId
      syncCameraImmediate()
      callbacks.onArrivalDistrict?.(districtId)
      emitTelemetry()
    } else {
      autopilot = plan
      emitTelemetry()
    }
  }

  function pilotToPoint(x: number, z: number) {
    autopilot = planPointAutopilot(kState, x, z, 'Surface Waypoint')
    emitTelemetry()
  }

  function snapAutopilot() {
    if (!autopilot.active) return
    const targetDistrict = autopilot.targetDistrictId
    const snapped = snapToAutopilotTarget(kState, autopilot)
    kState = snapped.state
    autopilot = snapped.plan
    if (targetDistrict) {
      activeDistrictId = targetDistrict
      lastDockedId = targetDistrict
      cameraYaw = DISTRICT_BY_ID[targetDistrict].dockHeading
      campus?.setActiveDistrict(targetDistrict)
      callbacks.onArrivalDistrict?.(targetDistrict)
    }
    syncCameraImmediate()
    emitTelemetry()
  }

  function setLightPreset(preset: LightPresetName) {
    env.setPreset(preset, reducedMotion ? 0.01 : 1.6)
    emitTelemetry()
  }

  function setAvatarMode(mode: AvatarMode) {
    if (kState.mode === mode) return
    const gY =
      mode === 'drone'
        ? sampleHoverHeight(kState.x, kState.z)
        : sampleGroundHeight(kState.x, kState.z)
    kState = {
      ...kState,
      mode,
      y: mode === 'drone' ? gY + PHYSICS_PARAMS.drone.baseHoverY : gY,
      vy: 0,
      pitch: 0,
      roll: 0,
      stun: 0,
      impact: null,
    }
    cameraDistance = CAMERA[mode].distance
    cameraPitch = CAMERA[mode].pitch
    if (autopilot.active && autopilot.targetDistrictId) {
      autopilot = planDistrictAutopilot(kState, autopilot.targetDistrictId)
    }
    emitTelemetry()
  }

  function readManualInput(): ControlInput {
    const kbFwd =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
    const kbRight =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)

    const forward = THREE.MathUtils.clamp(kbFwd + virtualInput.forward, -1, 1)
    const right = THREE.MathUtils.clamp(kbRight + virtualInput.right, -1, 1)
    const boost =
      keys.has('ShiftLeft') || keys.has('ShiftRight') || virtualInput.boost
    const ascend = keys.has('Space') || virtualInput.ascend
    return { forward, right, boost, ascend }
  }

  function getSnapshot(): WorldTelemetrySnapshot {
    const prox = detectNearestDistrict(kState.x, kState.z)
    return {
      x: Number(kState.x.toFixed(2)),
      y: Number(kState.y.toFixed(2)),
      z: Number(kState.z.toFixed(2)),
      heading: Number(kState.heading.toFixed(3)),
      speed: Number(Math.hypot(kState.vx, kState.vz).toFixed(2)),
      avatar: kState.mode,
      light: env.current,
      quality,
      activeDistrictId,
      dockedDistrictId: prox.dockedDistrictId,
      autopilotActive: autopilot.active,
      autopilotLabel: autopilot.label,
      autopilotRemainingMeters: Math.round(
        getRemainingAutopilotDistance(kState, autopilot),
      ),
      autopilotTargetDistrictId: autopilot.targetDistrictId,
      impacts,
    }
  }

  function emitTelemetry() {
    callbacks.onTelemetry?.(getSnapshot())
  }

  // ---- Auto Performance Watchdog (threejs-scene pattern)
  const perf = { sum: 0, n: 0, since: 0 }
  const TIERS: QualityTier[] = ['high', 'balanced', 'fast']
  function watchFrameTime(dt: number, now: number) {
    if (options.initialQuality || dt > 1.2) return
    perf.sum += dt
    perf.n++
    if (now - perf.since > 2.5 && perf.n > 20) {
      if (perf.sum / perf.n > DOWNGRADE_FRAME_S && quality !== 'fast') {
        setQualityTier(TIERS[TIERS.indexOf(quality) + 1])
      }
      perf.sum = 0
      perf.n = 0
      perf.since = now
    }
  }

  // ---- Main Render & Simulation Loop
  let rafId = 0
  let impacts = 0
  let frames = 0
  let lastSec = performance.now() / 1000
  let lastTelemetryEmit = 0

  /** A walking visitor cannot pass through moving people or cars. */
  function collideWithTraffic() {
    if (!campus || kState.mode !== 'walker') return
    const r = campus.resolveDynamic(kState.x, kState.z, 0.4)
    if (r.x === kState.x && r.z === kState.z) return
    kState = {
      ...kState,
      x: r.x,
      z: r.z,
      vx: kState.vx * 0.4,
      vz: kState.vz * 0.4,
    }
  }

  function simulate(dt: number, nowSec: number) {
    const input = readManualInput()
    if (autopilot.active && hasManualInput(input)) {
      // Manual WASD or thumbstick overrides autopilot seamlessly!
      autopilot = createIdleAutopilot()
    }

    if (autopilot.active) {
      const targetDistrict = autopilot.targetDistrictId
      const res = stepAutopilot(kState, autopilot, dt, nowSec, reducedMotion)
      kState = res.state
      autopilot = res.plan
      if (!userOrbiting && nowSec - lastOrbitTime > 1.2) {
        cameraYaw = lerpAngle(
          cameraYaw,
          kState.heading,
          1 - Math.exp(-3.4 * dt),
        )
      }
      if (res.arrived && targetDistrict) {
        activeDistrictId = targetDistrict
        lastDockedId = targetDistrict
        campus?.setActiveDistrict(targetDistrict)
        callbacks.onArrivalDistrict?.(targetDistrict)
      }
      collideWithTraffic()
      return
    }

    kState = stepManualPhysics(kState, input, cameraYaw, dt, nowSec)
    if (kState.impact) {
      effects.burst(kState.impact)
      impacts++
      shake = Math.min(1, 0.35 + kState.impact.speed / 18)
    }
    collideWithTraffic()
    const speed = Math.hypot(kState.vx, kState.vz)
    if (
      !userOrbiting &&
      nowSec - lastOrbitTime > 1.6 &&
      speed > 1.2 &&
      kState.stun <= 0 &&
      Math.abs(input.right) < 0.2
    ) {
      cameraYaw = lerpAngle(cameraYaw, kState.heading, 1 - Math.exp(-1.8 * dt))
    }

    const prox = detectNearestDistrict(kState.x, kState.z)
    if (prox.dockedDistrictId && prox.dockedDistrictId !== lastDockedId) {
      lastDockedId = prox.dockedDistrictId
      activeDistrictId = prox.dockedDistrictId
      campus?.setActiveDistrict(activeDistrictId)
      callbacks.onArrivalDistrict?.(activeDistrictId)
    } else if (!prox.dockedDistrictId) {
      lastDockedId = null
    }
  }

  const frustum = new THREE.Frustum()
  const viewProj = new THREE.Matrix4()
  const view = { position: camera.position, frustum }

  function frame() {
    if (disposed) return
    rafId = requestAnimationFrame(frame)
    if (paused || !campus) {
      lastSec = performance.now() / 1000
      return
    }

    const nowSec = performance.now() / 1000
    const elapsed = Math.min(nowSec - lastSec, 0.5)
    const dt = Math.min(elapsed, 0.1)
    lastSec = nowSec
    U.uTime.value = nowSec

    // Sub-step so a slow machine moves at the same real-world speed as a fast one
    const steps = Math.max(1, Math.ceil(elapsed / 0.1))
    for (let i = 0; i < steps; i++) simulate(elapsed / steps, nowSec)

    avatarRig?.update(kState, nowSec, dt)

    // Smooth Chase Camera Follow with Look-Ahead Velocity Offset
    const lookAheadScale = kState.mode === 'drone' ? 0.18 : 0.12
    const desiredTargetX = kState.x + kState.vx * lookAheadScale
    const desiredTargetY = kState.y + CAMERA[kState.mode].lift
    const desiredTargetZ = kState.z + kState.vz * lookAheadScale
    const camFollow = 1 - Math.exp(-9.5 * dt)
    camTarget.x += (desiredTargetX - camTarget.x) * camFollow
    camTarget.y += (desiredTargetY - camTarget.y) * camFollow
    camTarget.z += (desiredTargetZ - camTarget.z) * camFollow

    const horizDist = Math.cos(cameraPitch) * cameraDistance
    const vertDist = Math.sin(cameraPitch) * cameraDistance
    let desiredCamX = camTarget.x - Math.sin(cameraYaw) * horizDist
    let desiredCamZ = camTarget.z + Math.cos(cameraYaw) * horizDist
    let desiredCamY = Math.max(
      sampleGroundHeight(desiredCamX, desiredCamZ) + 0.7,
      camTarget.y + vertDist,
    )

    // Spring-arm camera anti-clipping: pull camera in front of any building wall along the sightline!
    for (let step = 1; step <= 8; step++) {
      const t = step / 8
      const sx = camTarget.x + (desiredCamX - camTarget.x) * t
      const sz = camTarget.z + (desiredCamZ - camTarget.z) * t
      let hitBuilding = false
      for (const b of COLLIDERS.boxesNear(sz)) {
        if (!b.blocksCamera) continue
        if (
          sx > b.minX - 0.35 &&
          sx < b.maxX + 0.35 &&
          sz > b.minZ - 0.35 &&
          sz < b.maxZ + 0.35
        ) {
          hitBuilding = true
          break
        }
      }
      if (!hitBuilding) {
        for (const c of COLLIDERS.circlesNear(sz)) {
          if (!c.blocksCamera) continue
          if (Math.hypot(sx - c.x, sz - c.z) < c.radius + 0.4) {
            hitBuilding = true
            break
          }
        }
      }
      if (hitBuilding) {
        const safeT = Math.max(0.25, (step - 1) / 8)
        desiredCamX = camTarget.x + (desiredCamX - camTarget.x) * safeT
        desiredCamZ = camTarget.z + (desiredCamZ - camTarget.z) * safeT
        desiredCamY = Math.max(
          sampleGroundHeight(desiredCamX, desiredCamZ) + 1.15,
          camTarget.y + vertDist * safeT + 0.6,
        )
        break
      }
    }

    // Stay under the ceiling indoors
    const ceiling = ceilingAt(desiredCamX, desiredCamZ)
    if (ceiling !== null && kState.mode === 'walker') {
      desiredCamY = Math.min(desiredCamY, ceiling - 0.3)
    }

    camera.position.x += (desiredCamX - camera.position.x) * camFollow
    camera.position.y += (desiredCamY - camera.position.y) * camFollow
    camera.position.z += (desiredCamZ - camera.position.z) * camFollow
    camera.lookAt(camTarget)
    if (shake > 0.002) {
      shake *= Math.exp(-5.5 * dt)
      if (!reducedMotion) {
        camera.rotateZ(Math.sin(nowSec * 61) * 0.022 * shake)
        camera.rotateX(Math.sin(nowSec * 47 + 1) * 0.016 * shake)
      }
    }
    effects.update(dt)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      viewProj.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    )

    env.update(camera, camTarget)
    campus.update(
      nowSec,
      dt,
      {
        x: kState.x,
        z: kState.z,
        vx: kState.vx,
        vz: kState.vz,
        onGround: kState.mode === 'walker',
      },
      view,
    )

    const night = U.uNight.value
    bloom.strength = 0.12 + 0.42 * night
    bloom.threshold = 0.9 - 0.15 * night

    // Sun shadows at half (or a third) rate: indistinguishable in motion, and the costliest pass
    scene.updateMatrixWorld()
    renderer.shadowMap.needsUpdate =
      frames % (isTouch || quality !== 'high' ? 3 : 2) === 0
    if (isSoftwareGl) renderer.render(scene, camera)
    else composer.render()
    watchFrameTime(dt, nowSec)

    if (nowSec - lastTelemetryEmit > 0.12) {
      lastTelemetryEmit = nowSec
      emitTelemetry()
    }

    if (++frames === 3) {
      window.__ready = true
      callbacks.onReady?.()
      emitTelemetry()
    }
  }

  window.__app = {
    renderer,
    scene,
    camera,
    getState: getSnapshot,
    flyToDistrict,
    pilotToPoint,
    snapAutopilot,
    setLight: setLightPreset,
    setAvatar: setAvatarMode,
    setQuality: setQualityTier,
    getLife: () => ({
      people: campus?.crowd.visibleCount() ?? 0,
      cars: campus?.traffic.liveCars.length ?? 0,
    }),
  }

  // ---- Boot: stream assets, build the world, warm every shader, then reveal
  const abort = new AbortController()
  let booting = false
  async function boot() {
    if (booting || disposed) return
    booting = true
    try {
      assets = await loadWorldAssets(
        quality,
        isTouch,
        renderer.capabilities.getMaxAnisotropy(),
        abort.signal,
        (p) =>
          callbacks.onProgress?.({ ratio: p.ratio * 0.94, label: p.label }),
      )
    } catch (err) {
      // The campus itself is procedural, so it still opens without any downloads
      console.warn('[campus] asset loading failed:', err)
    }
    if (disposed) {
      assets.dispose()
      return
    }
    callbacks.onProgress?.({ ratio: 0.95, label: 'Building the campus' })
    await nextTask()
    if (disposed) return

    env.setSkies(assets.skies)
    // Pictures are skipped where every texture upload costs frames
    if (!isSoftwareGl && !isTouch) {
      const loader = new THREE.TextureLoader()
      const load = (u: string) =>
        loader.loadAsync(u).then((t) => {
          t.colorSpace = THREE.SRGBColorSpace
          t.anisotropy = 8
          return t
        })
      const exhibitIds = Object.keys(options.exhibits ?? {}) as DistrictId[]
      const [gallery, shown] = await Promise.all([
        Promise.allSettled((options.gallery ?? []).slice(0, 6).map(load)),
        Promise.allSettled(exhibitIds.map((id) => load(options.exhibits![id]!))),
      ])
      for (const r of gallery) if (r.status === 'fulfilled') galleryTex.push(r.value)
      shown.forEach((r, i) => {
        if (r.status === 'fulfilled') exhibitTex[exhibitIds[i]] = r.value
      })
      if (disposed) {
        for (const t of [...galleryTex, ...Object.values(exhibitTex)]) t?.dispose()
        return
      }
    }
    const world = buildCampusScene(assets, quality, galleryTex, exhibitTex)
    scene.add(world.group)
    avatarRig = createAvatarRig(assets)
    scene.add(avatarRig.root, avatarRig.groundRing)
    scene.traverse((o) => {
      if ((o as THREE.Points).isPoints || o.renderOrder < 0) {
        o.userData.noAO = true
      }
    })
    world.setActiveDistrict(activeDistrictId)
    world.setQuality(quality)

    callbacks.onProgress?.({ ratio: 0.97, label: 'Compiling shaders' })
    await nextTask()
    try {
      scene.updateMatrixWorld()
      await renderer.compileAsync(scene, camera)
    } catch {
      // Shader warm-up is an optimisation; rendering compiles on demand anyway
    }
    if (disposed) return
    callbacks.onProgress?.({ ratio: 1, label: 'Ready' })
    campus = world
    lastSec = performance.now() / 1000
    perf.since = lastSec + 4
  }

  rafId = requestAnimationFrame(frame)
  if (options.deferLoad) paused = true
  else void boot()

  return {
    flyToDistrict,
    pilotToPoint,
    snapAutopilot,
    setLightPreset,
    setAvatarMode,
    setQualityTier,
    setVirtualInput(forward, right, boost = false, ascend = false) {
      virtualInput.forward = forward
      virtualInput.right = right
      virtualInput.boost = boost
      virtualInput.ascend = ascend
    },
    setPaused(p: boolean) {
      paused = p
      if (!p) void boot()
    },
    getSnapshot,
    lowPower: isSoftwareGl,
    dispose() {
      disposed = true
      abort.abort()
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      canvas.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('wheel', onWheel)
      campus?.dispose()
      avatarRig?.dispose()
      assets.dispose()
      effects.dispose()
      for (const t of galleryTex) t.dispose()
      for (const t of Object.values(exhibitTex)) t?.dispose()
      env.dispose()
      composerTarget.dispose()
      composer.dispose()
      renderer.dispose()
    },
  }
}
