// The room and everything in it, built from primitives. Coordinates: the floor is x,z in [-5, 5],
// the back wall is at z = -5 and the left wall at x = -5; the open sides face the camera.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Sparks } from './fx'
import {
  arcadeScreen,
  codeScreenTexture,
  contactShadow,
  grainTexture,
  skylineTexture,
  woodTexture,
  gameScreen,
  ledStripTexture,
  neonBoltTexture,
  neonTextTexture,
  posterTexture,
  rugTexture,
} from './textures'
import { GlowRegistry, P, mesh, rng, std } from './util'

export type Tick = (t: number, dt: number) => void

export interface Kit {
  glow: GlowRegistry
  tick: Tick[]
  sparks: Sparks
}

const rbox = (w: number, h: number, d: number, r = 0.04) =>
  new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) < 0.12 ? 1 : 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))

const NO_SHADOW = { cast: false, receive: false }

/* ------------------------------------------------------------------ room */

/** Repeated details share a draw call and a shadow draw. */
function repeated(geometry: THREE.BufferGeometry, material: THREE.Material, count: number,
  place: (item: THREE.Object3D, i: number) => void, cast = true) {
  const group = new THREE.InstancedMesh(geometry, material, count)
  const item = new THREE.Object3D()
  for (let i = 0; i < count; i++) {
    place(item, i)
    item.updateMatrix()
    group.setMatrixAt(i, item.matrix)
  }
  group.receiveShadow = true
  group.castShadow = cast
  return group
}

/** Batch fixed pieces with identical materials. Moving assemblies stay in their own groups. */
function combineFixedParts(group: THREE.Group) {
  const batches = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>()
  for (const child of group.children) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue
    const material = child.material as THREE.Material | THREE.Material[]
    if (Array.isArray(material) || material.transparent) continue
    const key = [material.id, child.castShadow, child.receiveShadow].join('/')
    const batch = batches.get(key) ?? []
    batch.push(child)
    batches.set(key, batch)
  }
  for (const parts of batches.values()) {
    if (parts.length < 2) continue
    const first = parts[0]
    const merged = mergeGeometries(parts.map((part) => {
      part.updateMatrix()
      const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
      return g.applyMatrix4(part.matrix)
    }))
    // Parts whose geometries carry different attributes can't merge: leave them as they are
    if (!merged) continue
    group.remove(...parts)
    group.add(mesh(merged, first.material, 0, 0, 0, { cast: first.castShadow, receive: first.receiveShadow }))
  }
  return group
}

const windowCenter = new THREE.Vector3(1.1, 4.43, -4.98)
const windowSize = new THREE.Vector2(5.76, 2.18)

function buildWindow(skyline: THREE.Texture) {
  const frameGroup = new THREE.Group()
  frameGroup.position.copy(windowCenter)
  const frame = std('#1d2023', 0.32, 0.52)
  const view = new THREE.MeshBasicMaterial({ map: skyline })
  frameGroup.add(mesh(new THREE.PlaneGeometry(windowSize.x, windowSize.y), view, 0, 0, 0, NO_SHADOW))
  frameGroup.add(repeated(new THREE.BoxGeometry(0.075, 2.26, 0.16), frame, 4, (bar, i) => {
    bar.position.set((i - 1.5) * 1.91, 0, 0.08)
  }))
  for (const y of [-1.1, 1.1]) frameGroup.add(mesh(rbox(5.86, 0.11, 0.23), frame, 0, y, 0.1))
  frameGroup.add(mesh(rbox(6.02, 0.09, 0.4), std('#62402c', 0.46), 0, -1.2, 0.17))
  frameGroup.add(repeated(new THREE.BoxGeometry(5.82, 0.036, 0.13), frame, 4, (slat, i) => {
    slat.position.set(0, 1.02 - i * 0.095, 0.22)
    slat.rotation.x = 0.36
  }, false))
  return combineFixedParts(frameGroup)
}

