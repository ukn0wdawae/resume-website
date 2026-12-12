// Small helpers shared by the arcade-room scene: palette, easing, materials and the glow registry
// that drives the "lights power on" moment of the intro.
import * as THREE from 'three'

export const P = {
  bg: '#0c0c0e',
  wall: '#2c2e31',
  wallEdge: '#242629',
  maroon: '#781717',
  crimson: '#ac1f19',
  red: '#ed3022',
  ember: '#ff5833',
  copper: '#de8453',
  warm: '#ffddae',
  orange: '#ff8a1f',
  yellow: '#ffce65',
  cyan: '#88d6ee',
  skin: '#f2c29b',
} as const

export const DISPLAY_FONT = "'Geist', sans-serif"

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
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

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

  /** Sets each item according to its delay in the intro. */
  update(levelFor: (delay: number) => number) {
    for (const it of this.items) it.apply(levelFor(it.delay))
  }
}
