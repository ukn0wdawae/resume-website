// The 3D side of the landing page: the arcade room (hero), the scan bay (about) and the contact
// corner, one renderer for all three. The page owns the text and the scroll; each animation frame it
// hands over where its sections are (setLayout) and calls frame(). Nothing here reads the DOM.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { createRig, loadCharacterAssets, makeScannable, scanUniforms, type Rig } from './character'
import { createMotes, createSparks } from './fx'
import { buildCabinet, buildChair, buildDesk, buildPC, buildRoom, buildShelf, type Kit } from './props'
import { buildContactSet, buildScanBay } from './sets'
import { buildStadium } from './stadium'
import { createTyping } from './typing'
import { GlowRegistry, P, clamp01, easeOutCubic, lerp, smoothstep } from './util'

/** Where the page's sections are this frame, in CSS pixels of the viewport */
export interface StageLayout {
  /** Bottom edge of the hero panel (the room's card) */
  heroBottom: number
  /** Bottom edge of the about panel (the scan bay) */
  aboutBottom: number
  /** 0..1: camera move from the room down to the scan bay */
  enter: number
  /** 0..1: the body scan */
  scan: number
  /** Contact section: -1 while off screen, then 0 (top edge at the bottom) .. 1 (filling it) */
  contact: number
}

export interface ScreenPoint {
  x: number
  y: number
}

/** Screen positions (CSS px) the about section's boxes point at */
export interface Anchors {
  head: ScreenPoint
  left: ScreenPoint
  right: ScreenPoint
  counter: ScreenPoint
}

export interface ArcadeEngine {
  /** Resolves once everything is downloaded, built and its shaders compiled */
  ready: Promise<void>
  /** Lights up the room; `onHero` fires when the page text should come in */
  playIntro: (cb: { onHero: () => void; onDone?: () => void }) => void
  /** Jumps to the end of the intro (reduced motion) */
  skipIntro: () => void
  setLayout: (l: StageLayout) => void
  /** Pointer position, -1..1 on each axis */
  setPointer: (x: number, y: number) => void
  /** Draws one frame; call from requestAnimationFrame */
  frame: (now: number) => void
  anchors: Anchors
  resize: () => void
  dispose: () => void
  /** For screenshots and tests: jump the intro to a time, or snap smoothed inputs to their targets */
  debug: {
    seek: (t: number) => void
    settle: () => void
    /** Stops the page's frames from advancing anything, so seek/settle are deterministic */
    hold: (on: boolean) => void
    info: () => Record<string, number>
    scene: THREE.Scene
    roomScene: THREE.Scene
    renderer: THREE.WebGLRenderer
    composer: EffectComposer
  }
}