/** Reflect the window in the varnish using the skyline's mipmaps, without a second scene render. */
function buildFloor(skyline: THREE.Texture) {
  const wood = woodTexture(true)
  const varnish = std('#bea898', 0.42, 0, { map: wood, bumpMap: wood, bumpScale: 0.048 })
  varnish.onBeforeCompile = (shader) => {
    shader.uniforms.uSkyline = { value: skyline }
    shader.uniforms.uWindowCenter = { value: windowCenter }
    shader.uniforms.uWindowSize = { value: windowSize }
    shader.vertexShader = 'varying vec3 vFloor;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFloor = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    )
    shader.fragmentShader = `
      varying vec3 vFloor;
      uniform sampler2D uSkyline;
      uniform vec3 uWindowCenter;
      uniform vec2 uWindowSize;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 ray = reflect(vFloor - cameraPosition, vec3(0.0, 1.0, 0.0));
      float distanceToGlass = (vFloor.z - uWindowCenter.z) / max(0.001, -ray.z);
      vec2 glass = (vFloor.xy + ray.xy * distanceToGlass - uWindowCenter.xy) / uWindowSize + 0.5;
      glass += (diffuseColor.r - 0.06) * vec2(0.18, 1.8);
      vec2 feather = smoothstep(vec2(0.0), vec2(0.07, 0.22), min(glass, 1.0 - glass));
      float panes = smoothstep(0.0, 0.16, abs(fract(3.0 * glass.x + 0.5) - 0.5));
      vec3 sky = textureLod(uSkyline, clamp(glass, 0.0, 1.0), 5.0).rgb;
      outgoingLight += sky * 0.22 * feather.x * feather.y * panes * smoothstep(-0.03, 0.0, vFloor.y);
      #include <opaque_fragment>
    `)
  }
  return mesh(rbox(10.3, 0.4, 10.3, 0.06), varnish, -0.15, -0.2, -0.15, { cast: false })
}

/** A rosette of curled leaves, each folded along its midrib. */
function buildPlant() {
  const pot = new THREE.Group()
  pot.position.set(-3.27, 0, -3.36)
  const ceramic = std('#aaa08a', 0.42)
  pot.add(mesh(new THREE.CylinderGeometry(0.47, 0.34, 0.77, 40), ceramic, 0, 0.385, 0))
  pot.add(mesh(new THREE.TorusGeometry(0.46, 0.029, 8, 40).rotateX(Math.PI / 2), ceramic, 0, 0.77, 0))
  pot.add(mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.02, 40), std('#24170e'), 0, 0.774, 0))
  const geo = new THREE.PlaneGeometry(1, 1, 4, 12)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5
    const width = Math.pow(Math.sin(Math.PI * t), 0.85) * t
    const x = pos.getX(i) * width
    pos.setXYZ(i, x, t - 0.57 * t ** 3, 0.6 * t * t + Math.abs(x) * 0.36)
  }
  geo.computeVertexNormals()
  const r = rng(37)
  const leaves = repeated(geo, std('#ffffff', 0.55, 0, { side: THREE.DoubleSide }), 32, (leaf, i) => {
    const angle = i * 2.4
    leaf.position.set(Math.sin(angle) * 0.14, 0.69, Math.cos(angle) * 0.14)
    leaf.rotation.set(-0.65 + i * 0.033, angle, (r() - 0.5) * 0.5, 'YXZ')
    leaf.scale.set(0.38 + r() * 0.29, 2.8 - i * 0.052 + r() * 0.55, 1 + r() * 0.45)
  })
  for (let i = 0; i < leaves.count; i++) leaves.setColorAt(i, new THREE.Color().setHSL(0.24 + r() * 0.12, 0.43, 0.065 + r() * 0.13))
  pot.add(leaves)
  return pot
}

