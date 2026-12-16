// Every picture in the room is drawn here on a canvas: no image downloads, and the art stays
// original (a generic fighting game, a mountain print, neon signs).
import * as THREE from 'three'
import { P, displayFont, rng } from './util'

function make(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  return { c, g }
}

function toTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

/* ---------------------------------------------------------------- screens */

export function codeScreenTexture() {
  const { c, g } = make(640, 360)
  g.fillStyle = '#10171d'
  g.fillRect(0, 0, 640, 360)
  g.fillStyle = '#262f38'
  g.fillRect(0, 0, 640, 24)
  ;[P.red, P.yellow, '#3ddc84'].forEach((col, i) => {
    g.fillStyle = col
    g.beginPath()
    g.arc(16 + i * 18, 12, 5, 0, Math.PI * 2)
    g.fill()
  })
  g.fillStyle = '#202731'
  g.fillRect(0, 24, 120, 336)
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i === 3 ? P.cyan : '#425362'
    g.fillRect(16, 40 + i * 24, 56 + ((i * 37) % 34), 8)
  }
  const cols = [P.ember, '#ffc388', P.cyan, P.yellow, P.red, '#7cf29a']
  const r = rng(11)
  for (let i = 0; i < 17; i++) {
    const y = 38 + i * 15.5
    g.fillStyle = '#455261'
    g.fillRect(132, y, 14, 6)
    if (i >= 13) continue
    let x = 160 + Math.floor(r() * 4) * 18
    const n = 1 + Math.floor(r() * 4)
    for (let j = 0; j < n; j++) {
      const w = 18 + r() * 90
      g.fillStyle = cols[Math.floor(r() * cols.length)]
      g.fillRect(x, y, w, 6)
      x += w + 9
    }
  }
  // Terminal strip along the bottom
  g.fillStyle = '#0a0e14'
  g.fillRect(120, 300, 520, 60)
  g.fillStyle = '#7cf29a'
  g.font = "16px 'Geist Mono', monospace"
  g.fillText('$ npm run power-up  ✓ ready', 136, 334)

  // Reveal the last few lines in time with the physical keyboard.
  const texture = toTex(c)
  let last = -1
  const update = (typed: number) => {
    if (typed === last) return
    last = typed
    g.fillStyle = '#10171d'
    g.fillRect(154, 228, 486, 68)
    const count = typed % 80
    for (let i = 0; i <= count; i++) {
      const row = Math.floor(i / 20)
      const col = i % 20
      const caret = i === count
      g.fillStyle = caret ? '#fffaf4' : cols[(Math.floor(col / 5) + row) % cols.length]
      g.fillRect(164 + (row % 3) * 24 + col * 15, 233 + row * 15, caret ? 6 : col % 5 === 4 ? 8 : 15, caret ? 12 : 6)
    }
    texture.needsUpdate = true
  }
  return { texture, update }
}

export type GameMode = 'ready' | 'fight' | 'play'

