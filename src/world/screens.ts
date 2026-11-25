// Artwork for every lit screen indoors: editors, dashboards, flow fields, page layouts.
import * as THREE from 'three'
import { canvasTex, rng } from './kit'

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void

const mono = (px: number) => `500 ${px}px "Geist Mono", ui-monospace, monospace`

const code =
  (seed: number): Draw =>
  (c, w, h) => {
    const r = rng(seed)
    c.fillStyle = '#0f1420'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#161d2c'
    c.fillRect(0, 0, w * 0.16, h)
    const hues = [
      '#7dd3fc',
      '#c4b5fd',
      '#86efac',
      '#fcd34d',
      '#f9a8d4',
      '#cbd5e1',
    ]
    for (let y = 22; y < h - 10; y += 17) {
      let x = w * 0.19 + Math.floor(r() * 4) * 20
      const n = 2 + Math.floor(r() * 5)
      for (let i = 0; i < n; i++) {
        const len = 18 + r() * 74
        if (x + len > w - 16) break
        c.fillStyle = hues[(r() * hues.length) | 0]
        c.globalAlpha = 0.88
        c.fillRect(x, y, len, 7)
        x += len + 9
      }
      c.globalAlpha = 0.4
      c.fillStyle = '#94a3b8'
      c.fillRect(w * 0.03, y, 20 + r() * 40, 6)
    }
    c.globalAlpha = 1
  }

const dashboard: Draw = (c, w, h) => {
  c.fillStyle = '#0b1120'
  c.fillRect(0, 0, w, h)
  const r = rng(77)
  const card = (
    x: number,
    y: number,
    cw: number,
    ch: number,
    title: string,
  ) => {
    c.fillStyle = '#131c30'
    c.fillRect(x, y, cw, ch)
    c.fillStyle = '#8fa3c2'
    c.font = mono(17)
    c.fillText(title, x + 16, y + 28)
  }
  card(20, 20, w * 0.58, h * 0.52, 'events / s')
  c.strokeStyle = '#38bdf8'
  c.lineWidth = 4
  c.beginPath()
  for (let i = 0; i <= 60; i++) {
    const x = 40 + (i / 60) * (w * 0.58 - 40)
    const y =
      20 +
      h * 0.4 -
      (Math.sin(i * 0.21) * 34 + Math.sin(i * 0.07) * 46 + r() * 16)
    if (i) c.lineTo(x, y)
    else c.moveTo(x, y)
  }
  c.stroke()
  card(w * 0.58 + 40, 20, w * 0.42 - 60, h * 0.52, 'consumer lag')
  for (let i = 0; i < 9; i++) {
    const bh = 30 + r() * h * 0.28
    c.fillStyle = i === 5 ? '#fbbf24' : '#34d399'
    c.fillRect(
      w * 0.58 + 64 + i * ((w * 0.42 - 110) / 9),
      20 + h * 0.48 - bh,
      22,
      bh,
    )
  }
  const kpis: [string, string][] = [
    ['p95', '41 ms'],
    ['uptime', '99.98%'],
    ['deploys', '12'],
    ['open PRs', '7'],
  ]
  kpis.forEach(([k, v], i) => {
    const x = 20 + i * ((w - 20) / 4)
    card(x, h * 0.52 + 40, (w - 100) / 4, h * 0.48 - 60, k)
    c.fillStyle = '#f1f5f9'
    c.font = '600 52px Geist, system-ui, sans-serif'
    c.fillText(v, x + 16, h * 0.82)
  })
}

const flow: Draw = (c, w, h) => {
  // Mach field of a converging-diverging nozzle
  const img = c.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w
      const wall = 0.2 + 0.26 * Math.pow(Math.abs(u - 0.42) * 1.9, 1.4)
      const v = Math.abs(y / h - 0.5)
      const i = (y * w + x) * 4
      if (v > wall) {
        img.data.set([18, 22, 30, 255], i)
        continue
      }
      const shock = u > 0.8 ? 0.45 : 0
      const m = Math.max(
        0,
        Math.min(1, u * 1.15 - (v / wall) ** 2 * 0.2 - shock),
      )
      const rr = Math.max(0, Math.min(1, 1.5 - Math.abs(m * 4 - 3)))
      const gg = Math.max(0, Math.min(1, 1.5 - Math.abs(m * 4 - 2)))
      const bb = Math.max(0, Math.min(1, 1.5 - Math.abs(m * 4 - 1)))
      img.data.set([rr * 235, gg * 225, bb * 235, 255], i)
    }
  }
  c.putImageData(img, 0, 0)
  c.fillStyle = '#e8edf5'
  c.font = mono(20)
  c.fillText('Mach number', 22, 36)
}