export function buildRoom(kit: Kit) {
  const room = new THREE.Group()
  room.name = 'room'

  const skyline = skylineTexture()
  room.add(buildFloor(skyline), buildWindow(skyline), buildPlant())

  const grain = grainTexture()
  const wallMat = std(P.wall, 0.86, 0, { map: grain, bumpMap: grain, bumpScale: 0.003 })
  room.add(mesh(new THREE.BoxGeometry(10.3, 6.4, 0.3), wallMat, -0.15, 2.8, -5.15, { cast: false }))
  room.add(mesh(new THREE.BoxGeometry(0.3, 6.4, 10), wallMat, -5.15, 2.8, 0, { cast: false }))
  const trim = std(P.wallEdge, 0.4, 0.36)
  room.add(mesh(rbox(10.3, 0.1, 0.37), trim, -0.15, 6.02, -5.15, NO_SHADOW))
  room.add(mesh(rbox(0.37, 0.1, 10), trim, -5.15, 6.02, 0, NO_SHADOW))

  // Slatted acoustic wall behind the framed print and the collectibles.
  const oak = std('#644639', 0.55, 0, { map: grain })
  room.add(repeated(new THREE.BoxGeometry(0.09, 5.75, 0.115), oak, 27, (slat, i) => {
    slat.position.set(-4.95, 3.07, -4.28 + i * 0.151)
  }))
  room.add(repeated(new THREE.BoxGeometry(0.115, 5.75, 0.09), oak, 16, (slat, i) => {
    slat.position.set(-4.32 + i * 0.151, 3.07, -4.95)
  }))

  const edge = kit.glow.neon(P.crimson, 1.2, 1.5)
  room.add(mesh(new THREE.BoxGeometry(10.3, 0.025, 0.025), edge, -0.15, -0.12, 5.0, NO_SHADOW))
  room.add(mesh(new THREE.BoxGeometry(0.025, 0.025, 10.3), edge, 5.0, -0.12, -0.15, NO_SHADOW))
  const strip = kit.glow.neon(P.red, 2.2, 1.35)
  room.add(mesh(new THREE.BoxGeometry(9.9, 0.17, 0.11), trim, 0, 0.085, -4.945))
  room.add(mesh(new THREE.BoxGeometry(0.11, 0.17, 9.9), trim, -4.945, 0.085, 0))
  room.add(mesh(new THREE.BoxGeometry(9.9, 0.035, 0.04), strip, 0, 0.17, -4.9, NO_SHADOW))
  room.add(mesh(new THREE.BoxGeometry(0.04, 0.035, 9.9), strip, -4.9, 0.17, 0, NO_SHADOW))

  for (const x of [-4.7, 4.7]) {
    const delay = x < 0 ? 0 : 0.25
    const neon = kit.glow.neon(P.red, 2.8, delay)
    room.add(mesh(rbox(0.6, 6.15, 0.6, 0.06), trim, x, 3.075, -4.7))
    room.add(mesh(new THREE.BoxGeometry(0.025, 5.68, 0.05), neon, x + 0.3, 3.08, -4.7, NO_SHADOW))
    room.add(mesh(new THREE.BoxGeometry(0.05, 5.68, 0.025), neon, x, 3.08, -4.4, NO_SHADOW))
    for (const y of [0.22, 5.94]) room.add(mesh(rbox(0.63, 0.045, 0.63, 0.016), neon, x, y, -4.7, NO_SHADOW))
    const light = new THREE.PointLight(P.red, 9, 8, 1.8)
    light.position.set(x * 0.88, 2.7, -4.09)
    room.add(light)
    kit.glow.light(light, delay)
  }

  // Picture light over the print.
  const print = std('#fffaf3', 0.7, 0, { map: posterTexture() })
  room.add(mesh(rbox(0.12, 2.62, 2.0), trim, -4.84, 3.56, -2.26))
  const poster = mesh(new THREE.PlaneGeometry(1.83, 2.45), print, -4.775, 3.56, -2.26, { cast: false })
  poster.rotation.y = Math.PI / 2
  room.add(poster)
  room.add(mesh(rbox(0.14, 0.09, 1.36), trim, -4.62, 5.07, -2.26))
  room.add(mesh(rbox(0.09, 0.03, 1.27), kit.glow.neon(P.warm, 1.6, 0.45), -4.62, 5.02, -2.26, NO_SHADOW))
  for (const z of [-1.78, -2.74]) room.add(mesh(new THREE.BoxGeometry(0.28, 0.05, 0.04), trim, -4.77, 5.08, z))
  const lamp = new THREE.PointLight(P.warm, 3.3, 5, 1.7)
  lamp.position.set(-4.02, 4.48, -2.26)
  room.add(lamp)
  kit.glow.light(lamp, 0.45)

  const boltMat = new THREE.MeshBasicMaterial({ map: neonBoltTexture(P.ember), transparent: true, depthWrite: false })
  kit.glow.basic(boltMat, 1.4, 1.7)
  const bolt = new THREE.Mesh(new THREE.PlaneGeometry(0.57, 1.1), boltMat)
  bolt.position.set(-4.88, 3.88, -0.32)
  bolt.rotation.y = Math.PI / 2
  room.add(bolt)

  // Keep the weave in roughness. Bump gradients at alpha-cut edges can poison HDR bloom.
  const rugMat = std('#ffffff', 0.94, 0, { map: rugTexture(), roughnessMap: grain, alphaTest: 0.5 })
  const rug = mesh(new THREE.PlaneGeometry(5.0, 3.9), rugMat, 0.6, 0.012, -2.2, { cast: false })
  rug.rotation.x = -Math.PI / 2
  room.add(rug)
  const shadow = contactShadow()
  room.add(shadow(0.55, -2.65, 2.8, 2.5), shadow(-3.27, -3.36, 1.66, 1.66),
    shadow(3.55, -4.15, 1.58, 2.24), shadow(-1.7, 1.3, 4.1, 4.1), shadow(-4.25, -0.2, 2.6, 2.4))
  return combineFixedParts(room)
}