/** The main monitor: two original fighters in a beam clash. */
export function gameScreen() {
  const W = 640
  const H = 360
  const { c, g } = make(W, H)
  const texture = toTex(c)

  const bg = make(W, H)
  {
    const b = bg.g
    const sky = b.createLinearGradient(0, 0, 0, 260)
    sky.addColorStop(0, '#0d1927')
    sky.addColorStop(0.55, '#813021')
    sky.addColorStop(1, '#ff4a3d')
    b.fillStyle = sky
    b.fillRect(0, 0, W, H)
    const sun = b.createLinearGradient(0, 140, 0, 258)
    sun.addColorStop(0, P.yellow)
    sun.addColorStop(1, '#ff4022')
    b.fillStyle = sun
    b.beginPath()
    b.arc(W / 2, 258, 96, Math.PI, 0)
    b.fill()
    b.fillStyle = '#792d19'
    for (let i = 0; i < 6; i++) b.fillRect(W / 2 - 100, 190 + i * 11, 200, 1 + i * 0.9)
    b.fillStyle = '#211a22'
    b.beginPath()
    b.moveTo(0, 262)
    for (const [x, y] of [
      [50, 206], [120, 244], [190, 176], [262, 236], [330, 196],
      [404, 242], [470, 184], [540, 232], [600, 198], [640, 222],
    ])
      b.lineTo(x, y)
    b.lineTo(W, 262)
    b.closePath()
    b.fill()
    b.fillStyle = '#13151b'
    b.fillRect(0, 258, W, H - 258)
    b.strokeStyle = 'rgba(236,64,29,0.6)'
    b.lineWidth = 1.5
    for (let i = -8; i <= 8; i++) {
      b.beginPath()
      b.moveTo(W / 2 + i * 22, 258)
      b.lineTo(W / 2 + i * 120, H)
      b.stroke()
    }
    for (let j = 1; j < 7; j++) {
      const y = 258 + Math.pow(j / 6, 1.8) * (H - 258)
      b.beginPath()
      b.moveTo(0, y)
      b.lineTo(W, y)
      b.stroke()
    }
  }

  const fighter = (x: number, y: number, face: 1 | -1, suit: string, hair: string, t: number) => {
    g.save()
    g.translate(x, y)
    g.scale(face, 1)
    // legs in a wide stance
    g.fillStyle = '#242325'
    g.fillRect(-20, -38, 12, 38)
    g.fillRect(8, -38, 12, 38)
    // body + arms thrust forward
    g.fillStyle = suit
    g.fillRect(-18, -80, 36, 44)
    g.fillRect(14, -72, 34, 12)
    g.fillStyle = P.skin
    g.fillRect(46, -74, 10, 14)
    g.fillRect(-12, -110, 26, 28)
    // spiky hair
    g.fillStyle = hair
    g.beginPath()
    const sway = Math.sin(t * 9) * 2
    g.moveTo(-16, -104)
    g.lineTo(-30 + sway, -128)
    g.lineTo(-8, -114)
    g.lineTo(-4 + sway, -140)
    g.lineTo(6, -116)
    g.lineTo(18 + sway, -134)
    g.lineTo(18, -104)
    g.closePath()
    g.fill()
    g.restore()
  }

  const beamColor = (a: string, b: string, x0: number, x1: number, y: number, h: number) => {
    const grad = g.createLinearGradient(x0, 0, x1, 0)
    grad.addColorStop(0, a)
    grad.addColorStop(1, b)
    g.fillStyle = grad
    g.shadowColor = b
    g.shadowBlur = 18
    g.fillRect(Math.min(x0, x1), y - h / 2, Math.abs(x1 - x0), h)
    g.fillStyle = '#fff'
    g.fillRect(Math.min(x0, x1), y - h / 6, Math.abs(x1 - x0), h / 3)
    g.shadowBlur = 0
  }

  const bigText = (text: string, color: string) => {
    displayFont(g, 92, text, W * 0.9)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = 12
    g.strokeStyle = '#221b16'
    g.strokeText(text, W / 2, H / 2 - 10)
    g.fillStyle = color
    g.fillText(text, W / 2, H / 2 - 10)
  }

  let last = -1
  let lastMode: GameMode | null = null
  function draw(time: number, mode: GameMode) {
    g.drawImage(bg.c, 0, 0)
    const bob = Math.sin(time * 5) * 2
    fighter(150, 318 + bob, 1, P.cyan, '#17181b', time)
    fighter(490, 318 - bob, -1, P.red, '#3a0d14', time + 1)
    if (mode === 'play') {
      const clash = W / 2 + Math.sin(time * 1.7) * 46 + Math.sin(time * 4.3) * 8
      const h = 16 + Math.sin(time * 30) * 3
      beamColor(P.warm, P.ember, 206, clash, 250, h)
      beamColor('#ff9a3d', P.red, 434, clash, 250, h)
      const rad = 26 + Math.sin(time * 22) * 4
      const ball = g.createRadialGradient(clash, 250, 2, clash, 250, rad)
      ball.addColorStop(0, '#ffffff')
      ball.addColorStop(0.4, '#ffebcf')
      ball.addColorStop(1, 'rgba(236,64,29,0)')
      g.fillStyle = ball
      g.beginPath()
      g.arc(clash, 250, rad, 0, Math.PI * 2)
      g.fill()
    }
    // HUD
    const hp1 = 0.62 + Math.sin(time * 0.4) * 0.08
    const hp2 = 0.55 - Math.sin(time * 0.4) * 0.08
    g.fillStyle = 'rgba(0,0,0,0.55)'
    g.fillRect(18, 16, 250, 16)
    g.fillRect(W - 268, 16, 250, 16)
    g.fillStyle = P.ember
    g.fillRect(20, 18, 246 * hp1, 12)
    g.fillStyle = P.red
    g.fillRect(W - 266 + 246 * (1 - hp2), 18, 246 * hp2, 12)
    displayFont(g, 26)
    g.textBaseline = 'top'
    g.fillStyle = '#fff'
    g.textAlign = 'left'
    g.fillText('MRD', 20, 36)
    g.textAlign = 'right'
    g.fillText('BUG KING', W - 20, 36)
    g.textAlign = 'center'
    displayFont(g, 40)
    g.fillStyle = P.yellow
    g.fillText(String(99 - (Math.floor(time) % 99)).padStart(2, '0'), W / 2, 6)
    if (mode === 'ready') bigText('READY?', P.yellow)
    if (mode === 'fight') bigText('FIGHT!', P.ember)
    texture.needsUpdate = true
  }

  return {
    texture,
    update(time: number, mode: GameMode) {
      // ~24 fps is plenty for a screen across the room
      if (mode === lastMode && time - last < 1 / 24) return
      last = time
      lastMode = mode
      draw(time, mode)
    },
  }
}

