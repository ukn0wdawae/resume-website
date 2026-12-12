// The room and everything in it, built from primitives. Coordinates: the floor is x,z in [-5, 5],
// the back wall is at z = -5 and the left wall at x = -5; the open sides face the camera.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Sparks } from './fx'
import {
  arcadeScreen,
  codeScreenTexture,
  floorTexture,
  gameScreen,
  keyboardTexture,
  ledStripTexture,
  neonBoltTexture,
  neonTextTexture,
  posterTexture,
  rugTexture,
} from './textures'
import { GlowRegistry, P, mesh, std } from './util'

export type Tick = (t: number, dt: number) => void

export interface Kit {
  glow: GlowRegistry
  tick: Tick[]
  sparks: Sparks
}

const rbox = (w: number, h: number, d: number, r = 0.04) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))

const NO_SHADOW = { cast: false, receive: false }

/* ------------------------------------------------------------------ room */

export function buildRoom(kit: Kit) {
  const room = new THREE.Group()
  room.name = 'room'

  const floor = mesh(rbox(10.3, 0.4, 10.3, 0.06), std('#ffffff', 0.82, 0, { map: floorTexture() }), -0.15, -0.2, -0.15, { cast: false, receive: true })
  room.add(floor)

  const wallMat = std(P.wall, 0.9)
  room.add(mesh(new THREE.BoxGeometry(10.3, 6.4, 0.3), wallMat, -0.15, 2.8, -5.15, { cast: false, receive: true }))
  room.add(mesh(new THREE.BoxGeometry(0.3, 6.4, 10), wallMat, -5.15, 2.8, 0, { cast: false, receive: true }))
  // Lighter caps catch the light along the top of the walls
  const capMat = std(P.wallEdge, 0.7)
  room.add(mesh(new THREE.BoxGeometry(10.3, 0.04, 0.3), capMat, -0.15, 6.02, -5.15, NO_SHADOW))
  room.add(mesh(new THREE.BoxGeometry(0.3, 0.04, 10), capMat, -5.15, 6.02, 0, NO_SHADOW))

  // Neon along the open floor edges and the skirting
  const edge = kit.glow.neon(P.red, 2.6, 1.5)
  room.add(mesh(new THREE.BoxGeometry(10.3, 0.05, 0.05), edge, -0.15, -0.01, 5.0, NO_SHADOW))
  room.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 10.3), edge, 5.0, -0.01, -0.15, NO_SHADOW))
  const skirtA = kit.glow.neon(P.magenta, 2.2, 1.35)
  const skirtB = kit.glow.neon(P.purple, 2.6, 1.4)
  room.add(mesh(new THREE.BoxGeometry(9.9, 0.04, 0.04), skirtA, 0, 0.1, -4.98, NO_SHADOW))
  room.add(mesh(new THREE.BoxGeometry(0.04, 0.04, 9.9), skirtB, -4.98, 0.1, 0, NO_SHADOW))

  // Neon columns framing the room
  const pillar = (x: number, z: number, color: string, delay: number, lightAt: [number, number]) => {
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    g.add(mesh(rbox(0.6, 6.2, 0.6, 0.05), std('#160a27', 0.6, 0.25), 0, 3.1, 0))
    const neon = kit.glow.neon(color, 3.4, delay)
    const strips: [number, number, boolean][] = [
      [0.302, 0, true],
      [-0.302, 0, true],
      [0, 0.302, false],
      [0, -0.302, false],
    ]
    for (const [dx, dz, onX] of strips) {
      g.add(mesh(new THREE.BoxGeometry(onX ? 0.02 : 0.09, 5.5, onX ? 0.09 : 0.02), neon, dx, 3.15, dz, NO_SHADOW))
    }
    for (const y of [0.32, 5.95]) g.add(mesh(new THREE.BoxGeometry(0.64, 0.07, 0.64), neon, 0, y, 0, NO_SHADOW))
    const light = new THREE.PointLight(color, 24, 12, 1.5)
    light.position.set(lightAt[0], 3.2, lightAt[1])
    g.add(light)
    kit.glow.light(light, delay)
    room.add(g)
  }
  pillar(-4.7, -4.7, P.purple, 0, [0.7, 0.7])
  pillar(4.7, -4.7, P.red, 0.25, [-0.6, 0.7])

  // Wall-mounted neon tubes flanking the poster
  const tube = kit.glow.neon(P.magenta, 1.6, 0.45)
  for (const z of [-3.05, -0.75]) {
    room.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.6, 10), tube, -4.95, 3.2, z, NO_SHADOW))
    for (const y of [0.9, 5.5]) room.add(mesh(new THREE.BoxGeometry(0.08, 0.06, 0.12), std('#1a1024', 0.4, 0.6), -4.96, y, z, NO_SHADOW))
  }
  const tubeLight = new THREE.PointLight(P.magenta, 4, 8, 1.6)
  tubeLight.position.set(-3.4, 2.4, -1.9)
  room.add(tubeLight)
  kit.glow.light(tubeLight, 0.45)

  // "GAME ON" sign above the monitors
  const signMat = new THREE.MeshBasicMaterial({ map: neonTextTexture('GAME ON', P.magenta), transparent: true, depthWrite: false })
  kit.glow.basic(signMat, 1.2, 1.0)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), signMat)
  sign.position.set(0.5, 4.55, -4.98)
  room.add(sign)

  // Lightning bolt on the left wall
  const boltMat = new THREE.MeshBasicMaterial({ map: neonBoltTexture(P.yellow), transparent: true, depthWrite: false })
  kit.glow.basic(boltMat, 1.8, 1.7)
  const bolt = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.5), boltMat)
  bolt.position.set(-4.98, 4.1, 3.3)
  bolt.rotation.y = Math.PI / 2
  room.add(bolt)

  // Poster on the left wall
  const posterMap = posterTexture()
  room.add(mesh(rbox(0.06, 2.32, 1.76, 0.02), std('#0b0710', 0.5), -4.97, 3.55, -1.9, NO_SHADOW))
  const poster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 2.16),
    std('#ffffff', 0.7, 0, { map: posterMap, emissive: '#ffffff', emissiveMap: posterMap, emissiveIntensity: 0.4 }),
  )
  poster.position.set(-4.93, 3.55, -1.9)
  poster.rotation.y = Math.PI / 2
  room.add(poster)

  // Rug under the chair
  const rugMap = rugTexture()
  const rugMat = std('#ffffff', 0.9, 0, { map: rugMap, emissive: '#ffffff', emissiveMap: rugMap, transparent: true, alphaTest: 0.4 })
  kit.glow.emissive(rugMat, 1.1, 1.2)
  const rug = mesh(new THREE.PlaneGeometry(5.0, 3.9), rugMat, 0.6, 0.012, -2.2, { cast: false, receive: true })
  rug.rotation.x = -Math.PI / 2
  room.add(rug)

  return room
}

