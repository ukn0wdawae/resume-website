// Every picture in the room is drawn here on a canvas: no image downloads, and the art stays
// original (a generic fighting game, a five-hero squad poster, neon signs).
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
  g.fillStyle = '#0d0818'
  g.fillRect(0, 0, 640, 360)
  g.fillStyle = '#1a1030'
  g.fillRect(0, 0, 640, 24)
  ;[P.red, P.yellow, '#3ddc84'].forEach((col, i) => {
    g.fillStyle = col
    g.beginPath()
    g.arc(16 + i * 18, 12, 5, 0, Math.PI * 2)
    g.fill()
  })
  g.fillStyle = '#130b24'
  g.fillRect(0, 24, 120, 336)
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i === 3 ? P.purple : '#2a1d45'
    g.fillRect(16, 40 + i * 24, 56 + ((i * 37) % 34), 8)
  }
  const cols = [P.pink, '#b388ff', P.cyan, P.yellow, P.red, '#7cf29a']
  const r = rng(11)
  for (let i = 0; i < 20; i++) {
    const y = 38 + i * 15.5
    g.fillStyle = '#3b2b5c'
    g.fillRect(132, y, 14, 6)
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
  g.fillStyle = '#08050f'
  g.fillRect(120, 300, 520, 60)
  g.fillStyle = '#7cf29a'
  g.font = "16px 'Geist Mono', monospace"
  g.fillText('$ npm run power-up  ✓ ready', 136, 334)
  return toTex(c)
}

export type GameMode = 'ready' | 'fight' | 'play'

