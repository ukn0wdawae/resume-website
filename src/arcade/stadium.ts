// The battle-top stadium on the floor: a textured bowl with a neon rim, and two layered spinning
// tops (tip, metal weight disk, bladed attack ring, glowing face bolt) that circle, bump and spark.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Kit } from './props'
import { P, displayFont, mesh, std } from './util'

const NO_SHADOW = { cast: false, receive: false }
const TAU = Math.PI * 2

/** A closed outline r(angle) in the xy plane, with an optional centre hole and a ring of holes */
function polarShape(r: (a: number) => number, centre: number, ring?: { count: number; at: number; r: number }) {
  const s = new THREE.Shape()
  const n = 240
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU
    const x = Math.cos(a) * r(a)
    const y = Math.sin(a) * r(a)
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  const hole = new THREE.Path()
  hole.absarc(0, 0, centre, 0, TAU, true)
  s.holes.push(hole)
  if (ring) {
    for (let k = 0; k < ring.count; k++) {
      const a = (k / ring.count) * TAU + Math.PI / ring.count
      const h = new THREE.Path()
      h.absarc(Math.cos(a) * ring.at, Math.sin(a) * ring.at, ring.r, 0, TAU, true)
      s.holes.push(h)
    }
  }
  return s
}

/** Extruded upward (+y) from y = 0 */
function slab(shape: THREE.Shape, depth: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 20,
  })
  g.rotateX(-Math.PI / 2)
  g.translate(0, bevel, 0)
  g.computeVertexNormals()
  return g
}

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** The stadium floor, drawn for a planar top-down projection */
function bowlTexture() {
  return canvasTex(1024, (g, s) => {
    const c = s / 2
    const bg = g.createRadialGradient(c, c, 0, c, c, c)
    bg.addColorStop(0, '#2c1248')
    bg.addColorStop(0.55, '#1a0a2e')
    bg.addColorStop(1, '#0d0518')
    g.fillStyle = bg
    g.fillRect(0, 0, s, s)
    // Fine hex mesh
    g.strokeStyle = 'rgba(176,107,255,0.10)'
    g.lineWidth = 1.5
    const hx = 26
    for (let row = 0; row * hx * 0.866 < s + hx; row++) {
      for (let col = 0; col * hx * 1.5 < s + hx; col++) {
        const x = col * hx * 1.5
        const y = row * hx * 1.732 + (col % 2 ? hx * 0.866 : 0)
        g.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU
          g.lineTo(x + Math.cos(a) * hx * 0.5, y + Math.sin(a) * hx * 0.5)
        }
        g.closePath()
        g.stroke()
      }
    }
    // Spokes
    g.strokeStyle = 'rgba(255,43,214,0.16)'
    g.lineWidth = 3
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU
      g.beginPath()
      g.moveTo(c + Math.cos(a) * s * 0.12, c + Math.sin(a) * s * 0.12)
      g.lineTo(c + Math.cos(a) * s * 0.47, c + Math.sin(a) * s * 0.47)
      g.stroke()
    }
    // Neon rings
    const ring = (r: number, col: string, w: number, blur: number) => {
      g.shadowColor = col
      g.shadowBlur = blur
      g.strokeStyle = col
      g.lineWidth = w
      g.beginPath()
      g.arc(c, c, r * c, 0, TAU)
      g.stroke()
      g.shadowBlur = 0
    }
    ring(0.92, '#ff2a4f', 8, 24)
    ring(0.62, '#ff2bd6', 5, 18)
    ring(0.36, '#8b2cff', 5, 18)
    ring(0.14, '#ffd23f', 6, 20)
    // Dashed attack lane
    g.setLineDash([22, 18])
    ring(0.78, 'rgba(255,95,168,0.7)', 3, 10)
    g.setLineDash([])
    // Centre emblem
    g.fillStyle = '#ffd23f'
    displayFont(g, s * 0.11, 'LET IT RIP', s * 0.44)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = '#ff8a1f'
    g.shadowBlur = 16
    g.fillText('LET IT RIP', c, c + 4)
  })
}