/** The arcade cabinet's attract screen. */
export function arcadeScreen() {
  const W = 320
  const H = 256
  const { c, g } = make(W, H)
  const texture = toTex(c)
  const r = rng(5)
  const stars = Array.from({ length: 60 }, () => ({ x: r() * W, y: r() * H, s: 0.5 + r() * 2 }))
  let last = -1
  return {
    texture,
    update(time: number) {
      if (time - last < 1 / 20) return
      last = time
      g.fillStyle = '#080d12'
      g.fillRect(0, 0, W, H)
      for (const st of stars) {
        const y = (st.y + time * 40 * st.s) % H
        g.fillStyle = st.s > 1.8 ? P.ember : '#d1edff'
        g.fillRect(st.x, y, st.s, st.s * 2)
      }
      // a row of diamond drones
      for (let i = 0; i < 6; i++) {
        const x = 50 + i * 44 + Math.sin(time * 1.5) * 18
        const y = 70 + Math.sin(time * 3 + i) * 4
        g.fillStyle = i % 2 ? P.ember : P.warm
        g.beginPath()
        g.moveTo(x, y - 9)
        g.lineTo(x + 9, y)
        g.lineTo(x, y + 9)
        g.lineTo(x - 9, y)
        g.closePath()
        g.fill()
      }
      const sx = W / 2 + Math.sin(time * 1.2) * 90
      g.fillStyle = P.cyan
      g.beginPath()
      g.moveTo(sx, H - 46)
      g.lineTo(sx + 14, H - 24)
      g.lineTo(sx - 14, H - 24)
      g.closePath()
      g.fill()
      g.textAlign = 'center'
      displayFont(g, 38, 'NEON RUN', W * 0.86)
      g.fillStyle = P.yellow
      g.fillText('NEON RUN', W / 2, 140)
      if (Math.floor(time * 2) % 2 === 0) {
        displayFont(g, 20, 'INSERT COIN', W * 0.86)
        g.fillStyle = '#fff'
        g.fillText('INSERT COIN', W / 2, 172)
      }
      texture.needsUpdate = true
    },
  }
}

/* ---------------------------------------------------------------- wall art */