/** A little fighting game on the big monitor: two original fighters in a beam clash. */
export function gameScreen() {
  const W = 640
  const H = 360
  const { c, g } = make(W, H)
  const texture = toTex(c)

  const bg = make(W, H)
  {
    const b = bg.g
    const sky = b.createLinearGradient(0, 0, 0, 260)
    sky.addColorStop(0, '#12042a')
    sky.addColorStop(0.55, '#5a0f4f')
    sky.addColorStop(1, '#ff4a3d')
    b.fillStyle = sky
    b.fillRect(0, 0, W, H)
    const sun = b.createLinearGradient(0, 140, 0, 258)
    sun.addColorStop(0, P.yellow)
    sun.addColorStop(1, '#ff2a6d')
    b.fillStyle = sun
    b.beginPath()
    b.arc(W / 2, 258, 96, Math.PI, 0)
    b.fill()
    b.fillStyle = '#6a1350'
    for (let i = 0; i < 6; i++) b.fillRect(W / 2 - 100, 190 + i * 11, 200, 1 + i * 0.9)
    b.fillStyle = '#1b0630'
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
    b.fillStyle = '#0d0418'
    b.fillRect(0, 258, W, H - 258)
    b.strokeStyle = 'rgba(255,43,214,0.6)'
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
    g.fillStyle = '#1a1230'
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
    g.strokeStyle = '#12021c'
    g.strokeText(text, W / 2, H / 2 - 10)
    g.fillStyle = color
    g.fillText(text, W / 2, H / 2 - 10)
  }

  let last = -1
  let lastMode: GameMode | null = null
  function draw(time: number, mode: GameMode) {
    g.drawImage(bg.c, 0, 0)
    const bob = Math.sin(time * 5) * 2
    fighter(150, 318 + bob, 1, P.purple, '#140f24', time)
    fighter(490, 318 - bob, -1, P.red, '#3a0d14', time + 1)
    if (mode === 'play') {
      const clash = W / 2 + Math.sin(time * 1.7) * 46 + Math.sin(time * 4.3) * 8
      const h = 16 + Math.sin(time * 30) * 3
      beamColor(P.violet, P.magenta, 206, clash, 250, h)
      beamColor('#ff9a3d', P.red, 434, clash, 250, h)
      const rad = 26 + Math.sin(time * 22) * 4
      const ball = g.createRadialGradient(clash, 250, 2, clash, 250, rad)
      ball.addColorStop(0, '#ffffff')
      ball.addColorStop(0.4, '#ffd1f3')
      ball.addColorStop(1, 'rgba(255,43,214,0)')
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
    g.fillStyle = P.magenta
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
    if (mode === 'fight') bigText('FIGHT!', P.magenta)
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
      g.fillStyle = '#05020c'
      g.fillRect(0, 0, W, H)
      for (const st of stars) {
        const y = (st.y + time * 40 * st.s) % H
        g.fillStyle = st.s > 1.8 ? P.pink : '#b9a6ff'
        g.fillRect(st.x, y, st.s, st.s * 2)
      }
      // a row of diamond drones
      for (let i = 0; i < 6; i++) {
        const x = 50 + i * 44 + Math.sin(time * 1.5) * 18
        const y = 70 + Math.sin(time * 3 + i) * 4
        g.fillStyle = i % 2 ? P.magenta : P.violet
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

/** Five original masked heroes in a V formation, in the style of Saturday-morning team shows. */
export function posterTexture() {
  const W = 768
  const H = 1024
  const { c, g } = make(W, H)
  g.fillStyle = '#2a0838'
  g.fillRect(0, 0, W, H)
  g.save()
  g.translate(W / 2, H * 0.58)
  for (let i = 0; i < 32; i++) {
    g.rotate((Math.PI * 2) / 32)
    g.fillStyle = i % 2 ? '#43104c' : '#7a1040'
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(-70, -1300)
    g.lineTo(70, -1300)
    g.closePath()
    g.fill()
  }
  g.restore()

  const hero = (x: number, y: number, s: number, col: string) => {
    g.lineJoin = 'round'
    g.lineWidth = 7
    g.strokeStyle = '#12031a'
    // torso
    rr(g, x - s * 1.05, y + s * 0.9, s * 2.1, s * 3, s * 0.4)
    g.fillStyle = col
    g.fill()
    g.stroke()
    // chest diamond
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(x, y + s * 1.05)
    g.lineTo(x + s * 0.55, y + s * 1.6)
    g.lineTo(x, y + s * 2.15)
    g.lineTo(x - s * 0.55, y + s * 1.6)
    g.closePath()
    g.fill()
    g.stroke()
    // helmet
    rr(g, x - s * 0.8, y - s * 0.95, s * 1.6, s * 1.95, [s * 0.8, s * 0.8, s * 0.35, s * 0.35])
    g.fillStyle = col
    g.fill()
    g.stroke()
    g.fillStyle = 'rgba(255,255,255,0.28)'
    g.beginPath()
    g.ellipse(x - s * 0.35, y - s * 0.55, s * 0.18, s * 0.3, -0.5, 0, Math.PI * 2)
    g.fill()
    // visor
    g.fillStyle = '#0d0716'
    g.beginPath()
    g.moveTo(x - s * 0.66, y - s * 0.18)
    g.lineTo(x + s * 0.66, y - s * 0.18)
    g.lineTo(x + s * 0.5, y + s * 0.22)
    g.lineTo(x + s * 0.13, y + s * 0.22)
    g.lineTo(x, y + s * 0.75)
    g.lineTo(x - s * 0.13, y + s * 0.22)
    g.lineTo(x - s * 0.5, y + s * 0.22)
    g.closePath()
    g.fill()
  }
  hero(W / 2 - 280, 640, 64, '#ff4fb0')
  hero(W / 2 + 280, 640, 64, '#21c36b')
  hero(W / 2 - 150, 600, 76, '#2f6bff')
  hero(W / 2 + 150, 600, 76, P.yellow)
  hero(W / 2, 560, 92, '#e8213b')

  g.textAlign = 'center'
  g.lineJoin = 'round'
  displayFont(g, 170, 'HERO', W * 0.86)
  g.lineWidth = 22
  g.strokeStyle = '#12031a'
  g.strokeText('HERO', W / 2, 190)
  g.fillStyle = P.yellow
  g.fillText('HERO', W / 2, 190)
  displayFont(g, 150, 'SQUAD', W * 0.9)
  g.strokeText('SQUAD', W / 2, 330)
  g.fillStyle = P.red
  g.fillText('SQUAD', W / 2, 330)

  g.fillStyle = P.red
  g.fillRect(0, H - 120, W, 84)
  displayFont(g, 56, 'PROTECT THE CODEBASE!', W * 0.92)
  g.fillStyle = '#fff'
  g.fillText('PROTECT THE CODEBASE!', W / 2, H - 58)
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

export function rugTexture() {
  const W = 1024
  const H = 800
  const { c, g } = make(W, H)
  g.fillStyle = '#140a20'
  rr(g, 0, 0, W, H, 90)
  g.fill()
  const rings: [number, string, number][] = [
    [26, P.red, 16],
    [96, P.magenta, 14],
    [166, P.purple, 12],
  ]
  for (const [inset, col, lw] of rings) {
    g.shadowColor = col
    g.shadowBlur = 24
    g.strokeStyle = col
    g.lineWidth = lw
    rr(g, inset, inset, W - inset * 2, H - inset * 2, Math.max(16, 90 - inset * 0.4))
    g.stroke()
  }
  g.shadowBlur = 0
  // checker centre
  g.fillStyle = '#1d0f2e'
  rr(g, 236, 236, W - 472, H - 472, 30)
  g.fill()
  const t = toTex(c)
  return t
}

export function floorTexture() {
  const { c, g } = make(512, 512)
  g.fillStyle = '#120a1d'
  g.fillRect(0, 0, 512, 512)
  g.strokeStyle = '#1e1131'
  g.lineWidth = 3
  for (let i = 0; i <= 512; i += 128) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i, 512)
    g.stroke()
    g.beginPath()
    g.moveTo(0, i)
    g.lineTo(512, i)
    g.stroke()
  }
  const t = toTex(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(2.5, 2.5)
  return t
}

export function keyboardTexture() {
  const { c, g } = make(512, 160)
  g.fillStyle = '#050308'
  g.fillRect(0, 0, 512, 160)
  const grad = g.createLinearGradient(0, 0, 512, 0)
  grad.addColorStop(0, P.magenta)
  grad.addColorStop(0.5, P.purple)
  grad.addColorStop(1, P.red)
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 15; col++) {
      if (row === 4 && col > 3 && col < 11) continue
      g.fillStyle = grad
      g.globalAlpha = 0.85
      rr(g, 10 + col * 33, 10 + row * 29, 28, 24, 4)
      g.fill()
    }
  }
  g.globalAlpha = 1
  rr(g, 10 + 4 * 33, 10 + 4 * 29, 33 * 7 - 5, 24, 4)
  g.fillStyle = grad
  g.fill()
  return toTex(c)
}

/** Looping gradient for RGB strips; scroll `offset.x` to make the colours flow. */
export function ledStripTexture() {
  const { c, g } = make(512, 4)
  const grad = g.createLinearGradient(0, 0, 512, 0)
  const stops = [P.magenta, P.red, P.purple, P.pink, P.magenta]
  stops.forEach((col, i) => grad.addColorStop(i / (stops.length - 1), col))
  g.fillStyle = grad
  g.fillRect(0, 0, 512, 4)
  const t = toTex(c)
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** The page background behind the diorama: a dark room with a magenta haze. */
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
