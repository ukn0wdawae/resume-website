// The two stages away from the room: the scan bay (pedestal, grid floor, hologram ring and beam)
// where the about section's body scan happens, and the contact corner with its crates and letters.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { contactShadow } from './textures'
import { CHAR_HEIGHT } from './character'
import { P, displayFont, mesh, rng, std } from './util'

const NO_SHADOW = { cast: false, receive: false }
const TAU = Math.PI * 2

const glowColor = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k)

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/* ------------------------------------------------------------------ grid floor */

const GRID_VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
const GRID_FRAG = /* glsl */ `
uniform vec3 uLine;
uniform vec3 uPool;
uniform vec2 uCenter;
uniform float uTime;
uniform float uAlpha;
uniform float uFade;
varying vec3 vW;
void main() {
  vec2 p = vW.xz - uCenter;
  float d = length(p);
  vec2 g = p / 1.5;
  vec2 w = fwidth(g);
  vec2 l = abs(fract(g - 0.5) - 0.5) / max(w, 1e-4);
  float line = 1.0 - min(min(l.x, l.y), 1.0);
  vec2 q = fract(p / 0.375) - 0.5;
  float px = fwidth(p.x / 0.375);
  float dots = 1.0 - smoothstep(0.035, 0.035 + 1.5 * px, length(q));
  float fade = exp(-d * uFade);
  float pool = exp(-d * d * 0.09);
  float pulse = (1.0 - smoothstep(0.0, 0.35, abs(d - mod(uTime * 2.6, 26.0)))) * fade;
  vec3 col = mix(uLine, uPool, pool * 0.8);
  float a = (line * 0.41 + dots * 0.16) * fade + pool * 0.22 + pulse * 0.18;
  gl_FragColor = vec4(col, a * uAlpha);
}
`