/* ------------------------------------------------------------------ desk */

export interface DeskParts {
  group: THREE.Group
  /** The big monitor running the game, for the intro shot */
  gameScreen: THREE.Mesh
  game: ReturnType<typeof gameScreen>
}

export function buildDesk(kit: Kit): DeskParts {
  const desk = new THREE.Group()
  desk.name = 'desk'
  desk.position.set(0.4, 0, -4.0)

  const black = std('#0e0b14', 0.35, 0.45)
  desk.add(mesh(rbox(4.6, 0.12, 1.7, 0.04), black, 0, 1.49, 0))
  for (const x of [-2.05, 2.05]) {
    desk.add(mesh(new THREE.BoxGeometry(0.1, 1.43, 0.12), black, x, 0.715, 0))
    desk.add(mesh(rbox(0.14, 0.07, 1.4, 0.02), black, x, 0.035, 0))
  }
  desk.add(mesh(new THREE.BoxGeometry(4.0, 0.08, 0.08), black, 0, 1.3, -0.6))

  // RGB strip along the front edge, colours flowing
  const led = ledStripTexture()
  const ledMat = new THREE.MeshBasicMaterial({ map: led })
  kit.glow.basic(ledMat, 2.6, 1.3)
  desk.add(mesh(new THREE.BoxGeometry(4.5, 0.035, 0.02), ledMat, 0, 1.462, 0.856, NO_SHADOW))
  // Under-desk glow: a lit patch on the floor rather than another light
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 2.2),
    new THREE.MeshBasicMaterial({ map: haloTexture(), color: P.magenta, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  kit.glow.basic(pool.material as THREE.MeshBasicMaterial, 0.6, 1.3)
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
    m.add(mesh(rbox(W + 0.08, H + 0.08, 0.06, 0.025), std('#121017', 0.35, 0.5), 0, cy, 0))
    m.add(mesh(rbox(W * 0.5, H * 0.5, 0.12, 0.04), std('#121017', 0.35, 0.5), 0, cy, -0.07))
    m.add(mesh(new THREE.BoxGeometry(0.09, 0.62, 0.06), std('#1b1722', 0.3, 0.7), 0, 1.86, -0.12))
    m.add(mesh(rbox(0.6, 0.03, 0.34, 0.012), std('#1b1722', 0.3, 0.7), 0, 1.565, -0.06))
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.92, 0.92, 0.92) }))
    screen.position.set(0, cy, 0.032)
    m.add(screen)
    // Bias lighting: a soft glow on the wall behind
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 2.0),
      new THREE.MeshBasicMaterial({ map: haloTexture(), color: glowColor, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    kit.glow.basic(halo.material as THREE.MeshBasicMaterial, 1.4, 1.0)
    halo.position.set(0, cy, -0.4)
    m.add(halo)
    desk.add(m)
    return screen
  }
  monitor(-0.95, -0.45, 0.22, codeScreenTexture(), P.purple)
  const gameMesh = monitor(1.05, -0.45, -0.22, game.texture, P.magenta)
  const screenLight = new THREE.PointLight('#8fb4ff', 6, 6, 1.7)
  screenLight.position.set(0.2, 2.4, 0.7)
  desk.add(screenLight)

  // Keyboard, turned toward the chair
  const kb = new THREE.Group()
  kb.position.set(0.35, 1.55, 0.5)
  kb.rotation.y = -0.4
  kb.add(mesh(rbox(1.05, 0.045, 0.34, 0.015), std('#0b0a10', 0.4, 0.3), 0, 0.022, 0))
  const keysMat = new THREE.MeshBasicMaterial({ map: keyboardTexture() })
  kit.glow.basic(keysMat, 1.5, 1.4)
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.31), keysMat)
  keys.rotation.x = -Math.PI / 2
  keys.position.y = 0.046
  kb.add(keys)
  desk.add(kb)

  const mouse = mesh(new THREE.SphereGeometry(1, 16, 12), std('#0e0c14', 0.3, 0.4), 1.15, 1.575, 0.35)
  mouse.scale.set(0.07, 0.035, 0.11)
  desk.add(mouse)

  desk.add(buildFightStick(kit, -1.55, 0.32, 0.28))

  // Energy drink can, because of course
  const can = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 16), std(P.purple, 0.3, 0.7), -0.55, 1.67, 0.55)
  desk.add(can)

  kit.tick.push((_t, dt) => {
    led.offset.x -= dt * 0.12
  })
  return { group: desk, gameScreen: gameMesh, game }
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
  s.add(mesh(rbox(0.82, 0.11, 0.44, 0.03), std('#1a0e2a', 0.45, 0.2), 0, 0.055, 0))
  s.add(mesh(new THREE.BoxGeometry(0.78, 0.004, 0.4), std(P.crimson, 0.5), 0, 0.112, 0, NO_SHADOW))
  s.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13), std('#c9c4d6', 0.3, 0.8), -0.24, 0.17, 0.02))
  s.add(mesh(new THREE.SphereGeometry(0.052, 20, 14), std(P.red, 0.25, 0.1, { emissive: P.red, emissiveIntensity: 0.25 }), -0.24, 0.25, 0.02))
  const colors = [P.magenta, P.purple, P.red, P.yellow]
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const m = std(colors[col], 0.35, 0, { emissive: colors[col] })
      kit.glow.emissive(m, 0.9, 1.6 + col * 0.05)
      s.add(mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 16), m, -0.04 + col * 0.11, 0.125, -0.07 + row * 0.13 - col * 0.012))
    }
  }
  return s
}

