// Every shared architectural material, plus a couple of builders used all over the street.
import * as THREE from 'three'
import type { WorldAssets } from './assets'
import { canvasTex, Kit, place } from './kit'
import { facadeMaterial, surfaceMaterial, waterMaterial } from './materials'

export type Track = <T extends { dispose: () => void }>(r: T) => T

export function createPalette(assets: WorldAssets, track: Track) {
  const surf = (id: Parameters<typeof assets.surfaces.get>[0]) =>
    assets.surfaces.get(id)
  const std = (o: THREE.MeshStandardMaterialParameters) =>
    track(new THREE.MeshStandardMaterial(o))
  const glow = (color: string, emissive: string, intensity: number) =>
    std({ color, emissive, emissiveIntensity: intensity, roughness: 0.3 })

  return {
    grass: track(
      surfaceMaterial(surf('grass'), '#4e6935', {
        tile: 3.4,
        color: '#8aa35a',
        macro: 0.38,
        normalScale: 0.8,
        envMapIntensity: 0.6,
        sheen: 0.06,
      }),
    ),
    paver: track(
      surfaceMaterial(surf('paver'), '#b9b2a6', {
        tile: 2.6,
        color: '#f3ece2',
        macro: 0.22,
        normalScale: 0.9,
      }),
    ),
    asphalt: track(
      surfaceMaterial(surf('asphalt'), '#2d2f33', {
        tile: 4.2,
        color: '#6a6c70',
        macro: 0.4,
        normalScale: 1.1,
        roughness: 0.94,
      }),
    ),
    stone: track(
      surfaceMaterial(surf('stone'), '#e0d8ca', {
        tile: 2.8,
        color: '#eef0f4',
        normalScale: 0.8,
      }),
    ),
    concrete: track(
      surfaceMaterial(surf('stone'), '#b9bcc0', {
        tile: 3.4,
        color: '#a7adb6',
        normalScale: 0.8,
      }),
    ),
    darkStone: track(
      surfaceMaterial(surf('stone'), '#3a3c40', {
        tile: 2.2,
        color: '#4a4c50',
        roughness: 1,
        envMapIntensity: 0.5,
      }),
    ),
    brick: track(
      surfaceMaterial(surf('brick'), '#8b4a39', {
        tile: 1.7,
        color: '#d0b3a6',
        normalScale: 1.2,
      }),
    ),
    paleBrick: track(
      surfaceMaterial(surf('brick'), '#b79a82', {
        tile: 1.7,
        color: '#ffe9cf',
        normalScale: 1.1,
      }),
    ),
    wood: track(
      surfaceMaterial(surf('wood'), '#8c5a3c', { tile: 1.4, color: '#d8b48e' }),
    ),
    // Interior finishes see only a slice of the sky, so they lean on the room's own lights
    oak: track(
      surfaceMaterial(surf('oak'), '#a9794a', {
        tile: 1.3,
        color: '#e9c79a',
        envMapIntensity: 0.6,
      }),
    ),
    floorWood: track(
      surfaceMaterial(surf('parquet'), '#9a7350', {
        tile: 1.6,
        color: '#e3c79f',
        roughness: 0.62,
        flatRoughness: true,
        envMapIntensity: 0.4,
      }),
    ),
    floorStone: track(
      surfaceMaterial(surf('paver'), '#b8b0a2', {
        tile: 1.5,
        color: '#cfc6b8',
        roughness: 0.6,
        envMapIntensity: 0.5,
      }),
    ),
    floorConcrete: track(
      surfaceMaterial(surf('stone'), '#8d9094', {
        tile: 3.2,
        color: '#8b8e92',
        roughness: 0.6,
        envMapIntensity: 0.55,
      }),
    ),
    plaster: std({ color: '#d9d0c2', roughness: 0.95, envMapIntensity: 0.5 }),
    roomBrick: track(
      surfaceMaterial(surf('brick'), '#8b4a39', {
        tile: 1.7,
        color: '#d6bcae',
        normalScale: 1.2,
        envMapIntensity: 0.5,
      }),
    ),
    plasterDark: std({ color: '#3b4148', roughness: 0.9 }),
    canopy: std({ color: '#1d2025', roughness: 0.95 }),
    soil: std({ color: '#2a211a', roughness: 1 }),
    darkSteel: std({ color: '#1b1f25', metalness: 0.78, roughness: 0.42 }),
    steel: std({ color: '#6d747b', metalness: 0.55, roughness: 0.52 }),
    aluminum: std({ color: '#cfd5db', metalness: 0.88, roughness: 0.28 }),
    bronze: std({ color: '#6a5037', metalness: 0.8, roughness: 0.36 }),
    brass: track(
      new THREE.MeshPhysicalMaterial({
        color: '#c9913f',
        metalness: 1,
        roughness: 0.18,
        clearcoat: 0.4,
      }),
    ),
    white: std({ color: '#f3f1ec', roughness: 0.45 }),
    black: std({ color: '#0d0f12', roughness: 0.5 }),
    stripe: std({ color: '#d8d6cf', roughness: 0.8 }),
    rubber: std({ color: '#1c1d1f', roughness: 0.9 }),
    lampGlobe: glow('#fff6e5', '#ffcf86', 0.35),
    cyan: glow('#38bdf8', '#38bdf8', 0.6),
    amber: glow('#fbbf24', '#f59e0b', 0.6),
    ceilingGlow: glow('#fffbeb', '#ffe9c4', 1.2),
    water: track(waterMaterial()),
    /** Real, see-through shopfront glass */
    glass: track(
      new THREE.MeshPhysicalMaterial({
        // Black body: the pane contributes reflections only, so low sun never turns it milky
        color: '#000000',
        transparent: true,
        opacity: 0.13,
        roughness: 0.02,
        metalness: 0,
        specularIntensity: 1,
        envMapIntensity: 1.7,
        depthWrite: false,
      }),
    ),
    // Curtain walls with a room behind every pane (see `facadeMaterial`)
    pavilionGlass: track(
      facadeMaterial({ cell: [2.2, 2.85], frame: '#2c241b', glass: '#8c98a1' }),
    ),
    towerGlass: track(
      facadeMaterial({
        cell: [1.825, 3.55],
        frame: '#1a2129',
        glass: '#6f8ba6',
      }),
    ),
    cloisterGlass: track(
      facadeMaterial({ cell: [1.65, 3.2], frame: '#2b2521', spandrel: 0.1 }),
    ),
    pressGlass: track(
      facadeMaterial({
        cell: [2.45, 2.95],
        frame: '#262a30',
        glass: '#8d9aa6',
      }),
    ),
    cityGlass: track(
      facadeMaterial({ cell: [2.4, 3.6], frame: '#39404a', glass: '#748698' }),
    ),
    windowGlass: track(
      facadeMaterial({
        cell: [0.9, 3.2],
        frame: '#1e1a17',
        glass: '#8494a3',
        spandrel: 0,
      }),
    ),
  }
}