/* ------------------------------------------------------------------ desk */

export interface DeskParts {
  group: THREE.Group
  keyboard: THREE.Group
  keys: THREE.InstancedMesh
  code: ReturnType<typeof codeScreenTexture>
  codeScreen: THREE.Mesh
  game: ReturnType<typeof gameScreen>
}

export function buildDesk(kit: Kit): DeskParts {
  const desk = new THREE.Group()
  desk.name = 'desk'
  desk.position.set(0.4, 0, -4.0)

  const black = std('#222327', 0.35, 0.45)
  desk.add(mesh(rbox(4.6, 0.12, 1.7, 0.04), std('#ffe2c9', 0.39, 0, { map: woodTexture(false) }), 0, 1.49, 0))
  for (const x of [-2.05, 2.05]) {
    desk.add(mesh(new THREE.BoxGeometry(0.1, 1.43, 0.12), black, x, 0.715, 0))
    desk.add(mesh(rbox(0.14, 0.07, 1.4, 0.02), black, x, 0.035, 0))
  }
  desk.add(mesh(new THREE.BoxGeometry(4.0, 0.08, 0.08), black, 0, 1.3, -0.6))

  // RGB strip along the front edge, colours flowing
  const led = ledStripTexture()
  const ledMat = new THREE.MeshBasicMaterial({ map: led })
  kit.glow.basic(ledMat, 1.5, 1.3)
  desk.add(mesh(new THREE.BoxGeometry(4.5, 0.018, 0.02), ledMat, 0, 1.462, 0.856, NO_SHADOW))
  // Under-desk glow: a lit patch on the floor rather than another light
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 2.2),
    new THREE.MeshBasicMaterial({ map: haloTexture(), color: P.red, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  kit.glow.basic(pool.material as THREE.MeshBasicMaterial, 0.14, 1.3)
  pool.rotation.x = -Math.PI / 2
  pool.position.set(0, 0.02, 0.2)
  desk.add(pool)

  // Monitors
  const game = gameScreen()
  const monitor = (x: number, z: number, ry: number, map: THREE.Texture, glowColor: string) => {
    const m = new THREE.Group()
    m.position.set(x, 0, z)
    m.rotation.y = ry
    const W = 1.78
    const H = 1.0
    const cy = 2.44
    m.add(mesh(rbox(W + 0.08, H + 0.08, 0.06, 0.025), std('#17181b', 0.35, 0.5), 0, cy, 0))
    m.add(mesh(rbox(W * 0.5, H * 0.5, 0.12, 0.04), std('#17181b', 0.35, 0.5), 0, cy, -0.07))
    m.add(mesh(new THREE.BoxGeometry(0.09, 0.62, 0.06), std('#34363b', 0.3, 0.7), 0, 1.86, -0.12))
    m.add(mesh(rbox(0.6, 0.03, 0.34, 0.012), std('#34363b', 0.3, 0.7), 0, 1.565, -0.06))
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.92, 0.92, 0.92) }))
    screen.position.set(0, cy, 0.032)
    m.add(screen)
    // Bias lighting: a soft glow on the wall behind
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 2.0),
      new THREE.MeshBasicMaterial({ map: haloTexture(), color: glowColor, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    kit.glow.basic(halo.material as THREE.MeshBasicMaterial, 0.28, 1.0)
    halo.position.set(x, cy, -0.985)
    desk.add(halo)
    desk.add(m)
    return screen
  }
  const code = codeScreenTexture()
  const codeScreen = monitor(-0.95, -0.45, 0.22, code.texture, '#7199bf')
  monitor(1.05, -0.45, -0.22, game.texture, P.red)
  const screenLight = new THREE.PointLight('#b3d9ff', 2.6, 5, 1.8)
  screenLight.position.set(0.2, 2.45, 0.25)
  desk.add(screenLight)
  kit.glow.light(screenLight, 0.3)

  // Keyboard, turned toward the chair
  const kb = new THREE.Group()
  kb.name = 'keyboard'
  kb.position.set(0.37, 1.55, 0.47)
  kb.rotation.y = -0.4
  kb.add(mesh(rbox(1.05, 0.045, 0.34, 0.015), std('#121315', 0.4, 0.3), 0, 0.022, 0))
  const keys = repeated(rbox(0.06, 0.029, 0.051, 0.006), std('#ddd6cc', 0.53), 69, (key, i) => {
    const col = i % 15
    const row = Math.floor(i / 15)
    const space = i === 64
    key.scale.x = space ? 7.6 : 1
    key.position.set(((space ? 7 : row === 4 && col > 4 ? col + 6 : col) - 7) * 0.067, 0.06, (row - 2) * 0.063)
  }, false)
  for (let i = 0; i < keys.count; i++) {
    keys.setColorAt(i, new THREE.Color(i === 0 || i === 44 ? P.red : i < 15 || i >= 60 ? '#393639' : '#76777c'))
  }
  kb.add(keys)
  desk.add(kb)

  const mouse = mesh(new THREE.SphereGeometry(1, 16, 12), std('#27282a', 0.3, 0.4), 1.15, 1.575, 0.35)
  mouse.scale.set(0.07, 0.035, 0.11)
  desk.add(mouse)

  desk.add(buildFightStick(kit, -1.55, 0.32, 0.28))

  // Near-field speakers with recessed drivers, rubber surrounds and metal cones.
  const cone = std('#86827d', 0.29, 0.74)
  for (const side of [-1, 1]) {
    const x = side * 2.055
    desk.add(mesh(rbox(0.33, 0.58, 0.32), black, x, 1.84, 0.03))
    for (const [y, r] of [[1.76, 0.106], [2, 0.047]]) {
      desk.add(mesh(new THREE.TorusGeometry(r, 0.015, 6, 28), cone, x, y, 0.192, NO_SHADOW))
      desk.add(mesh(new THREE.SphereGeometry(r * 0.43, 16, 10), cone, x, y, 0.195, NO_SHADOW))
    }
    const cable = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 1.63, -0.12), new THREE.Vector3(x, 1.56, -0.59),
      new THREE.Vector3(side * 1.4, 1.56, -0.73), new THREE.Vector3(side, 1.88, -0.55),
    ])
    desk.add(mesh(new THREE.TubeGeometry(cable, 16, 0.014, 6), black, 0, 0, 0, NO_SHADOW))
  }
  const cup = new THREE.LatheGeometry([
    [0, 0], [0.093, 0], [0.106, 0.016], [0.113, 0.24], [0.104, 0.24], [0.098, 0.2], [0, 0.2],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 32)
  const glaze = std(P.maroon, 0.21)
  desk.add(mesh(cup, glaze, -0.55, 1.55, 0.55))
  desk.add(mesh(new THREE.TorusGeometry(0.072, 0.017, 8, 24), glaze, -0.665, 1.67, 0.55))
  desk.add(mesh(new THREE.CircleGeometry(0.099, 32).rotateX(-Math.PI / 2), std('#211007', 0.16), -0.55, 1.763, 0.55, NO_SHADOW))

  kit.tick.push((_t, dt) => {
    led.offset.x -= dt * 0.12
  })
  return { group: combineFixedParts(desk), keyboard: kb, keys, code, codeScreen, game }
}