/** A motion-blur trail: a bright arc fading round the ring */
function trailTexture(col: string) {
  return canvasTex(256, (g, s) => {
    const c = s / 2
    const steps = 90
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * TAU
      const a1 = ((i + 1.2) / steps) * TAU
      const f = Math.pow(1 - i / steps, 2.2)
      g.strokeStyle = col
      g.globalAlpha = f
      g.lineWidth = s * 0.16
      g.beginPath()
      g.arc(c, c, s * 0.34, a0, a1)
      g.stroke()
      g.lineWidth = s * 0.03
      g.globalAlpha = Math.min(1, f * 1.6)
      g.beginPath()
      g.arc(c, c, s * 0.45, a0, a1)
      g.stroke()
    }
  })
}

/** The face bolt: a glowing beast-mark in a ring */
function faceTexture(col: string, glyph: 'claw' | 'wing') {
  return canvasTex(256, (g, s) => {
    const c = s / 2
    g.fillStyle = '#0d0716'
    g.beginPath()
    g.arc(c, c, c, 0, TAU)
    g.fill()
    g.strokeStyle = col
    g.lineWidth = 14
    g.shadowColor = col
    g.shadowBlur = 18
    g.beginPath()
    g.arc(c, c, c - 16, 0, TAU)
    g.stroke()
    g.fillStyle = '#fff'
    g.lineJoin = 'round'
    if (glyph === 'claw') {
      // Three slashes
      for (let k = -1; k <= 1; k++) {
        g.beginPath()
        g.moveTo(c + k * 34 - 18, c - 62)
        g.quadraticCurveTo(c + k * 34 + 22, c, c + k * 34 - 6, c + 64)
        g.quadraticCurveTo(c + k * 34 + 6, c, c + k * 34 - 4, c - 62)
        g.fill()
      }
    } else {
      // A spread wing
      g.beginPath()
      g.moveTo(c - 70, c + 30)
      for (let k = 0; k < 5; k++) {
        g.lineTo(c - 50 + k * 30, c - 60 + k * 6)
        g.lineTo(c - 38 + k * 30, c - 10 + k * 6)
      }
      g.lineTo(c + 80, c + 40)
      g.closePath()
      g.fill()
    }
  })
}

const BOWL: [number, number][] = [
  [0, 0.06], [0.3, 0.065], [0.55, 0.1], [0.78, 0.19], [0.92, 0.31], [0.99, 0.4], [1.04, 0.43],
]
/** Height of the bowl floor at radius r */
function bowlY(r: number) {
  for (let i = 1; i < BOWL.length; i++) {
    const [r0, y0] = BOWL[i - 1]
    const [r1, y1] = BOWL[i]
    if (r <= r1) return y0 + ((y1 - y0) * (r - r0)) / (r1 - r0)
  }
  return BOWL[BOWL.length - 1][1]
}

interface Top {
  wobble: THREE.Group
  spin: THREE.Group
  trail: THREE.Mesh
  pos: THREE.Vector2
  vel: THREE.Vector2
  dir: number
  rate: number
}