export function gridFloor(center: THREE.Vector3, line: string, pool: string, fade = 0.085) {
  const uniforms = {
    uLine: { value: glowColor(line, 1) },
    uPool: { value: glowColor(pool, 1) },
    uCenter: { value: new THREE.Vector2(center.x, center.z) },
    uTime: { value: 0 },
    uAlpha: { value: 1 },
    uFade: { value: fade },
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: GRID_VERT,
      fragmentShader: GRID_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  m.position.copy(center)
  m.frustumCulled = false
  return { mesh: m, uniforms }
}

/* ------------------------------------------------------------------ scan bay */

const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`
const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float up = clamp(vUv.y, 0.0, 1.0);
  // pow() of a negative base is NaN on some GPUs, and bloom spreads one NaN pixel into a black block
  float edge = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 1.5);
  float streak = 0.6 + 0.4 * sin(vUv.x * 80.0 + uTime * 1.5) * sin(vUv.x * 23.0 - uTime);
  float a = pow(1.0 - up, 2.2) * (0.25 + 0.75 * edge) * streak * uAlpha;
  gl_FragColor = vec4(uColor, a);
}
`
const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float rim = smoothstep(0.78, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
  float fill = smoothstep(0.2, 0.95, r) * 0.22;
  float ang = atan(p.y, p.x);
  float ticks = step(0.75, fract(ang * 12.0 / 6.2832 + uTime * 0.4)) * smoothstep(0.62, 0.7, r) * (1.0 - smoothstep(0.74, 0.78, r));
  vec3 col = uColor * (fill + ticks * 0.9) + uHot * rim * 1.6;
  gl_FragColor = vec4(col, (rim + fill + ticks * 0.7) * uAlpha);
}
`
const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

function emitterTexture() {
  return canvasTex(512, 512, (g) => {
    const c = 256
    g.strokeStyle = '#fff'
    g.fillStyle = '#fff'
    g.globalAlpha = 0.9
    g.lineWidth = 6
    g.beginPath()
    g.arc(c, c, 240, 0, TAU)
    g.stroke()
    g.globalAlpha = 0.5
    g.lineWidth = 2
    for (const r of [200, 150, 96]) {
      g.beginPath()
      g.arc(c, c, r, 0, TAU)
      g.stroke()
    }
    // Ticks round the outer ring
    g.globalAlpha = 0.8
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * TAU
      const l = k % 6 === 0 ? 22 : 10
      g.lineWidth = k % 6 === 0 ? 4 : 2
      g.beginPath()
      g.moveTo(c + Math.cos(a) * 226, c + Math.sin(a) * 226)
      g.lineTo(c + Math.cos(a) * (226 - l), c + Math.sin(a) * (226 - l))
      g.stroke()
    }
    // Dashed arcs
    g.globalAlpha = 0.65
    g.lineWidth = 8
    for (let k = 0; k < 3; k++) {
      g.beginPath()
      g.arc(c, c, 174, (k / 3) * TAU + 0.2, (k / 3) * TAU + 1.5)
      g.stroke()
    }
    // Dot field in the middle
    g.globalAlpha = 0.35
    for (let y = -90; y <= 90; y += 16) {
      for (let x = -90; x <= 90; x += 16) {
        if (x * x + y * y > 88 * 88) continue
        g.beginPath()
        g.arc(c + x, c + y, 2.4, 0, TAU)
        g.fill()
      }
    }
  })
}

export interface ScanBay {
  group: THREE.Group
  /** Where the avatar stands (the pedestal top), world space */
  stand: THREE.Vector3
  /** Front of the pedestal, for the % counter */
  counterAt: THREE.Vector3
  /** Returns the height of the light sheet in world space */
  update: (t: number, scan: number, visible: number) => number
}

export function buildScanBay(at: THREE.Vector3): ScanBay {
  const group = new THREE.Group()
  group.name = 'scan-bay'
  group.position.copy(at)

  const grid = gridFloor(at, P.crimson, P.maroon)
  grid.mesh.position.set(0, 0.002, 0)
  group.add(grid.mesh)

  // Pedestal
  const H = 0.36
  const R = 1.35
  // Machined shoulders and a recessed channel for the segmented LEDs.
  const profile = [
    [0, 0], [1.41, 0], [1.45, 0.04], [1.45, 0.085], [1.38, 0.125],
    [1.37, 0.23], [1.41, 0.25], [1.41, 0.28], [R, H], [0, H],
  ]
  const casing = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 128)
  group.add(mesh(casing, std('#58595c', 0.3, 0.72), 0, 0, 0, NO_SHADOW))
  group.add(mesh(new THREE.CylinderGeometry(R - 0.12, R - 0.08, 0.04, 72), std('#212226', 0.25, 0.7), 0, H + 0.02, 0, NO_SHADOW))
  const neonA = new THREE.MeshBasicMaterial({ color: glowColor(P.red, 1.9) })
  const neonB = new THREE.MeshBasicMaterial({ color: glowColor(P.crimson, 1.4) })
  group.add(mesh(new THREE.TorusGeometry(R - 0.03, 0.022, 8, 96).rotateX(Math.PI / 2), neonA, 0, H + 0.005, 0, NO_SHADOW))
  group.add(mesh(new THREE.TorusGeometry(R + 0.09, 0.012, 6, 96).rotateX(Math.PI / 2), neonB, 0, 0.1, 0, NO_SHADOW))
  // Segmented light band round the side
  const segs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 0.035, 0.02), neonB, 28)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const one = new THREE.Vector3(1, 1, 1)
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * TAU
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2)
    segs.setMatrixAt(k, m4.compose(new THREE.Vector3(Math.cos(a) * (R + 0.045), H * 0.55, Math.sin(a) * (R + 0.045)), q, one))
  }
  group.add(segs)

  const emitterMat = new THREE.MeshBasicMaterial({
    map: emitterTexture(),
    color: glowColor(P.ember, 1.6),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const emitter = mesh(new THREE.CircleGeometry(R - 0.14, 72).rotateX(-Math.PI / 2), emitterMat, 0, H + 0.045, 0, NO_SHADOW)
  group.add(emitter)

  // Light beam rising off the pedestal
  const beamU = { uColor: { value: glowColor(P.red, 1.2) }, uTime: { value: 0 }, uAlpha: { value: 0.32 } }
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.2, R - 0.12, CHAR_HEIGHT * 1.15, 72, 1, true),
    new THREE.ShaderMaterial({
      uniforms: beamU,
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  beam.position.y = H + (CHAR_HEIGHT * 1.15) / 2
  beam.renderOrder = 3
  group.add(beam)

  // The scan ring that rides up the body
  const ringU = {
    uColor: { value: glowColor(P.red, 1.1) },
    uHot: { value: glowColor(P.warm, 1.4) },
    uTime: { value: 0 },
    uAlpha: { value: 0 },
  }
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: ringU,
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  ring.renderOrder = 4
  group.add(ring)

  const stand = new THREE.Vector3(at.x, at.y + H + 0.04, at.z)
  const counterAt = new THREE.Vector3(at.x, at.y - 0.62, at.z)

  return {
    group,
    stand,
    counterAt,
    update(t, scan, visible) {
      grid.uniforms.uTime.value = t
      grid.uniforms.uAlpha.value = visible
      beamU.uTime.value = t
      beamU.uAlpha.value = (0.1 + 0.035 * Math.sin(t * 2.2)) * visible
      ringU.uTime.value = t
      const s = Math.min(1, Math.max(0, scan))
      ringU.uAlpha.value = Math.min(1, s * 14, (1 - s) * 10) * visible
      ring.position.y = H - 0.02 + s * (CHAR_HEIGHT + 0.3)
      // Wider round the hips and shoulders than at the feet and the crown
      const w = 0.85 + 0.35 * Math.sin(Math.PI * Math.min(1, s * 1.05))
      ring.scale.set(w, 1, w * 0.9)
      emitter.rotation.y = t * 0.15
      return at.y + ring.position.y
    },
  }
}

/* ------------------------------------------------------------------ contact corner */

function crateTexture(label: string, sub: string) {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#945f39'
    g.fillRect(0, 0, 512, 512)
    const random = rng(153)
    // Fibre grain
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${200 + random() * 55},${150 + random() * 60},${200 + random() * 55},${random() * 0.05})`
      g.fillRect(random() * 512, random() * 512, 2 + random() * 30, 1.5)
    }
    // Tape
    g.fillStyle = 'rgba(126,18,10,0.94)'
    g.fillRect(226, 0, 60, 512)
    g.fillStyle = 'rgba(255,255,255,0.18)'
    g.fillRect(226, 0, 8, 512)
    // Stencil
    g.fillStyle = 'rgba(255,239,209,0.78)'
    displayFont(g, 68, label, 420)
    g.textAlign = 'center'
    g.fillText(label, 256, 380)
    g.font = '26px monospace'
    g.fillText(sub, 256, 424)
    g.strokeStyle = 'rgba(255,239,209,0.6)'
    g.lineWidth = 5
    g.strokeRect(60, 70, 120, 90)
    g.beginPath()
    g.moveTo(84, 140)
    g.lineTo(120, 92)
    g.lineTo(156, 140)
    g.stroke()
  })
}