const pages: Draw = (c, w, h) => {
  c.fillStyle = '#14161a'
  c.fillRect(0, 0, w, h)
  const r = rng(31)
  for (let p = 0; p < 3; p++) {
    const x = 30 + p * ((w - 40) / 3)
    const pw = (w - 130) / 3
    c.fillStyle = '#f5f1e8'
    c.fillRect(x, 30, pw, h - 60)
    c.fillStyle = '#1a1a1a'
    c.fillRect(x + 18, 54, pw * 0.75, 22)
    c.fillRect(x + 18, 84, pw * 0.5, 22)
    c.fillStyle = ['#c2452d', '#2c5f8a', '#4a7a3f'][p]
    c.fillRect(x + 18, 126, pw - 36, h * 0.26)
    c.fillStyle = '#8b8b86'
    for (let y = 150 + h * 0.26; y < h - 56; y += 15) {
      c.fillRect(x + 18, y, (pw - 36) * (0.7 + r() * 0.3), 6)
    }
  }
}

const welcome: Draw = (c, w, h) => {
  const g = c.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#14213a')
  g.addColorStop(0.55, '#3a2b4a')
  g.addColorStop(1, '#8a4a2a')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  c.strokeStyle = 'rgba(255,255,255,0.12)'
  c.lineWidth = 2
  for (let i = 0; i < 26; i++) {
    c.beginPath()
    for (let x = 0; x <= w; x += 14) {
      const y =
        h * 0.62 + Math.sin(x * 0.006 + i * 0.35) * (26 + i * 5) + i * 5 - 60
      if (x) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
    c.stroke()
  }
  c.fillStyle = '#fff6e6'
  c.font = '600 74px Geist, system-ui, sans-serif'
  c.fillText('Manvith Reddy Dayam', 56, h * 0.36)
  c.font = '400 34px Geist, system-ui, sans-serif'
  c.fillStyle = 'rgba(255,246,230,0.75)'
  c.fillText('Software · Machine learning · Mechatronics', 58, h * 0.36 + 56)
}

const board: Draw = (c, w, h) => {
  c.fillStyle = '#22342c'
  c.fillRect(0, 0, w, h)
  const r = rng(5)
  c.fillStyle = 'rgba(255,255,255,0.035)'
  for (let i = 0; i < 90; i++) c.fillRect(r() * w, r() * h, 120 * r(), 10)
  c.fillStyle = '#e9efe6'
  c.strokeStyle = '#e9efe6'
  c.font = 'italic 44px "Instrument Serif", Georgia, serif'
  c.fillText('ρ ( ∂u/∂t + u·∇u ) = −∇p + μ∇²u', 46, 86)
  c.fillText('A / A*  =  f ( M, γ )', 46, 160)
  c.font = 'italic 36px "Instrument Serif", Georgia, serif'
  c.fillText('L(θ) = − Σ y log ŷ', 46, 240)
  c.fillText('θ ← θ − η ∇L', 46, 296)
  c.lineWidth = 3
  // A small network and a truss
  const nodes: [number, number][] = []
  for (const [x, n] of [
    [w * 0.6, 3],
    [w * 0.71, 4],
    [w * 0.82, 2],
  ]) {
    for (let i = 0; i < n; i++) nodes.push([x, 70 + i * 60 + (4 - n) * 26])
  }
  c.globalAlpha = 0.55
  for (const a of nodes) {
    for (const b of nodes) {
      if (b[0] > a[0] && b[0] - a[0] < w * 0.13) {
        c.beginPath()
        c.moveTo(a[0], a[1])
        c.lineTo(b[0], b[1])
        c.stroke()
      }
    }
  }
  c.globalAlpha = 1
  for (const [x, y] of nodes) {
    c.beginPath()
    c.arc(x, y, 13, 0, 7)
    c.fill()
  }
}

const WALLS: Draw[] = [welcome, dashboard, flow, pages]

export function createScreens(
  track: <T extends { dispose: () => void }>(r: T) => T,
) {
  const cache = new Map<string, THREE.MeshStandardMaterial>()
  const lit = (key: string, w: number, h: number, draw: Draw, glow: number) => {
    const hit = cache.get(key)
    if (hit) return hit
    const tex = track(canvasTex(w, h, draw))
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: '#05070a',
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: glow,
        roughness: 0.65,
        envMapIntensity: 0.4,
      }),
    )
    cache.set(key, mat)
    return mat
  }
  return {
    wall: (v: number) => lit(`wall${v % 4}`, 1024, 512, WALLS[v % 4], 0.95),
    monitor: (v: number) =>
      v % 4 === 3
        ? lit('mon-dash', 1024, 512, dashboard, 0.9)
        : v % 7 === 5
          ? lit('mon-pages', 1024, 512, pages, 0.8)
          : lit(`mon-code${v % 3}`, 512, 320, code(11 + (v % 3) * 17), 0.95),
    onAir: () =>
      lit(
        'onair',
        512,
        128,
        (c, w, h) => {
          c.fillStyle = '#5a0a10'
          c.fillRect(0, 0, w, h)
          c.fillStyle = '#ffd9d4'
          c.font = '700 84px Geist, system-ui, sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText('ON AIR', w / 2, h / 2 + 4)
        },
        1.5,
      ),
    board: () => {
      const hit = cache.get('board')
      if (hit) return hit
      const mat = track(
        new THREE.MeshStandardMaterial({
          map: track(canvasTex(1024, 384, board)),
          roughness: 0.95,
        }),
      )
      cache.set('board', mat)
      return mat
    },
  }
}
export type Screens = ReturnType<typeof createScreens>