export type Palette = ReturnType<typeof createPalette>

/** A box resting on `y0`, added to `parent`. */
export function addBox(
  parent: THREE.Object3D,
  track: Track,
  mat: THREE.Material,
  size: [number, number, number],
  pos: [number, number, number],
  opts: { cast?: boolean; receive?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(track(new THREE.BoxGeometry(...size)), mat)
  m.position.set(...pos)
  m.castShadow = opts.cast !== false
  m.receiveShadow = opts.receive !== false
  parent.add(m)
  return m
}

/** Quiet architectural sign panel. */
export function makeSign(
  track: Track,
  text: string,
  sub: string,
  accent: string,
  w = 6.4,
  h = 1.35,
): THREE.Mesh {
  const tex = track(
    canvasTex(1024, 224, (ctx, cw, ch) => {
      ctx.fillStyle = '#14171b'
      ctx.fillRect(0, 0, cw, ch)
      ctx.scale(cw / 512, ch / 112)
      ctx.fillStyle = accent
      ctx.fillRect(22, 26, 4, 60)
      ctx.fillStyle = '#f6f3ec'
      ctx.font = '600 31px Geist, system-ui, sans-serif'
      ctx.fillText(text, 42, sub ? 55 : 67)
      ctx.fillStyle = '#9aa0a8'
      ctx.font = '500 15px "Geist Mono", ui-monospace, monospace'
      ctx.fillText(sub, 42, 83)
    }),
  )
  const mat = track(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.45,
      roughness: 0.35,
    }),
  )
  const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, 0.16)), mat)
  mesh.castShadow = true
  return mesh
}

/** Recessed sash windows with stone lintels and sills on the faces of a brick block. */
export function addBrickWindows(
  parent: THREE.Object3D,
  track: Track,
  mats: Palette,
  o: {
    /** Block size, centred on (cx, cz) */
    w: number
    d: number
    cx?: number
    cz?: number
    yBase: number
    ww: number
    wh: number
    pitch: number
    faces: ('+x' | '-x' | '+z' | '-z')[]
    skip?: (u: number) => boolean
  },
) {
  const glassGeo = track(new THREE.BoxGeometry(1, 1, 0.1))
  const lintelGeo = track(new THREE.BoxGeometry(1, 0.22, 0.2))
  const sillGeo = track(new THREE.BoxGeometry(1, 0.1, 0.26))
  const kit = new Kit()
    .def('winGlass', glassGeo, mats.windowGlass, { cast: false })
    .def('winLintel', lintelGeo, mats.stone, { cast: false })
    .def('winSill', sillGeo, mats.stone, { cast: false })
  const cx = o.cx ?? 0
  const cz = o.cz ?? 0
  for (const f of o.faces) {
    const alongX = f[1] === 'z'
    const sign = f[0] === '+' ? 1 : -1
    const run = alongX ? o.w : o.d
    const off = (alongX ? o.d : o.w) / 2
    const n = Math.floor((run - 1.1) / o.pitch)
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * o.pitch
      if (o.skip?.(u)) continue
      const x = cx + (alongX ? u : sign * off)
      const z = cz + (alongX ? sign * off : u)
      const rot = alongX ? 0 : Math.PI / 2
      kit.add('winGlass', place(x, o.yBase + o.wh / 2, z, rot, o.ww, o.wh, 1))
      kit.add('winLintel', place(x, o.yBase + o.wh + 0.1, z, rot, o.ww + 0.36))
      kit.add('winSill', place(x, o.yBase - 0.04, z, rot, o.ww + 0.22))
    }
  }
  kit.build(parent as THREE.Group)
}