function envelopeTexture() {
  return canvasTex(256, 176, (g) => {
    g.fillStyle = '#fff3dd'
    g.fillRect(0, 0, 256, 176)
    g.strokeStyle = '#ad947b'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(128, 96)
    g.lineTo(256, 0)
    g.stroke()
    g.fillStyle = P.red
    g.beginPath()
    g.arc(128, 96, 20, 0, TAU)
    g.fill()
    g.fillStyle = '#fff'
    displayFont(g, 26)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('M', 128, 98)
  })
}

export interface ContactSet {
  group: THREE.Group
  stand: THREE.Vector3
  fit: (wide: boolean, aspect: number) => void
  update: (t: number) => void
}

export function buildContactSet(at: THREE.Vector3): ContactSet {
  const group = new THREE.Group()
  group.name = 'contact-set'
  group.position.copy(at)

  const grid = gridFloor(at, P.crimson, P.maroon, 0.12)
  grid.uniforms.uAlpha.value = 0.75
  grid.mesh.position.set(0, 0.002, 0)
  group.add(grid.mesh)
  const shadow = contactShadow()
  group.add(shadow(0.2, 0.24, 2.4, 1.4, 0.006))
  const crate = (w: number, h: number, d: number, x: number, z: number, y: number, ry: number, label: string, sub: string) => {
    const map = crateTexture(label, sub)
    const box = mesh(new RoundedBoxGeometry(w, h, d, 3, 0.04), std('#ffffff', 0.85, 0, { map }), x, y + h / 2, z, NO_SHADOW)
    box.rotation.y = ry
    group.add(box)
    if (y === 0) group.add(shadow(x, z, w * 2.1, d * 2.1, 0.006))
    return box
  }
  crate(1.5, 1.2, 1.2, 2.3, -1.1, 0, -0.35, 'MRD', 'ROCHESTER, NY')
  crate(1.15, 0.95, 1.0, 2.15, -1.0, 1.2, -0.12, 'FRAGILE', 'HANDLE WITH CARE')
  crate(1.25, 0.9, 1.1, 3.5, 0.4, 0, 0.5, 'R&D', 'THIS SIDE UP')
  crate(0.8, 0.6, 0.75, -1.9, 0.9, 0, 0.4, 'MAIL', 'PRIORITY')

  // Letters on the floor, a few floating
  const envMat = new THREE.MeshBasicMaterial({ map: envelopeTexture(), color: new THREE.Color(0.75, 0.71, 0.64), side: THREE.DoubleSide })
  const envGeo = new THREE.PlaneGeometry(0.56, 0.38)
  const flat: [number, number, number][] = [
    [-1.2, 1.6, 0.4], [0.9, 1.9, -0.6], [1.6, 0.9, 1.2], [-2.4, -0.2, 2.2],
  ]
  for (const [x, z, r] of flat) {
    const e = mesh(envGeo, envMat, x, 0.012, z, NO_SHADOW)
    e.rotation.set(-Math.PI / 2, 0, r)
    group.add(e)
  }
  // Kept off to the sides, so none of them drifts behind his head
  const floaters = (
    [
      [-2.28, 2.3, -1.6],
      [-2.2, 4.7, -2.6],
      [2.6, 2.87, -1.2],
    ] as const
  ).map(([x, y, z], i) => {
    const e = mesh(envGeo, envMat, 0, 0, 0, NO_SHADOW)
    group.add(e)
    return { e, x, y, z, ph: i * 2.1 }
  })

  // A small neon envelope above the parcels.
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.2),
    new THREE.MeshBasicMaterial({
      map: canvasTex(512, 320, (g) => {
        g.shadowColor = P.red
        g.shadowBlur = 16
        g.strokeStyle = '#fff'
        g.lineWidth = 11
        g.lineJoin = 'round'
        g.lineCap = 'round'
        g.beginPath()
        g.roundRect(148, 59, 308, 202, 24)
        g.moveTo(158, 72)
        g.lineTo(302, 180)
        g.lineTo(446, 72)
        for (let i = 0; i < 3; i++) {
          g.moveTo(i === 1 ? 28 : 62, 118 + i * 42)
          g.lineTo(108, 118 + i * 42)
        }
        g.stroke()
      }),
      color: glowColor(P.red, 1.6),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  sign.position.set(2.9, 3.75, -1.6)
  sign.rotation.y = -0.3
  group.add(sign)

  return {
    group,
    stand: new THREE.Vector3(at.x + 0.2, at.y, at.z + 0.2),
    fit(wide, aspect) {
      sign.position.x = wide ? 2.75 : 2.18
      sign.scale.setScalar(wide ? 0.9 : 0.66)
      // Keep the letters clear of the contact links on narrower screens.
      floaters[0].e.visible = !wide || aspect > 1.55
      floaters[1].e.visible = wide
    },
    update(t) {
      grid.uniforms.uTime.value = t
      for (const f of floaters) {
        f.e.position.set(f.x + Math.sin(t * 0.8 + f.ph) * 0.25, f.y + Math.sin(t * 1.1 + f.ph) * 0.22, f.z)
        f.e.rotation.set(Math.sin(t * 0.9 + f.ph) * 0.5, t * 0.5 + f.ph, Math.cos(t * 0.7 + f.ph) * 0.3)
      }
      sign.material.opacity = 0.86 + 0.09 * Math.sin(t * 1.8)
    },
  }
}