/** The view beyond the glass, with progressively darker silhouettes towards the room. */
export function skylineTexture() {
  const w = 1536
  const h = 576
  const { c, g } = make(w, h)
  const r = rng(180)
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#0f2336')
  sky.addColorStop(0.36, '#3c5d78')
  sky.addColorStop(0.64, '#a48978')
  sky.addColorStop(0.8, '#ed9958')
  sky.addColorStop(1, '#6b3425')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = 'rgba(255,241,196,0.024)'
    g.beginPath()
    g.ellipse(r() * w, 100 + r() * 260, r() * 185, r() * 5, -0.035, 0, Math.PI * 2)
    g.fill()
  }
  const layers = ['#655f60', '#354356', '#1a2c3c', '#0c1723']
  layers.forEach((wall, layer) => {
    const step = 4 + layer * 3
    for (let x = -30; x < w;) {
      const width = (4 + Math.floor(r() * 8)) * step
      const top = h * (0.8 + layer * 0.04 - Math.pow(r(), 2) * (0.25 + layer * 0.14))
      g.fillStyle = wall
      g.fillRect(x, top, width, h - top)
      g.fillRect(x + width * 0.25, top - 9, width * 0.5, 10)
      if (r() < 0.4) {
        const mast = 14 + 60 * r()
        g.fillRect(x + width / 2, top - mast, 2, mast)
        g.fillStyle = '#ff4932'
        g.shadowColor = '#ff2d11'
        g.shadowBlur = 10
        g.fillRect(x + width / 2 - 1, top - mast, 4, 4)
        g.shadowBlur = 0
      }
      const lights = r() < 0.52 ? '#ffce84' : '#b8e2ff'
      for (let y = top + 6; y < h; y += step) {
        const occupied = r() * 0.8
        for (let j = step * 0.25; j < width - step * 0.6; j += step) {
          if (r() > occupied) continue
          g.globalAlpha = (0.25 + layer * 0.24) * (0.3 + r() * 0.7)
          g.fillStyle = r() < 0.8 ? lights : '#fff4d8'
          g.fillRect(x + j, y, step * 0.55, step * 0.42)
        }
      }
      g.globalAlpha = 1
      g.fillStyle = '#02091366'
      g.fillRect(x, top, width * 0.25, h - top)
      x += width + r() * 25
    }
  })
  const shade = g.createLinearGradient(0, 0, w, 0)
  shade.addColorStop(0, '#180a0999')
  shade.addColorStop(0.3, '#00000000')
  shade.addColorStop(0.86, '#00000000')
  shade.addColorStop(1, '#37080399')
  g.fillStyle = shade
  g.fillRect(0, 0, w, h)
  return toTex(c)
}

/** A two-tone mountain print with a low sun and ink ridges. */
export function posterTexture() {
  const { c, g } = make(576, 768)
  const r = rng(482)
  g.fillStyle = '#d9c6a4'
  g.fillRect(0, 0, 576, 768)
  g.fillStyle = '#ad2110'
  g.beginPath()
  g.arc(305, 300, 196, 0, Math.PI * 2)
  g.fill()
  for (const [i, ink] of ['#7b3725', '#442825', '#231b19', '#121315'].entries()) {
    g.fillStyle = ink
    g.beginPath()
    g.moveTo(0, 768)
    let noise = 0
    for (let x = 0; x <= 576; x += 3) {
      noise = noise * 0.93 + (r() - 0.5) * 14
      g.lineTo(x, 370 + i * 83 + Math.sin(x / 91 + i * 2) * 60 + noise)
    }
    g.lineTo(576, 768)
    g.fill()
  }
  g.fillStyle = '#c52f1a'
  g.fillRect(52, 630, 36, 82)
  return toTex(c)
}

/** Glowing tube lettering on a transparent canvas. */
export function neonTextTexture(text: string, color: string, w = 1024, h = 256, px = 170) {
  const { c, g } = make(w, h)
  displayFont(g, px, text, w * 0.9)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.shadowColor = color
  g.shadowBlur = px * 0.22
  g.lineWidth = px * 0.075
  g.strokeStyle = color
  g.strokeText(text, w / 2, h / 2 + px * 0.04)
  g.shadowBlur = px * 0.08
  g.lineWidth = px * 0.028
  g.strokeStyle = '#ffffff'
  g.strokeText(text, w / 2, h / 2 + px * 0.04)
  return toTex(c)
}

export function neonBoltTexture(color: string) {
  const { c, g } = make(256, 512)
  g.lineJoin = 'round'
  g.shadowColor = color
  g.shadowBlur = 22
  const path = () => {
    g.beginPath()
    g.moveTo(150, 30)
    g.lineTo(60, 270)
    g.lineTo(130, 270)
    g.lineTo(90, 480)
    g.lineTo(200, 210)
    g.lineTo(130, 210)
    g.lineTo(170, 30)
    g.closePath()
  }
  path()
  g.lineWidth = 16
  g.strokeStyle = color
  g.stroke()
  path()
  g.shadowBlur = 8
  g.lineWidth = 5
  g.strokeStyle = '#fff'
  g.stroke()
  return toTex(c)
}