/* ------------------------------------------------------------------ PC tower */

export function buildPC(kit: Kit) {
  const pc = new THREE.Group()
  pc.name = 'pc'
  pc.position.set(3.55, 0, -4.15)
  pc.add(mesh(rbox(0.62, 1.38, 1.15, 0.04), std('#0b0910', 0.35, 0.5), 0, 0.69, 0))
  // Tinted glass side facing the room
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.2), std('#2a1450', 0.1, 0.2, { transparent: true, opacity: 0.55 }))
  glass.position.set(0.313, 0.69, 0)
  glass.rotation.y = Math.PI / 2
  pc.add(glass)
  const inner = kit.glow.neon(P.purple, 2.2, 1.75)
  pc.add(mesh(new THREE.BoxGeometry(0.02, 1.05, 0.03), inner, 0.25, 0.69, -0.5, NO_SHADOW))
  const gpu = kit.glow.neon(P.red, 2.2, 1.8)
  pc.add(mesh(new THREE.BoxGeometry(0.02, 0.03, 0.8), gpu, 0.25, 0.5, 0.0, NO_SHADOW))
  // Front fans
  const fanColors = [P.magenta, P.red, P.purple]
  const blades: THREE.Object3D[] = []
  fanColors.forEach((col, i) => {
    const y = 0.33 + i * 0.36
    const ring = mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 32), kit.glow.neon(col, 3, 1.75 + i * 0.08), 0, y, 0.585, NO_SHADOW)
    pc.add(ring)
    const b = new THREE.Group()
    b.position.set(0, y, 0.58)
    for (let k = 0; k < 3; k++) {
      const blade = mesh(new THREE.BoxGeometry(0.05, 0.22, 0.01), std('#1d1828', 0.4), 0, 0, 0, NO_SHADOW)
      blade.rotation.z = (k * Math.PI * 2) / 3
      b.add(blade)
    }
    pc.add(b)
    blades.push(b)
  })
  kit.tick.push((_t, dt) => {
    for (const b of blades) b.rotation.z -= dt * 9
  })
  return pc
}