export function buildStadium(kit: Kit) {
  const st = new THREE.Group()
  st.name = 'stadium'
  st.position.set(-1.7, 0, 1.3)

  // --- bowl: textured inner floor with a planar projection, dark ribbed outer wall
  const bowlGeo = new THREE.LatheGeometry(BOWL.map(([x, y]) => new THREE.Vector2(x, y)), 96)
  const pos = bowlGeo.attributes.position
  const uv = bowlGeo.attributes.uv
  const R = 1.04
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * R), 0.5 - pos.getZ(i) / (2 * R))
  const bowlMap = bowlTexture()
  const bowlMat = std('#ffffff', 0.32, 0.25, {
    map: bowlMap,
    emissive: '#ffffff',
    emissiveMap: bowlMap,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  })
  kit.glow.emissive(bowlMat, 0.35, 1.6)
  st.add(mesh(bowlGeo, bowlMat, 0, 0, 0, { cast: false, receive: true }))

  const wallMat = std('#1b0d2c', 0.45, 0.35)
  st.add(mesh(new THREE.CylinderGeometry(1.09, 1.16, 0.43, 72, 1, true), wallMat, 0, 0.215, 0))
  st.add(mesh(new THREE.TorusGeometry(1.065, 0.03, 10, 96).rotateX(Math.PI / 2), std('#2a1640', 0.3, 0.6), 0, 0.43, 0))
  const rim = mesh(new THREE.TorusGeometry(1.1, 0.018, 8, 96).rotateX(Math.PI / 2), kit.glow.neon(P.red, 3, 1.6), 0, 0.445, 0, NO_SHADOW)
  st.add(rim)
  // Ribs round the outside, each with a lit tip
  const ribGeo = new RoundedBoxGeometry(0.08, 0.4, 0.12, 2, 0.02)
  const ribs = new THREE.InstancedMesh(ribGeo, std('#2a1640', 0.4, 0.5), 16)
  const ribTips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.12, 0.02), kit.glow.neon(P.magenta, 2.4, 1.65), 16)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const one = new THREE.Vector3(1, 1, 1)
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a)
    ribs.setMatrixAt(k, m4.compose(new THREE.Vector3(Math.cos(a) * 1.16, 0.2, Math.sin(a) * 1.16), q, one))
    ribTips.setMatrixAt(k, m4.compose(new THREE.Vector3(Math.cos(a) * 1.225, 0.27, Math.sin(a) * 1.225), q, one))
  }
  ribs.castShadow = true
  st.add(ribs, ribTips)
  // Plinth
  st.add(mesh(new THREE.CylinderGeometry(1.24, 1.28, 0.06, 72), std('#120a1d', 0.5, 0.3), 0, 0.03, 0, { cast: false, receive: true }))
  const plinthGlow = mesh(new THREE.TorusGeometry(1.27, 0.012, 6, 96).rotateX(Math.PI / 2), kit.glow.neon(P.purple, 3, 1.7), 0, 0.06, 0, NO_SHADOW)
  st.add(plinthGlow)

  // --- tops
  const metal = std('#cfc8e0', 0.22, 0.95)
  const darkMetal = std('#3a3346', 0.3, 0.9)
  const tipGeo = new THREE.LatheGeometry(
    [
      [0.001, 0], [0.012, 0.003], [0.026, 0.02], [0.036, 0.045], [0.05, 0.066], [0.06, 0.082], [0.001, 0.082],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    32,
  )
  const diskGeo = slab(
    polarShape((a) => 0.185 - 0.014 * Math.pow(Math.abs(Math.cos(a * 3)), 10), 0.05, { count: 6, at: 0.122, r: 0.022 }),
    0.03,
    0.005,
  )
  const hooked = slab(
    polarShape((a) => {
      const t = ((a * 3) / TAU) % 1
      return 0.148 + 0.08 * Math.pow(t, 1.8) + 0.006 * Math.sin(a * 18)
    }, 0.065),
    0.042,
    0.006,
  )
  const lobed = slab(
    polarShape((a) => 0.15 + 0.065 * Math.pow(Math.abs(Math.sin(a * 2)), 0.6) - 0.012 * Math.pow(Math.abs(Math.cos(a * 6)), 6), 0.065),
    0.042,
    0.006,
  )
  const boltGeo = new THREE.CylinderGeometry(0.06, 0.066, 0.032, 32)
  const faceGeo = new THREE.CircleGeometry(0.056, 32).rotateX(-Math.PI / 2)
  const trailGeo = new THREE.RingGeometry(0.1, 0.36, 64, 1).rotateX(-Math.PI / 2)

  const makeTop = (ringGeo: THREE.BufferGeometry, body: string, accent: string, glyph: 'claw' | 'wing', delay: number): Top => {
    const wobble = new THREE.Group()
    const spin = new THREE.Group()
    wobble.add(spin)
    spin.add(mesh(tipGeo, darkMetal, 0, 0, 0))
    const tipRing = mesh(new THREE.TorusGeometry(0.04, 0.006, 6, 32).rotateX(Math.PI / 2), kit.glow.neon(accent, 2.6, delay), 0, 0.05, 0, NO_SHADOW)
    spin.add(tipRing)
    spin.add(mesh(diskGeo, metal, 0, 0.078, 0))
    const ringMat = std(body, 0.28, 0.35, { emissive: body, emissiveIntensity: 0.18 })
    spin.add(mesh(ringGeo, ringMat, 0, 0.112, 0))
    // Accent edge on the attack ring
    const edge = mesh(new THREE.TorusGeometry(0.16, 0.007, 6, 48).rotateX(Math.PI / 2), kit.glow.neon(accent, 2.2, delay), 0, 0.164, 0, NO_SHADOW)
    spin.add(edge)
    spin.add(mesh(boltGeo, darkMetal, 0, 0.176, 0))
    const faceMat = new THREE.MeshBasicMaterial({ map: faceTexture(accent, glyph) })
    kit.glow.basic(faceMat, 1.25, delay)
    spin.add(mesh(faceGeo, faceMat, 0, 0.193, 0, NO_SHADOW))
    // Spin trail: a fading arc that whirls with the top
    const trailMat = new THREE.MeshBasicMaterial({
      map: trailTexture(accent),
      color: new THREE.Color(accent).multiplyScalar(1.4),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.55,
    })
    const trail = mesh(trailGeo, trailMat, 0, 0.13, 0, NO_SHADOW)
    wobble.add(trail)
    st.add(wobble)
    return { wobble, spin, trail, pos: new THREE.Vector2(), vel: new THREE.Vector2(), dir: 1, rate: 30 }
  }

  const A = makeTop(hooked, '#7a2cff', P.magenta, 'claw', 1.7)
  const B = makeTop(lobed, '#d4143f', P.yellow, 'wing', 1.75)
  A.pos.set(0.45, 0)
  A.vel.set(0, 1.3)
  A.dir = 1
  A.rate = 32
  B.pos.set(-0.4, 0.1)
  B.vel.set(0, -1.2)
  B.dir = -1
  B.rate = 29
  const tops = [A, B]

  const tmp = new THREE.Vector3()
  const n = new THREE.Vector2()
  const tan = new THREE.Vector2()
  let lastSpark = 0

  const physics = (h: number, t: number) => {
    for (const top of tops) {
      const r = top.pos.length()
      // The slope pulls in; the spin drives them round the bowl
      top.vel.addScaledVector(top.pos, -2.4 * h)
      tan.set(-top.pos.y, top.pos.x).multiplyScalar(top.dir / Math.max(0.15, r))
      top.vel.addScaledVector(tan, 1.6 * h)
      top.vel.multiplyScalar(1 - 0.5 * h)
      const sp = top.vel.length()
      if (sp > 2.2) top.vel.multiplyScalar(2.2 / sp)
      if (sp < 0.7) top.vel.addScaledVector(tan, 0.7 - sp)
      top.pos.addScaledVector(top.vel, h)
      // Bounce off the wall
      if (top.pos.length() > 0.8) {
        n.copy(top.pos).normalize()
        top.pos.copy(n).multiplyScalar(0.8)
        const vn = top.vel.dot(n)
        if (vn > 0) top.vel.addScaledVector(n, -1.8 * vn)
      }
    }
    // Clash
    n.subVectors(B.pos, A.pos)
    const d = n.length()
    if (d < 0.42 && d > 1e-4) {
      n.divideScalar(d)
      const push = (0.42 - d) / 2
      A.pos.addScaledVector(n, -push)
      B.pos.addScaledVector(n, push)
      const rel = B.vel.clone().sub(A.vel).dot(n)
      if (rel < 0) {
        const j = -1.25 * rel
        A.vel.addScaledVector(n, -j)
        B.vel.addScaledVector(n, j)
        if (t - lastSpark > 0.08) {
          lastSpark = t
          tmp.set((A.pos.x + B.pos.x) / 2, bowlY((A.pos.length() + B.pos.length()) / 2) + 0.15, (A.pos.y + B.pos.y) / 2)
          st.localToWorld(tmp)
          kit.sparks.burst(tmp, 16, P.yellow, 2.2)
          kit.sparks.burst(tmp, 10, P.pink, 1.6)
        }
      }
    }
  }

  kit.tick.push((t, dt) => {
    const steps = Math.min(8, Math.ceil(dt / (1 / 120)))
    for (let i = 0; i < steps; i++) physics(dt / steps, t)
    for (const top of tops) {
      const r = top.pos.length()
      top.wobble.position.set(top.pos.x, bowlY(r) - 0.004, top.pos.y)
      // Lean in towards the centre, with a little precession
      const lean = (0.1 + r * 0.22) / Math.max(0.05, r)
      top.wobble.rotation.set(-top.pos.y * lean + Math.sin(t * 9) * 0.03, 0, top.pos.x * lean + Math.cos(t * 9) * 0.03)
      top.spin.rotation.y += dt * top.rate * top.dir
      top.trail.rotation.y = top.spin.rotation.y
    }
  })
  return st
}
