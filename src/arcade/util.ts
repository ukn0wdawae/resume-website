// Small helpers shared by the arcade-room scene: palette, easing, materials and the glow registry
// that drives the "lights power on" moment of the intro.
import * as THREE from 'three'

export const P = {
  bg: '#07030d',
  wall: '#251142',
  wallEdge: '#2a1247',
  floor: '#100819',
  ink: '#0c0912',
  purple: '#8b2cff',
  violet: '#b06bff',
  magenta: '#ff2bd6',
  pink: '#ff5fa8',
  red: '#ff2a4f',
  crimson: '#c3123a',
  orange: '#ff8a1f',
  yellow: '#ffd23f',
  cyan: '#38e8ff',
  skin: '#f2c29b',
} as const

export const DISPLAY_FONT = "'Comic Neue', 'Comic Sans MS', 'Chalkboard SE', cursive"

/** Bold display lettering on a canvas, shrunk if `text` would run wider than `maxWidth` */
export function displayFont(g: CanvasRenderingContext2D, px: number, text?: string, maxWidth?: number) {
  g.font = `700 ${px}px ${DISPLAY_FONT}`
  if (!text || !maxWidth) return
  const w = g.measureText(text).width
  if (w > maxWidth) g.font = `700 ${Math.floor((px * maxWidth) / w)}px ${DISPLAY_FONT}`
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

/** Seeded random, so procedural detail looks the same on every visit. */
export function rng(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

export function std(
  color: THREE.ColorRepresentation,
  roughness = 0.6,
  metalness = 0,
  extra: THREE.MeshStandardMaterialParameters = {},
) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
}

export function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  { cast = true, receive = true } = {},
) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = cast
  m.receiveShadow = receive
  return m
}

/** On-off stutter of a neon tube warming up; `s` is seconds since it was switched on. */
export function flicker(s: number): number {
  if (s <= 0) return 0
  if (s >= 0.6) return 1
  const steps: [number, number][] = [
    [0.05, 1],
    [0.11, 0],
    [0.15, 0.85],
    [0.25, 0.08],
    [0.3, 1],
    [0.38, 0.3],
    [0.6, 1],
  ]
  for (const [end, v] of steps) if (s < end) return v
  return 1
}

type GlowItem = { apply: (level: number) => void; delay: number }

/**
 * Everything that lights up when the room powers on. Each item remembers its full brightness and
 * when (seconds into the power-on) it should switch on.
 */
export class GlowRegistry {
  private items: GlowItem[] = []

  /** An unlit material that blooms: colour is pushed past 1 so the bloom pass picks it up. */
  neon(color: THREE.ColorRepresentation, intensity: number, delay: number, extra: THREE.MeshBasicMaterialParameters = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, ...extra })
    this.basic(mat, intensity, delay)
    return mat
  }

  basic(mat: THREE.MeshBasicMaterial, intensity: number, delay: number) {
    const base = mat.color.clone()
    const apply = (l: number) => mat.color.copy(base).multiplyScalar(intensity * l)
    apply(1)
    this.items.push({ apply, delay })
  }

  emissive(mat: THREE.MeshStandardMaterial, intensity: number, delay: number) {
    const apply = (l: number) => (mat.emissiveIntensity = intensity * l)
    apply(1)
    this.items.push({ apply, delay })
  }

  light(light: THREE.Light, delay: number) {
    const base = light.intensity
    this.items.push({ apply: (l) => (light.intensity = base * l), delay })
  }

  custom(apply: (level: number) => void, delay: number) {
    this.items.push({ apply, delay })
  }

  /** Sets every item from its delay, e.g. `d => flicker(t - d)`. */
  update(levelFor: (delay: number) => number) {
    for (const it of this.items) it.apply(levelFor(it.delay))
  }
}