let halo: THREE.Texture | null = null
function haloTexture() {
  if (halo) return halo
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,0.8)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  halo = new THREE.CanvasTexture(c)
  return halo
}

/** An arcade fight stick: ball-top lever and eight buttons. */
function buildFightStick(kit: Kit, x: number, z: number, ry: number) {
  const s = new THREE.Group()
  s.position.set(x, 1.55, z)
  s.rotation.y = ry
  s.add(mesh(rbox(0.82, 0.11, 0.44, 0.03), std('#261817', 0.45, 0.2), 0, 0.055, 0))
  s.add(mesh(new THREE.BoxGeometry(0.78, 0.004, 0.4), std(P.crimson, 0.5), 0, 0.112, 0, NO_SHADOW))
  s.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13), std('#d6d2c9', 0.3, 0.8), -0.24, 0.17, 0.02))
  s.add(mesh(new THREE.SphereGeometry(0.052, 20, 14), std(P.red, 0.25, 0.1, { emissive: P.red, emissiveIntensity: 0.25 }), -0.24, 0.25, 0.02))
  const colors = [P.red, P.ember, P.warm, P.yellow].map((color, i) => {
    const m = std(color, 0.35, 0, { emissive: color })
    kit.glow.emissive(m, 0.65, 1.6 + i * 0.05)
    return m
  })
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      s.add(mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 16), colors[col], -0.04 + col * 0.11, 0.125, -0.07 + row * 0.13 - col * 0.012))
    }
  }
  return combineFixedParts(s)
}

/* ------------------------------------------------------------------ PC tower */