/* ---------------------------------------------------------------- surfaces */

/** Fine fibres on the mouse mat and scuffs on the painted walls. */
export function grainTexture(size = 512) {
  const { c, g } = make(size, size)
  const r = rng(33)
  const pixels = g.createImageData(size, size)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const light = 165 + r() * 90
    pixels.data.set([light, light, light, 255], i)
  }
  g.putImageData(pixels, 0, 0)
  return toTex(c)
}

export function rugTexture() {
  const { c, g } = make(1024, 800)
  g.fillStyle = '#29292a'
  rr(g, 0, 0, 1024, 800, 55)
  g.fill()
  g.save()
  g.clip()
  g.rotate(-0.62)
  for (let i = -900; i < 1100; i += 8) {
    g.fillStyle = i % 32 ? '#16171866' : '#11121499'
    g.fillRect(i, 0, 3, 1400)
  }
  g.restore()
  for (const inset of [8, 24, 40]) {
    g.lineWidth = inset === 24 ? 11 : 3
    g.strokeStyle = inset === 24 ? P.crimson : P.copper
    rr(g, inset, inset, 1024 - inset * 2, 800 - inset * 2, 55 - inset)
    g.stroke()
  }
  return toTex(c)
}

/** Staggered walnut planks. The grain runs continuously between the end joints. */
export function woodTexture(planks: boolean) {
  const size = planks ? 1024 : 512
  const { c, g } = make(size, size)
  const r = rng(87)
  const height = planks ? 64 : size
  for (let y = 0; y < size; y += height) {
    for (let x = planks ? -r() * 420 : 0; x < size;) {
      const length = planks ? 315 + r() * 220 : size
      const value = 0.82 + r() * 0.25
      g.fillStyle = `rgb(${106 * value}, ${71 * value}, ${49 * value})`
      g.fillRect(x, y, length, height)
      g.save()
      g.beginPath()
      g.rect(x, y, length, height)
      g.clip()
      for (let k = 0; k < height * 2; k++) {
        const v = y + r() * height
        const start = x + (r() - 0.5) * length
        g.beginPath()
        g.moveTo(start, v)
        const bend = 10 * Math.sin(v * 0.14)
        g.bezierCurveTo(start + 86, v + bend, start + 206, v - bend, start + length, v)
        g.lineWidth = 0.5 + r() * 2
        g.strokeStyle = r() < 0.5 ? '#1c0b071b' : '#ffcf9410'
        g.stroke()
      }
      g.restore()
      if (planks) {
        g.strokeStyle = '#21160fd9'
        g.lineWidth = 1.8
        g.strokeRect(x, y, length, height)
        g.fillStyle = '#fff1d32b'
        g.fillRect(x, y + 1, length, 1)
      }
      x += length
    }
  }
  return toTex(c)
}

/** Looping gradient for RGB strips; scroll `offset.x` to make the colours flow. */
export function ledStripTexture() {
  const { c, g } = make(512, 4)
  const grad = g.createLinearGradient(0, 0, 512, 0)
  const stops = [P.crimson, P.red, P.ember, P.red, P.crimson]
  stops.forEach((col, i) => grad.addColorStop(i / (stops.length - 1), col))
  g.fillStyle = grad
  g.fillRect(0, 0, 512, 4)
  const t = toTex(c)
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** Soft round dot for particles. */
export function dotTexture() {
  const { c, g } = make(64, 64)
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,0.6)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  return t
}

/** Soft ambient shadows under props, shared within each set. */
export function contactShadow() {
  const { c, g } = make(128, 128)
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#000000dc')
  grad.addColorStop(0.45, '#000000a0')
  grad.addColorStop(0.75, '#00000033')
  grad.addColorStop(1, '#00000000')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const material = new THREE.MeshBasicMaterial({ map: toTex(c), transparent: true, depthWrite: false })
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  return (x: number, z: number, width: number, depth: number, y = 0.016) => {
    const patch = new THREE.Mesh(geo, material)
    patch.position.set(x, y, z)
    patch.scale.set(width, 1, depth)
    patch.renderOrder = 1
    return patch
  }
}