interface Pose {
  target: THREE.Vector3
  radius: number
  az: number
  el: number
  /** Shift of the picture, as a fraction of the viewport: +x right, +y down */
  ox: number
  oy: number
  fov: number
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** The scan bay sits far below the room, so the room slides up out of frame on the way down */
const SCAN_AT = V(0.6, -18, 3)
const CONTACT_AT = V(60, 0, 0)

const pose = (target: THREE.Vector3, radius: number, az: number, el: number, ox: number, oy: number, fov: number): Pose => ({
  target,
  radius,
  az,
  el,
  ox,
  oy,
  fov,
})

// Wide screens keep text on one side and the 3D on the other; tall screens stack them.
const POSES = {
  heroWide: pose(V(0.5, 2.15, -1.25), 22.5, 0.68, 0.43, 0.14, 0.04, 30),
  heroTall: pose(V(0, 2.1, -1.6), 33, 0.67, 0.48, 0, 0.143, 34),
  aboutWide: pose(V(SCAN_AT.x, SCAN_AT.y + 2.05, SCAN_AT.z), 11.8, 0.16, 0.1, 0, 0.03, 30),
  aboutTall: pose(V(SCAN_AT.x, SCAN_AT.y + 2.15, SCAN_AT.z), 16.8, 0.16, 0.1, 0, 0.033, 34),
  contactWide: pose(V(CONTACT_AT.x + 0.9, 2.0, CONTACT_AT.z), 13.5, 0.3, 0.12, 0.17, 0.02, 30),
  contactTall: pose(V(CONTACT_AT.x + 0.7, 2.1, CONTACT_AT.z), 19, 0.3, 0.12, 0, 0.2, 34),
} satisfies Record<string, Pose>

function mixPose(a: Pose, b: Pose, t: number, out: Pose): Pose {
  out.target.lerpVectors(a.target, b.target, t)
  out.radius = lerp(a.radius, b.radius, t)
  out.az = lerp(a.az, b.az, t)
  out.el = lerp(a.el, b.el, t)
  out.ox = lerp(a.ox, b.ox, t)
  out.oy = lerp(a.oy, b.oy, t)
  out.fov = lerp(a.fov, b.fov, t)
  return out
}

const blankPose = (): Pose => pose(new THREE.Vector3(), 0, 0, 0, 0, 0, 30)

// Intro timeline, seconds after the preloader lifts
const T = {
  lightsOn: 0.15,
  camEnd: 2.6,
  hero: 0.9,
  done: 3.0,
}

/* ------------------------------------------------------------------ backdrop */

const BACKDROP_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`
const BACKDROP_COMMON = /* glsl */ `
uniform vec2 uRes;
uniform float uDpr;
uniform float uBottom;
uniform float uRadius;
uniform vec3 uA;
uniform vec3 uB;
uniform vec2 uFocus;
vec2 cssPx() { return vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr; }
// 1 inside a full-width panel whose bottom edge (with rounded corners) is at uBottom
float panel(vec2 p) {
  if (p.y > uBottom) return 0.0;
  if (p.y <= uBottom - uRadius) return 1.0;
  float cx = clamp(p.x, uRadius, uRes.x - uRadius);
  float d = length(vec2(p.x - cx, p.y - (uBottom - uRadius)));
  return 1.0 - smoothstep(uRadius - 0.8, uRadius + 0.8, d);
}
vec3 haze(vec2 p) {
  vec2 q = (p - uFocus * uRes) / max(uRes.x, uRes.y);
  float d = length(q * vec2(1.0, 1.25));
  return mix(uA, uB, smoothstep(0.0, 0.75, d));
}
`
const ABOUT_FRAG = /* glsl */ `
${BACKDROP_COMMON}
uniform vec3 uBelow;
void main() {
  vec2 p = cssPx();
  gl_FragColor = vec4(mix(uBelow, haze(p), panel(p)), 1.0);
}
`
const HERO_FRAG = /* glsl */ `
${BACKDROP_COMMON}
void main() {
  vec2 p = cssPx();
  if (panel(p) < 0.5) discard;
  // Faint scanlines on the room's card
  float scan = 0.96 + 0.04 * step(0.5, fract(p.y / 3.0));
  gl_FragColor = vec4(haze(p) * scan, 1.0);
}
`

const lin = (hex: string) => new THREE.Color(hex)

export function createArcadeEngine(
  canvas: HTMLCanvasElement,
  opts: { reducedMotion?: boolean; onProgress?: (p: number) => void } = {},
): ArcadeEngine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Counted per frame (all passes), for the perf readout in debug.info
  renderer.info.autoReset = false
  const phoneish = Math.min(window.innerWidth, window.innerHeight) < 600
  let dpr = Math.min(window.devicePixelRatio || 1, phoneish ? 2 : 1.5)
  renderer.setPixelRatio(dpr)

  // Two scenes, two cameras. The stage (scan bay, contact corner and the painted cards) is drawn
  // first; the room is drawn over it, only inside the hero card (stencil), with its own camera that
  // slides with the card, so the room scrolls away exactly like a page element.
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(P.bg)
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400)
  const roomScene = new THREE.Scene()
  const roomCam = new THREE.PerspectiveCamera(30, 1, 0.1, 200)

  // Bake one small reflection probe for the brushed metal, glass and varnish.
  const studio = new RoomEnvironment()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const probe = pmrem.fromScene(studio, 0.04)
  studio.dispose()
  pmrem.dispose()
  roomScene.environment = scene.environment = probe.texture
  roomScene.environmentIntensity = 0.32
  scene.environmentIntensity = 0.24

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: phoneish ? 2 : 4, stencilBuffer: true })
  const composer = new EffectComposer(renderer, target)
  composer.setPixelRatio(dpr)
  composer.addPass(new RenderPass(scene, camera))
  const roomPass = new RenderPass(roomScene, roomCam)
  roomPass.clear = false
  roomPass.clearDepth = true
  composer.addPass(roomPass)
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.46, 0.32, 0.76)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  // ---------------------------------------------------------------- painted cards
  const quad = new THREE.PlaneGeometry(2, 2)
  const common = () => ({
    uRes: { value: new THREE.Vector2(1, 1) },
    uDpr: { value: dpr },
    uBottom: { value: 0 },
    uRadius: { value: 36 },
    uA: { value: lin('#441610') },
    uB: { value: lin('#141314') },
    uFocus: { value: new THREE.Vector2(0.5, 0.55) },
  })
  const aboutU = { ...common(), uBelow: { value: lin('#100f10') } }
  const heroU = { ...common(), uA: { value: lin('#51221b') }, uB: { value: lin('#101114') }, uFocus: { value: new THREE.Vector2(0.62, 0.5) } }
  const aboutBg = new THREE.Mesh(
    quad,
    new THREE.ShaderMaterial({ uniforms: aboutU, vertexShader: BACKDROP_VERT, fragmentShader: ABOUT_FRAG, depthTest: false, depthWrite: false }),
  )
  aboutBg.renderOrder = -2
  aboutBg.frustumCulled = false
  // The hero card marks the stencil where the room may draw
  const heroBg = new THREE.Mesh(
    quad,
    new THREE.ShaderMaterial({
      uniforms: heroU,
      vertexShader: BACKDROP_VERT,
      fragmentShader: HERO_FRAG,
      depthTest: false,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
    }),
  )
  heroBg.renderOrder = -1
  heroBg.frustumCulled = false
  scene.add(aboutBg, heroBg)

  // ---------------------------------------------------------------- build
  const glow = new GlowRegistry()
  const sparks = createSparks()
  const kit: Kit = { glow, tick: [], sparks }
  const room = new THREE.Group()
  room.name = 'room'
  let desk!: ReturnType<typeof buildDesk>
  let typeAtDesk!: ReturnType<typeof createTyping>
  let motes!: ReturnType<typeof createMotes>
  let hero!: Rig
  let avatar!: Rig
  let bay!: ReturnType<typeof buildScanBay>
  let corner!: ReturnType<typeof buildContactSet>
  const scanU = scanUniforms(P.red, P.warm)
  const spot = new THREE.PointLight(P.red, 0, 12, 1.4)

  const addRoomLights = () => {
    roomScene.add(new THREE.HemisphereLight('#c8d9eb', '#6f4536', 0.66))
    const key = new THREE.DirectionalLight('#c4e0ff', 1.7)
    key.position.set(4, 9, -7)
    key.target.position.set(0, 0, -1.5)
    roomScene.add(key, key.target)
    key.castShadow = true
    const size = phoneish ? 1024 : 2048
    key.shadow.mapSize.set(size, size)
    const sc = key.shadow.camera
    sc.left = -8
    sc.right = 8
    sc.top = 8
    sc.bottom = -8
    sc.near = 1
    sc.far = 40
    key.shadow.radius = 2.6
    key.shadow.bias = -0.0005
    key.shadow.normalBias = 0.016
    return key
  }

  // The scan bay and the contact corner light the character like a portrait: a soft, warm key from
  // the front for honest skin tones, and the neon colour only from behind and the sides
  const stageLights = () => {
    scene.add(new THREE.HemisphereLight('#e7efff', '#6c4138', 0.72))
    const key = new THREE.DirectionalLight('#fff1e9', 2.1)
    key.position.set(-4.4, 5.3, 6)
    const fill = new THREE.DirectionalLight('#d1e0ff', 0.68)
    fill.position.set(6, 1, 4)
    const rim = new THREE.DirectionalLight(P.red, 2.1)
    rim.position.set(3, 4.5, -6)
    const rim2 = new THREE.DirectionalLight(P.copper, 1.6)
    rim2.position.set(-5, 2.5, -4)
    scene.add(key, fill, rim, rim2)
  }

  const build = (assets: Awaited<ReturnType<typeof loadCharacterAssets>>) => {
    // The standing avatar copies the model's materials: make it before the room's get clipped
    avatar = createRig(assets, { ownMaterials: true })
    makeScannable(avatar, scanU)

    const roomKey = addRoomLights()
    glow.custom((l) => (roomKey.intensity = 0.3 + 1.36 * l), 0.1)
    room.add(buildRoom(kit))
    desk = buildDesk(kit)
    room.add(desk.group, buildPC(kit), buildCabinet(kit), buildShelf(kit), buildStadium(kit))
    const chair = buildChair(kit)
    room.add(chair.base)
    chair.top.rotation.y = Math.PI + desk.keyboard.rotation.y
    hero = createRig(assets, { shadows: true })
    // Seat height: the clip was captured on a lower chair
    hero.root.position.set(0, -0.86, -0.1)
    chair.top.add(hero.root)
    hero.play('m_desk', 0)
    desk.codeScreen.getWorldPosition(hero.lookAt)
    hero.lookWeight = 0.55
    typeAtDesk = createTyping(hero, desk.keys)
    motes = createMotes()
    room.add(motes.points, sparks.points)
    room.traverse((o) => {
      const mats = (o as THREE.Mesh).material
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        m.stencilWrite = true
        m.stencilRef = 1
        m.stencilFunc = THREE.EqualStencilFunc
      }
    })
    roomScene.add(room)

    stageLights()
    bay = buildScanBay(SCAN_AT)
    scene.add(bay.group)
    avatar.root.position.copy(bay.stand)
    avatar.play('m_idle', 0)
    scene.add(avatar.root)
    corner = buildContactSet(CONTACT_AT)
    scene.add(corner.group, spot)
  }

  // ---------------------------------------------------------------- cameras
  const camPose = blankPose()
  const heroPose = blankPose()
  const aboutPose = blankPose()
  const aboutFrom = blankPose()
  const contactPose = blankPose()
  const introPose = blankPose()
  const roomPose = blankPose()
  const camPos = new THREE.Vector3()
  let width = 1
  let height = 1

  const recomputePoses = () => {
    const aspect = width / height
    // Keep the stacked layout in sync with .ar-hero-copy, including rotated phones.
    const wide = aspect > 1
    const short = height <= 560
    const variant = wide ? 1 : 0
    mixPose(POSES.heroTall, POSES.heroWide, variant, heroPose)
    // Keep the monitors and PC clear of the right edge as the viewport narrows.
    heroPose.radius *= wide ? Math.max(0.9, 1.6 / aspect) : Math.max(1.075, 0.53 / aspect)
    if (wide) heroPose.oy += 0.042 * smoothstep(1.6, 1.85, aspect)
    mixPose(POSES.aboutTall, POSES.aboutWide, variant, aboutPose)
    if (!wide && height < 740) {
      aboutPose.radius = 20.5
      aboutPose.oy = 0.045
    }
    mixPose(POSES.contactTall, POSES.contactWide, variant, contactPose)
    contactPose.radius = wide ? Math.max(13.5, 21.3 / aspect) : Math.max(20, 10.4 / aspect)
    if (!wide && height < 740) contactPose.oy = 0.18
    if (wide && short) {
      heroPose.radius *= 1.08
      heroPose.oy += 0.025
      aboutPose.radius *= 1.13
      aboutPose.oy = 0.055
      contactPose.radius = Math.max(16, contactPose.radius)
      contactPose.ox = 0.2
    } else if (!wide && height < 640) {
      contactPose.radius = 24
      contactPose.oy = 0.196
    }
    corner?.fit(wide, aspect)
    mixPose(heroPose, heroPose, 0, introPose)
    introPose.radius *= 1.14
    introPose.az += 0.26
    introPose.el += 0.07
    // Start above the scan bay so the full avatar rises into view.
    mixPose(aboutPose, aboutPose, 0, aboutFrom)
    aboutFrom.target.y += 3.4
    aboutFrom.el += 0.12
    aboutFrom.radius *= 0.92
  }

  const poseToCamera = (p: Pose, out: THREE.Vector3) =>
    out.set(
      p.target.x + p.radius * Math.cos(p.el) * Math.sin(p.az),
      p.target.y + p.radius * Math.sin(p.el),
      p.target.z + p.radius * Math.cos(p.el) * Math.cos(p.az),
    )

  const applyPose = (cam: THREE.PerspectiveCamera, p: Pose, lift = 0) => {
    poseToCamera(p, camPos)
    cam.position.copy(camPos)
    cam.lookAt(p.target)
    cam.fov = p.fov
    cam.aspect = width / height
    cam.setViewOffset(width, height, -p.ox * width, -(p.oy - lift) * height, width, height)
    cam.updateProjectionMatrix()
    // Now, not at render time: the page positions its boxes from this frame's projection
    cam.updateMatrixWorld()
  }

  // ---------------------------------------------------------------- state
  type Phase = 'idle' | 'intro' | 'live'
  let phase: Phase = 'idle'
  let built = false
  let introT = 0
  let introCb: { onHero: () => void; onDone?: () => void } | null = null
  let heroFired = false
  let glowSettled = false
  const layout: StageLayout = { heroBottom: 1e5, aboutBottom: 1e5, enter: 0, scan: 0, contact: -1 }
  let enterSmooth = 0
  let scanSmooth = 0
  const pointer = new THREE.Vector2()
  const pointerSmooth = new THREE.Vector2()
  let last = -1
  let clock = 0
  type Mode = 'stage' | 'contact' | 'none'
  let mode: Mode = 'none'
  let slowFor = 0
  let held = false
  let dirty = true

  const anchors: Anchors = { head: { x: 0, y: 0 }, left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, counter: { x: 0, y: 0 } }
  const tmp = new THREE.Vector3()
  const ndc = new THREE.Vector3()
  const project = (v: THREE.Vector3, out: ScreenPoint) => {
    ndc.copy(v).project(camera)
    out.x = (ndc.x * 0.5 + 0.5) * width
    out.y = (0.5 - ndc.y * 0.5) * height
  }

  const BG = {
    about: { a: lin('#441610'), b: lin('#141314'), focus: new THREE.Vector2(0.5, 0.56) },
    contact: { a: lin('#391814'), b: lin('#141315'), focus: new THREE.Vector2(0.62, 0.6) },
  }

  const setMode = (m: Mode) => {
    if (m === mode) return
    mode = m
    const contact = m === 'contact'
    corner.group.visible = contact
    bay.group.visible = !contact
    const bg = contact ? BG.contact : BG.about
    aboutU.uA.value.copy(bg.a)
    aboutU.uB.value.copy(bg.b)
    aboutU.uFocus.value.copy(bg.focus)
    // In the contact corner he's chatting, not waiting: a relaxed talking loop
    avatar.play(contact ? 'm_talk' : 'm_idle', 0)
    if (contact) {
      avatar.root.position.copy(corner.stand)
      avatar.root.rotation.y = contactPose.az - 0.15
      avatar.root.visible = true
      scanU.uScanY.value = -1e4
      // The red light comes from behind him, so it edges his shoulders instead of tinting his face
      spot.position.set(CONTACT_AT.x - 0.6, 4.2, CONTACT_AT.z - 2.6)
      spot.intensity = 26
    } else {
      avatar.root.position.copy(bay.stand)
      avatar.root.rotation.y = aboutPose.az
      spot.position.set(SCAN_AT.x + 0.4, SCAN_AT.y + 4.8, SCAN_AT.z - 2.4)
    }
  }

  // ---------------------------------------------------------------- per-frame
  const glowFor = (t: number) => (delay: number) => smoothstep(0, 0.52, t - T.lightsOn - delay * 0.55)

  /** The stage behind the room: hidden until the camera heads down */
  const showStage = (e: number) => {
    const on = e > 0.002
    bay.group.visible = on
    avatar.root.visible = on
  }

  const introFrame = (t: number) => {
    const k = easeOutCubic(clamp01(t / T.camEnd))
    mixPose(introPose, heroPose, k, roomPose)
    applyPose(roomCam, roomPose)
    desk.game.update(clock, t < 0.9 ? 'fight' : 'play')
    if (!glowSettled) glow.update(glowFor(t))
    if (!heroFired && t >= T.hero) {
      heroFired = true
      introCb?.onHero()
    }
    if (t >= T.done) {
      phase = 'live'
      glow.update(() => 1)
      glowSettled = true
      introCb?.onDone?.()
    }
  }

  const stageFrame = (dt: number) => {
    const k = opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 14)
    enterSmooth += (layout.enter - enterSmooth) * k
    scanSmooth += (layout.scan - scanSmooth) * k
    // The room rides its card up and off the screen, receding a little as it goes
    const lift = clamp01((height - layout.heroBottom) / height)
    mixPose(heroPose, heroPose, 0, roomPose)
    roomPose.radius *= 1 + 0.12 * lift
    roomPose.az += pointerSmooth.x * 0.035 - lift * 0.1
    roomPose.el += pointerSmooth.y * 0.02
    applyPose(roomCam, roomPose, (height - layout.heroBottom) / height)
    if (layout.heroBottom > 0) desk.game.update(clock, 'play')

    const e = easeOutCubic(clamp01(enterSmooth))
    showStage(enterSmooth)
    mixPose(aboutFrom, aboutPose, e, camPose)
    // A slow orbit while the scan runs
    camPose.az += (scanSmooth - 0.4) * 0.3 * e
    applyPose(camera, camPose)
    const s = clamp01(scanSmooth)
    scanU.uTime.value = clock
    scanU.uScanY.value = bay.update(clock, s, smoothstep(0.05, 0.6, enterSmooth))
    spot.intensity = 30 * smoothstep(0.1, 0.7, enterSmooth)
    avatar.lookAt.copy(camera.position)
    avatar.lookWeight = 0.7 * e
  }

  const contactFrame = (dt: number) => {
    mixPose(contactPose, contactPose, 0, camPose)
    camPose.az += pointerSmooth.x * 0.04
    camPose.el += pointerSmooth.y * 0.02
    // Settles into place as the section scrolls up
    camPose.target.y -= (1 - smoothstep(0, 0.8, layout.contact)) * 1.2
    applyPose(camera, camPose)
    corner.update(clock)
    // He looks up at you as the section arrives
    avatar.lookAt.copy(camera.position)
    avatar.lookWeight += (0.85 * smoothstep(0.2, 0.7, layout.contact) - avatar.lookWeight) * (1 - Math.exp(-dt * 4))
  }

  const right = new THREE.Vector3()
  const measureAnchors = () => {
    avatar.root.updateMatrixWorld(true)
    // Beside the head, on the screen-left side, rather than on the face
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    avatar.bone('Bip01_Head')?.getWorldPosition(tmp)
    tmp.addScaledVector(right, -0.34)
    tmp.y += 0.22
    project(tmp, anchors.head)
    avatar.bone('Bip01_R_Forearm')?.getWorldPosition(tmp)
    project(tmp, anchors.left)
    avatar.bone('Bip01_L_UpperArm')?.getWorldPosition(tmp)
    project(tmp, anchors.right)
    project(bay.counterAt, anchors.counter)
  }

  const step = (elapsed: number) => {
    // Keep the reveal on wall time. Cap physics steps independently after a slow frame.
    const dt = Math.min(0.1, elapsed)
    clock += dt
    if (phase === 'live') pointerSmooth.lerp(pointer, 1 - Math.exp(-dt * 4.5))
    if (phase === 'intro') {
      setMode('stage')
      showStage(0)
      aboutU.uBottom.value = 1e5
      heroU.uBottom.value = 1e5
      roomPass.enabled = true
      introT += elapsed
      introFrame(introT)
    } else {
      const m: Mode = layout.aboutBottom > 0 ? 'stage' : layout.contact >= 0 ? 'contact' : 'none'
      // Fully behind the projects card: nothing to draw
      if (m === 'none') return
      setMode(m)
      if (m === 'stage') {
        aboutU.uBottom.value = layout.aboutBottom
        heroU.uBottom.value = layout.heroBottom
        roomPass.enabled = layout.heroBottom > 0
        stageFrame(dt)
      } else {
        aboutU.uBottom.value = 1e5
        heroU.uBottom.value = -1e5
        roomPass.enabled = false
        contactFrame(dt)
      }
    }
    if (roomPass.enabled) {
      for (const tick of kit.tick) tick(clock, dt)
      sparks.update(dt)
      motes.update(clock, dt)
      hero.update(dt)
      desk.code.update(typeAtDesk(clock))
    }
    if (avatar.root.visible) {
      avatar.update(dt)
      if (mode === 'stage') measureAnchors()
    }
    renderer.info.reset()
    composer.render(dt)
  }

  const frame = (now: number) => {
    if (last < 0) last = now
    const raw = (now - last) / 1000
    last = now
    if (!built || phase === 'idle' || document.hidden || held) return
    if (opts.reducedMotion) {
      if (dirty) step(0)
      dirty = false
      return
    }
    adapt(raw)
    step(raw)
  }

  // Drops the resolution a notch if frames keep coming in slow
  const adapt = (raw: number) => {
    if (phase !== 'live' || raw > 0.25) return
    slowFor = raw > 1 / 42 ? slowFor + raw : Math.max(0, slowFor - raw * 0.5)
    if (slowFor > 1.5 && dpr > 1) {
      dpr = Math.max(1, dpr - 0.25)
      slowFor = 0
      renderer.setPixelRatio(dpr)
      composer.setPixelRatio(dpr)
      resize()
    }
  }

  const resize = () => {
    dirty = true
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setSize(width, height, false)
    composer.setSize(width, height)
    // The soft halo needs fewer pixels than the scene, especially on high-DPI screens.
    const bloomScale = Math.min(dpr, 1080 / Math.max(width, height))
    bloom.setSize(width * bloomScale, height * bloomScale)
    for (const u of [aboutU, heroU]) {
      u.uRes.value.set(width, height)
      u.uDpr.value = renderer.getPixelRatio()
      u.uRadius.value = width < 700 ? 22 : 36
    }
    recomputePoses()
    if (built && mode === 'stage') avatar.root.rotation.y = aboutPose.az
  }

  /** Compiles every program and uploads every texture up front, so nothing hitches mid-intro */
  const warmUp = async () => {
    for (const o of [room, bay.group, corner.group, avatar.root]) o.visible = true
    for (const s of [scene, roomScene]) {
      s.traverse((o) => {
        const mats = (o as THREE.Mesh).material
        for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) renderer.initTexture(v)
        }
      })
    }
    applyPose(camera, aboutPose)
    applyPose(roomCam, heroPose)
    await renderer.compileAsync(roomScene, roomCam)
    await renderer.compileAsync(scene, camera)
    // A real frame of each view also builds the shadow, stencil and bloom paths
    aboutU.uBottom.value = 1e5
    heroU.uBottom.value = height * 0.5
    composer.render(0)
    setMode('contact')
    applyPose(camera, contactPose)
    roomPass.enabled = false
    composer.render(0)
    roomPass.enabled = true
    setMode('stage')
  }

  const ready = (async () => {
    opts.onProgress?.(0.02)
    const fonts = Promise.race([
      Promise.all([document.fonts.load("700 64px 'Geist'"), document.fonts.load("400 16px 'Geist'")]),
      new Promise((r) => setTimeout(r, 2500)),
    ]).catch(() => undefined)
    const assets = await loadCharacterAssets((p) => opts.onProgress?.(0.05 + p * 0.75))
    await fonts
    build(assets)
    opts.onProgress?.(0.85)
    resize()
    setMode('stage')
    glow.update(() => 0)
    hero.update(0)
    desk.code.update(typeAtDesk(0))
    avatar.update(0)
    desk.game.update(0, 'ready')
    await warmUp()
    // Parked for the intro: lights down, the stage hidden behind a full-screen card
    glow.update(() => 0.08)
    showStage(0)
    aboutU.uBottom.value = 1e5
    heroU.uBottom.value = 1e5
    applyPose(roomCam, introPose)
    composer.render(0)
    built = true
    opts.onProgress?.(1)
  })()

  const skipIntro = () => {
    phase = 'live'
    glow.update(() => 1)
    glowSettled = true
  }

  return {
    ready,
    anchors,
    frame,
    playIntro(cb) {
      if (opts.reducedMotion) {
        skipIntro()
        cb.onHero()
        cb.onDone?.()
        return
      }
      introCb = cb
      introT = 0
      phase = 'intro'
      last = -1
    },
    skipIntro,
    setLayout(l) {
      if (layout.heroBottom !== l.heroBottom || layout.aboutBottom !== l.aboutBottom ||
          layout.scan !== l.scan || layout.contact !== l.contact || layout.enter !== l.enter) dirty = true
      Object.assign(layout, l)
    },
    setPointer(x, y) {
      if (!opts.reducedMotion) pointer.set(x, y)
    },
    resize,
    debug: {
      seek(t) {
        phase = 'intro'
        introT = t - 1 / 60
        step(1 / 60)
      },
      settle() {
        enterSmooth = layout.enter
        scanSmooth = layout.scan
        pointerSmooth.copy(pointer)
        step(1 / 60)
      },
      hold(on) {
        held = on
      },
      scene,
      roomScene,
      renderer,
      composer,
      info() {
        const i = renderer.info
        return { calls: i.render.calls, triangles: i.render.triangles, programs: i.programs?.length ?? 0, dpr, textures: i.memory.textures }
      },
    },
    dispose() {
      for (const s of [scene, roomScene]) {
        s.traverse((o) => {
          const m = o as THREE.Mesh
          if (o instanceof THREE.DirectionalLight) o.shadow.dispose()
          if (o instanceof THREE.InstancedMesh) o.dispose()
          m.geometry?.dispose()
          const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
          for (const mat of mats) {
            for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose()
            mat.dispose()
          }
        })
      }
      for (const pass of composer.passes) pass.dispose()
      composer.dispose()
      probe.dispose()
      renderer.dispose()
    },
  }
}