export function buildPC(kit: Kit) {
  const pc = new THREE.Group()
  pc.name = 'pc'
  pc.position.set(3.55, 0, -4.15)
  pc.scale.setScalar(1.18)

  const steel = std('#343a40', 0.38, 0.63)
  const black = std('#131417', 0.52)
  const led = kit.glow.neon(P.red, 2.4, 1.4)
  // Leave the side open behind the glass so the components have real depth.
  pc.add(mesh(rbox(0.62, 0.23, 1.15), steel, 0, 0.155, 0))
  pc.add(mesh(rbox(0.62, 0.07, 1.15), steel, 0, 1.365, 0))
  for (const z of [-0.53, 0.53]) {
    pc.add(mesh(rbox(0.62, 1.14, 0.09), black, 0, 0.8, z))
    pc.add(mesh(rbox(0.55, 0.06, 0.12), black, 0, 0.03, z * 0.85))
  }
  pc.add(mesh(new THREE.BoxGeometry(0.11, 1.1, 1.04), black, -0.245, 0.8, 0))
  const glass = std('#6d8793', 0.14, 0.3, { transparent: true, opacity: 0.19, depthWrite: false })
  pc.add(mesh(new THREE.PlaneGeometry(1.0, 1.1).rotateY(Math.PI / 2), glass, 0.313, 0.8, 0, NO_SHADOW))
  pc.add(mesh(rbox(0.49, 0.14, 0.87, 0.02), steel, 0.04, 0.51, -0.08))
  pc.add(mesh(new THREE.BoxGeometry(0.012, 0.024, 0.68), led, 0.287, 0.53, -0.12, NO_SHADOW))
  for (const z of [0.17, 0.25, 0.33]) {
    pc.add(mesh(new THREE.BoxGeometry(0.18, 0.44, 0.04), steel, -0.095, 0.91, z))
    pc.add(mesh(new THREE.BoxGeometry(0.02, 0.44, 0.04), led, 0.005, 0.91, z, NO_SHADOW))
  }
  pc.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.19, 32).rotateZ(Math.PI / 2), steel, -0.1, 0.94, -0.16))
  pc.add(mesh(new THREE.TorusGeometry(0.15, 0.023, 8, 36).rotateY(Math.PI / 2), led, 0.01, 0.94, -0.16, NO_SHADOW))
  pc.add(repeated(new THREE.BoxGeometry(0.43, 0.012, 0.021), black, 16, (vent, i) => {
    vent.position.set(0, 1.4, i * 0.054 - 0.45)
  }, false))

  const blades: THREE.Object3D[] = []
  const blade = new THREE.SphereGeometry(1, 8, 5).scale(0.031, 0.064, 0.009).translate(0, 0.087, 0)
  for (let i = 0; i < 3; i++) {
    const y = 0.33 + i * 0.38
    pc.add(mesh(new THREE.TorusGeometry(0.16, 0.016, 8, 40), led, 0, y, 0.59, NO_SHADOW))
    pc.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 20).rotateX(Math.PI / 2), steel, 0, y, 0.6, NO_SHADOW))
    const fan = repeated(blade, steel, 7, (vane, k) => vane.rotation.set(0, 0.53, k * Math.PI * 2 / 7, 'ZXY'), false)
    fan.position.set(0, y, 0.6)
    pc.add(fan)
    blades.push(fan)
  }
  kit.tick.push((_t, dt) => {
    for (const fan of blades) fan.rotation.z -= dt * 5.6
  })
  return combineFixedParts(pc)
}

/* ------------------------------------------------------------------ chair */