/* ------------------------------------------------------------------ chair */

export function buildChair(kit: Kit) {
  const base = new THREE.Group()
  base.name = 'chair'
  base.position.set(0.55, 0, -2.7)
  const metal = std('#16131c', 0.3, 0.7)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const leg = mesh(new THREE.BoxGeometry(0.08, 0.05, 0.5), metal, Math.sin(a) * 0.25, 0.12, Math.cos(a) * 0.25)
    leg.rotation.y = a
    base.add(leg)
    base.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), std('#0a0a0e', 0.5), Math.sin(a) * 0.5, 0.05, Math.cos(a) * 0.5))
  }
  base.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.84, 12), metal, 0, 0.53, 0))

  const top = new THREE.Group()
  top.position.y = 0.95
  base.add(top)
  const blackMat = std('#141018', 0.7)
  const redMat = std(P.crimson, 0.55)
  top.add(mesh(rbox(0.95, 0.16, 0.85, 0.06), blackMat, 0, 0.08, 0))
  for (const s of [-1, 1]) top.add(mesh(rbox(0.13, 0.12, 0.8, 0.04), redMat, s * 0.42, 0.17, 0))
  const back = new THREE.Group()
  back.position.set(0, 0.16, -0.45)
  back.rotation.x = -0.1
  top.add(back)
  back.add(mesh(rbox(0.86, 0.95, 0.15, 0.06), blackMat, 0, 0.5, 0))
  for (const s of [-1, 1]) back.add(mesh(rbox(0.14, 0.9, 0.2, 0.05), redMat, s * 0.4, 0.5, 0))
  back.add(mesh(rbox(0.5, 0.16, 0.1, 0.04), redMat, 0, 0.82, 0.09))
  back.add(mesh(new THREE.BoxGeometry(0.05, 0.72, 0.01), kit.glow.neon(P.magenta, 2.6, 1.2), 0, 0.5, -0.08, NO_SHADOW))
  for (const s of [-1, 1]) {
    top.add(mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), metal, s * 0.53, 0.27, -0.1))
    top.add(mesh(rbox(0.09, 0.05, 0.4, 0.02), blackMat, s * 0.53, 0.43, -0.05))
  }
  return { base, top }
}

/* ------------------------------------------------------------------ arcade cabinet */