export function buildChair(kit: Kit) {
  const base = new THREE.Group()
  base.name = 'chair'
  base.position.set(0.43, 0, -2.75)
  const metal = std('#454749', 0.3, 0.72)
  const rubber = std('#121315', 0.77)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const leg = mesh(rbox(0.085, 0.065, 0.5, 0.025), metal, Math.sin(a) * 0.25, 0.12, Math.cos(a) * 0.25)
    leg.rotation.y = a
    base.add(leg)
    const wheel = new THREE.CylinderGeometry(0.073, 0.073, 0.087, 20).rotateZ(Math.PI / 2).rotateY(a)
    base.add(mesh(wheel, rubber, Math.sin(a) * 0.5, 0.073, Math.cos(a) * 0.5))
  }
  base.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.84, 12), metal, 0, 0.53, 0))

  base.add(mesh(new THREE.CylinderGeometry(0.089, 0.105, 0.38, 20), rubber, 0, 0.29, 0))
  combineFixedParts(base)
  const top = new THREE.Group()
  top.position.y = 0.95
  base.add(top)
  const blackMat = std('#28282b', 0.52, 0.04, { roughnessMap: grainTexture(128) })
  const redMat = std(P.crimson, 0.55)
  top.add(mesh(rbox(0.95, 0.16, 0.85, 0.06), blackMat, 0, 0.08, 0))
  for (const s of [-1, 1]) top.add(mesh(rbox(0.13, 0.12, 0.8, 0.04), redMat, s * 0.42, 0.17, 0))
  const back = new THREE.Group()
  back.position.set(0, 0.16, -0.45)
  back.rotation.x = -0.1
  top.add(back)
  // A curved shell with side bolsters and a separate head cushion.
  const shell = new RoundedBoxGeometry(0.9, 1.16, 0.18, 5, 0.084)
  const positions = shell.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const y = positions.getY(i)
    positions.setX(i, x * (1 - Math.max(0, y) * 0.5))
    positions.setZ(i, positions.getZ(i) + 0.55 * x * x - 0.14 * y * y)
  }
  shell.computeVertexNormals()
  back.add(mesh(shell, blackMat, 0, 0.6, 0))
  back.add(mesh(rbox(0.61, 0.28, 0.19, 0.09), blackMat, 0, 1.15, 0.01))
  for (const s of [-1, 1]) back.add(mesh(rbox(0.13, 0.93, 0.2, 0.06), redMat, s * 0.396, 0.5, 0.085))
  back.add(mesh(rbox(0.5, 0.16, 0.1, 0.04), redMat, 0, 0.82, 0.09))
  back.add(mesh(new THREE.BoxGeometry(0.22, 0.028, 0.015), kit.glow.neon(P.red, 1.55, 1.2), 0, 1.15, -0.09, NO_SHADOW))
  for (const s of [-1, 1]) {
    top.add(mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), metal, s * 0.53, 0.27, -0.1))
    top.add(mesh(rbox(0.09, 0.05, 0.4, 0.02), blackMat, s * 0.53, 0.43, -0.05))
  }
  combineFixedParts(back)
  combineFixedParts(top)
  return { base, top }
}

/* ------------------------------------------------------------------ arcade cabinet */

export function buildCabinet(kit: Kit) {
  const cab = new THREE.Group()
  cab.name = 'cabinet'
  cab.position.set(-4.78, 0, -0.32)
  cab.scale.setScalar(1.21)
  cab.rotation.y = Math.PI / 2 - 0.16

  // Side profile in (depth, height); extruded for the two side panels
  const profile: [number, number][] = [
    [0, 0], [0.9, 0], [0.9, 1.0], [1.2, 1.1], [1.2, 1.22], [0.95, 1.3],
    [0.78, 1.98], [0.92, 2.05], [0.92, 2.42], [0, 2.42],
  ]
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)))
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false })
  sideGeo.rotateY(-Math.PI / 2)
  const sideMat = std('#561416', 0.5, 0.1)
  // After the rotation the extrusion runs along -x, so a panel spans [x - 0.07, x]
  for (const x of [-0.46, 0.53]) cab.add(mesh(sideGeo, sideMat, x, 0, 0))
  // Neon edging along each side panel's front
  const trim = kit.glow.neon(P.red, 1.6, 1.9)
  for (const s of [-1, 1]) {
    const x = s * 0.53
    for (let i = 1; i < profile.length - 1; i++) {
      const [z0, y0] = profile[i]
      const [z1, y1] = profile[i + 1]
      const len = Math.hypot(z1 - z0, y1 - y0)
      if (len < 0.01) continue
      const seg = mesh(new THREE.BoxGeometry(0.02, len, 0.025), trim, x, (y0 + y1) / 2, (z0 + z1) / 2, NO_SHADOW)
      seg.rotation.x = Math.atan2(z1 - z0, y1 - y0)
      cab.add(seg)
    }
  }
  const body = std('#212226', 0.55)
  cab.add(mesh(new THREE.BoxGeometry(0.92, 1.0, 0.9), body, 0, 0.5, 0.45))
  cab.add(mesh(new THREE.BoxGeometry(0.92, 2.42, 0.76), body, 0, 1.21, 0.38))
  const deck = mesh(new THREE.BoxGeometry(0.92, 0.2, 0.32), std('#321514', 0.5), 0, 1.13, 1.04)
  cab.add(deck)
  cab.add(mesh(new THREE.BoxGeometry(0.92, 0.37, 0.92), body, 0, 2.235, 0.46))

  // Screen on the sloped face
  const screenTex = arcadeScreen()
  const tilt = Math.atan2(0.17, 0.68)
  const bezel = mesh(new THREE.PlaneGeometry(0.92, 0.72), std('#060606', 0.4), 0, 1.64, 0.862, NO_SHADOW)
  bezel.rotation.x = -tilt
  cab.add(bezel)
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.56), new THREE.MeshBasicMaterial({ map: screenTex.texture }))
  scr.position.set(0, 1.64, 0.872)
  scr.rotation.x = -tilt
  cab.add(scr)

  // Marquee
  const mq = new THREE.MeshBasicMaterial({ map: neonTextTexture('ARCADE', P.warm, 512, 160, 110), transparent: true })
  kit.glow.basic(mq, 1.2, 2.0)
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.3), mq)
  marquee.position.set(0, 2.235, 0.925)
  cab.add(marquee)

  // Controls: two sticks and buttons on the deck
  for (const px of [-0.22, 0.22]) {
    cab.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1), std('#ccc', 0.3, 0.8), px - 0.09, 1.28, 1.05))
    cab.add(mesh(new THREE.SphereGeometry(0.04, 14, 10), std(px < 0 ? P.red : P.ember, 0.3), px - 0.09, 1.34, 1.05))
    for (let k = 0; k < 3; k++) {
      const m = std([P.red, P.yellow, P.cyan][k], 0.4, 0, { emissive: [P.red, P.yellow, P.cyan][k] })
      kit.glow.emissive(m, 0.8, 2.0)
      cab.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), m, px + 0.02 + k * 0.06, 1.245, 1.08 - k * 0.015))
    }
  }
  // Recessed coin door with a pair of illuminated slots.
  cab.add(mesh(rbox(0.5, 0.55, 0.05), body, 0, 0.58, 0.91))
  for (const x of [-0.11, 0.11]) {
    cab.add(mesh(rbox(0.12, 0.18, 0.035), sideMat, x, 0.68, 0.946))
    cab.add(mesh(new THREE.BoxGeometry(0.066, 0.025, 0.012), trim, x, 0.708, 0.97, NO_SHADOW))
  }
  kit.tick.push((t) => screenTex.update(t))
  return combineFixedParts(cab)
}

/* ------------------------------------------------------------------ shelf: orbs & trophy */

export function buildShelf(kit: Kit) {
  const shelf = new THREE.Group()
  shelf.name = 'shelf'
  shelf.position.set(-3.15, 3.35, -4.55)
  shelf.scale.setScalar(1.22)
  shelf.add(mesh(rbox(1.9, 0.08, 0.5, 0.02), std('#45281b', 0.5), 0, 0, 0))
  shelf.add(mesh(new THREE.BoxGeometry(1.8, 0.02, 0.02), kit.glow.neon(P.ember, 1.25, 1.1), 0, -0.045, 0.24, NO_SHADOW))

  // Glass dome with three glowing orange orbs
  shelf.add(mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 32), std('#211f1e', 0.4, 0.3), -0.45, 0.07, 0))
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#ebf7ff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }),
  )
  dome.position.set(-0.45, 0.1, 0)
  shelf.add(dome)
  const orbMat = std(P.orange, 0.2, 0, { emissive: P.orange })
  kit.glow.emissive(orbMat, 0.68, 1.15)
  const orbs = [-0.12, 0, 0.12].map((dx, i) => {
    const o = mesh(new THREE.SphereGeometry(0.075, 20, 14), orbMat, -0.45 + dx, 0.2 + (i % 2) * 0.08, (i - 1) * 0.05, NO_SHADOW)
    shelf.add(o)
    return o
  })
  // Trophy
  const gold = std('#ffcb45', 0.25, 0.85)
  shelf.add(mesh(new THREE.BoxGeometry(0.2, 0.07, 0.2), std('#41362d', 0.4), 0.2, 0.075, 0))
  shelf.add(mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.14, 12), gold, 0.2, 0.18, 0))
  const cup = new THREE.LatheGeometry(
    [[0.0, 0], [0.05, 0.01], [0.1, 0.08], [0.12, 0.2], [0.11, 0.21]].map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  )
  shelf.add(mesh(cup, std('#ffcb45', 0.25, 0.85, { side: THREE.DoubleSide }), 0.2, 0.25, 0))

  // A stack of comics
  ;[P.red, P.yellow, P.ember, '#497390'].forEach((col, i) => {
    const b = mesh(new THREE.BoxGeometry(0.08, 0.36 - i * 0.02, 0.3), std(col, 0.7), 0.52 + i * 0.085, 0.04 + (0.36 - i * 0.02) / 2, 0)
    if (i === 3) b.rotation.z = -0.22
    shelf.add(b)
  })

  kit.tick.push((t) => {
    orbs.forEach((o, i) => (o.position.y = 0.2 + (i % 2) * 0.08 + Math.sin(t * 1.6 + i * 2) * 0.03))
  })
  return shelf
}