export function buildCabinet(kit: Kit) {
  const cab = new THREE.Group()
  cab.name = 'cabinet'
  cab.position.set(-4.95, 0, 1.4)
  cab.rotation.y = Math.PI / 2

  // Side profile in (depth, height); extruded for the two side panels
  const profile: [number, number][] = [
    [0, 0], [0.9, 0], [0.9, 1.0], [1.2, 1.1], [1.2, 1.22], [0.95, 1.3],
    [0.78, 1.98], [0.92, 2.05], [0.92, 2.42], [0, 2.42],
  ]
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)))
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false })
  sideGeo.rotateY(-Math.PI / 2)
  const sideMat = std('#2a0f45', 0.5, 0.1)
  // After the rotation the extrusion runs along -x, so a panel spans [x - 0.07, x]
  for (const x of [-0.46, 0.53]) cab.add(mesh(sideGeo, sideMat, x, 0, 0))
  // Neon edging along each side panel's front
  const trim = kit.glow.neon(P.magenta, 2.6, 1.9)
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
  const body = std('#140a22', 0.55)
  cab.add(mesh(new THREE.BoxGeometry(0.92, 1.0, 0.9), body, 0, 0.5, 0.45))
  cab.add(mesh(new THREE.BoxGeometry(0.92, 2.42, 0.76), body, 0, 1.21, 0.38))
  const deck = mesh(new THREE.BoxGeometry(0.92, 0.2, 0.32), std('#1d0d30', 0.5), 0, 1.13, 1.04)
  cab.add(deck)
  cab.add(mesh(new THREE.BoxGeometry(0.92, 0.37, 0.92), body, 0, 2.235, 0.46))

  // Screen on the sloped face
  const screenTex = arcadeScreen()
  const tilt = Math.atan2(0.17, 0.68)
  const bezel = mesh(new THREE.PlaneGeometry(0.92, 0.72), std('#05030a', 0.4), 0, 1.64, 0.862, NO_SHADOW)
  bezel.rotation.x = -tilt
  cab.add(bezel)
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.56), new THREE.MeshBasicMaterial({ map: screenTex.texture }))
  scr.position.set(0, 1.64, 0.872)
  scr.rotation.x = -tilt
  cab.add(scr)

  // Marquee
  const mq = new THREE.MeshBasicMaterial({ map: neonTextTexture('ARCADE', P.cyan, 512, 160, 110), transparent: true })
  kit.glow.basic(mq, 1.8, 2.0)
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.3), mq)
  marquee.position.set(0, 2.235, 0.925)
  cab.add(marquee)

  // Controls: two sticks and buttons on the deck
  for (const px of [-0.22, 0.22]) {
    cab.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1), std('#ccc', 0.3, 0.8), px - 0.09, 1.28, 1.05))
    cab.add(mesh(new THREE.SphereGeometry(0.04, 14, 10), std(px < 0 ? P.red : P.purple, 0.3), px - 0.09, 1.34, 1.05))
    for (let k = 0; k < 3; k++) {
      const m = std([P.magenta, P.yellow, P.cyan][k], 0.4, 0, { emissive: [P.magenta, P.yellow, P.cyan][k] })
      kit.glow.emissive(m, 0.8, 2.0)
      cab.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12), m, px + 0.02 + k * 0.06, 1.245, 1.08 - k * 0.015))
    }
  }
  kit.tick.push((t) => screenTex.update(t))
  return cab
}

/* ------------------------------------------------------------------ shelf: orbs & trophy */

export function buildShelf(kit: Kit) {
  const shelf = new THREE.Group()
  shelf.name = 'shelf'
  shelf.position.set(-3.0, 3.35, -4.72)
  shelf.add(mesh(rbox(1.9, 0.08, 0.5, 0.02), std('#1a0f29', 0.5), 0, 0, 0))
  shelf.add(mesh(new THREE.BoxGeometry(1.8, 0.02, 0.02), kit.glow.neon(P.purple, 3, 1.1), 0, -0.045, 0.24, NO_SHADOW))

  // Glass dome with three glowing orange orbs
  shelf.add(mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 32), std('#120a1c', 0.4, 0.3), -0.45, 0.07, 0))
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#d8c8ff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }),
  )
  dome.position.set(-0.45, 0.1, 0)
  shelf.add(dome)
  const orbMat = std(P.orange, 0.2, 0, { emissive: P.orange })
  kit.glow.emissive(orbMat, 1.5, 1.15)
  const orbs = [-0.12, 0, 0.12].map((dx, i) => {
    const o = mesh(new THREE.SphereGeometry(0.075, 20, 14), orbMat, -0.45 + dx, 0.2 + (i % 2) * 0.08, (i - 1) * 0.05, NO_SHADOW)
    shelf.add(o)
    return o
  })
  // Trophy
  const gold = std('#ffcb45', 0.25, 0.85)
  shelf.add(mesh(new THREE.BoxGeometry(0.2, 0.07, 0.2), std('#241634', 0.4), 0.2, 0.075, 0))
  shelf.add(mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.14, 12), gold, 0.2, 0.18, 0))
  const cup = new THREE.LatheGeometry(
    [[0.0, 0], [0.05, 0.01], [0.1, 0.08], [0.12, 0.2], [0.11, 0.21]].map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  )
  shelf.add(mesh(cup, std('#ffcb45', 0.25, 0.85, { side: THREE.DoubleSide }), 0.2, 0.25, 0))

  // A stack of comics
  ;[P.red, P.yellow, P.purple, '#2f6bff'].forEach((col, i) => {
    const b = mesh(new THREE.BoxGeometry(0.08, 0.36 - i * 0.02, 0.3), std(col, 0.7), 0.52 + i * 0.085, 0.04 + (0.36 - i * 0.02) / 2, 0)
    if (i === 3) b.rotation.z = -0.22
    shelf.add(b)
  })

  kit.tick.push((t) => {
    orbs.forEach((o, i) => (o.position.y = 0.2 + (i % 2) * 0.08 + Math.sin(t * 1.6 + i * 2) * 0.03))
  })
  return shelf
}

