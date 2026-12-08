// Streams every authored asset (rigged people, mocap clips, cars, trees, props, HDR skies, PBR
// textures) with byte-accurate progress. A file that fails to load is skipped rather than
// fatal: the campus still opens, just without that asset. Sources: src/pages/credits.astro
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import type { LightPresetName, QualityTier } from './constants'
import LITE_FILES from './lite-manifest.json'

const BASE = '/world-assets/'

/** Files in the phone pack, with sizes in KB. Anything absent is simply not used on phones. */
const LITE: Record<string, number> = LITE_FILES

export type CarId = 'concept' | 'ev' | 'gt' | 'hyper'
export type TreeId = 'oak' | 'ash' | 'aspen'
export type PropId =
  | 'cafe'
  | 'lamp'
  | 'hydrant'
  | 'planter'
  | 'shrub'
  | 'flowers'
  | 'pot'
export type FurnitureId =
  | 'armchair'
  | 'boombox'
  | 'bust'
  | 'cabinet'
  | 'ceilinglamp'
  | 'chalkboard'
  | 'circuit'
  | 'coffeecart'
  | 'coffeetable'
  | 'desk'
  | 'desklamp'
  | 'drillpress'
  | 'extinguisher'
  | 'generator'
  | 'horse'
  | 'industriallamp'
  | 'lounge'
  | 'microscope'
  | 'projector'
  | 'schoolchair'
  | 'schooldesk'
  | 'sofa'
  | 'steelshelf'
  | 'stool'
  | 'succulent'
  | 'toolbox'
  | 'toolchest'
  | 'vase'
  | 'vice'
  | 'videocam'
  | 'weldcart'
  | 'whale'
  | 'pot'
export type SurfaceId =
  | 'asphalt'
  | 'paver'
  | 'grass'
  | 'brick'
  | 'stone'
  | 'wood'
  | 'oak'
  | 'parquet'

/** Which mocap set an avatar's proportions were captured for. */
export type MocapSet = 'm' | 'f'

/** Approximate download size in KB, used only to weight the progress bar. */
const PEOPLE: { id: string; set: MocapSet; kb: number }[] = [
  { id: 'p02', set: 'm', kb: 694 },
  { id: 'p08', set: 'f', kb: 727 },
  { id: 'p03', set: 'm', kb: 616 },
  { id: 'p11', set: 'f', kb: 566 },
  { id: 'p05', set: 'm', kb: 453 },
  { id: 'p07', set: 'f', kb: 688 },
  { id: 'p01', set: 'm', kb: 589 },
  { id: 'p10', set: 'f', kb: 691 },
  { id: 'p04', set: 'm', kb: 568 },
  { id: 'p09', set: 'f', kb: 729 },
  { id: 'p06', set: 'm', kb: 567 },
  { id: 'p12', set: 'f', kb: 647 },
  { id: 'p13', set: 'm', kb: 434 },
  { id: 'p14', set: 'f', kb: 875 },
  { id: 'p15', set: 'm', kb: 596 },
  { id: 'p16', set: 'f', kb: 735 },
  { id: 'p17', set: 'm', kb: 794 },
  { id: 'p18', set: 'f', kb: 668 },
  { id: 'w01', set: 'm', kb: 809 },
  { id: 'w02', set: 'm', kb: 516 },
  { id: 'w03', set: 'f', kb: 548 },
]

/** Avatar the visitor controls in Walker mode. Swap for any id in `people/`. */
const PLAYER = { id: 'player', set: 'm' as MocapSet, kb: 1160 }

const CARS: [CarId, number][] = [
  ['concept', 1270],
  ['ev', 941],
  ['gt', 1019],
  ['hyper', 1107],
]
const TREES: [TreeId, number][] = [
  ['oak', 391],
  ['ash', 389],
  ['aspen', 249],
]
const PROPS: [PropId, number][] = [
  ['cafe', 466],
  ['lamp', 264],
  ['hydrant', 259],
  ['planter', 395],
  ['shrub', 225],
  ['flowers', 307],
  ['pot', 677],
]
const FURNITURE: [FurnitureId, number][] = [
  ['armchair', 139],
  ['boombox', 222],
  ['bust', 308],
  ['cabinet', 393],
  ['ceilinglamp', 54],
  ['chalkboard', 93],
  ['circuit', 304],
  ['coffeecart', 522],
  ['coffeetable', 77],
  ['desk', 196],
  ['desklamp', 179],
  ['drillpress', 461],
  ['extinguisher', 211],
  ['horse', 284],
  ['industriallamp', 184],
  ['lounge', 293],
  ['projector', 144],
  ['schoolchair', 87],
  ['schooldesk', 74],
  ['sofa', 173],
  ['steelshelf', 167],
  ['succulent', 194],
  ['toolbox', 161],
  ['toolchest', 312],
  ['vase', 78],
  ['vice', 147],
  ['videocam', 237],
  ['weldcart', 324],
  ['whale', 131],
]
const SURFACES: [SurfaceId, number][] = [
  ['asphalt', 1670],
  ['paver', 1531],
  ['grass', 2102],
  ['brick', 665],
  ['stone', 162],
  ['wood', 330],
  ['oak', 140],
  ['parquet', 169],
]
const SKIES: [LightPresetName, number][] = [
  ['golden', 76],
  ['morning', 154],
  ['night', 364],
]

const PEOPLE_BY_TIER: Record<QualityTier, number> = {
  high: 21,
  balanced: 14,
  fast: 5,
}

export interface PersonAsset {
  id: string
  set: MocapSet
  gltf: GLTF
}

export interface SurfaceTextures {
  map: THREE.Texture
  normalMap: THREE.Texture | null
  /** Packed ambient occlusion / roughness / metalness */
  arm: THREE.Texture | null
}

export interface WorldAssets {
  people: PersonAsset[]
  player: PersonAsset | null
  clips: Map<string, THREE.AnimationClip>
  cars: Map<CarId, THREE.Group>
  trees: Map<TreeId, THREE.Group>
  /** Flat cut-outs of the same species, for the distant tree line */
  farTrees: THREE.Texture[]
  props: Map<PropId, THREE.Group>
  furniture: Map<FurnitureId, THREE.Group>
  surfaces: Map<SurfaceId, SurfaceTextures>
  skies: Partial<Record<LightPresetName, THREE.Texture>>
  failed: string[]
  dispose: () => void
}

/** A world with nothing loaded yet: the architecture still builds, in plain materials. */
export function emptyWorldAssets(): WorldAssets {
  return {
    people: [],
    player: null,
    clips: new Map(),
    cars: new Map(),
    trees: new Map(),
    farTrees: [],
    props: new Map(),
    furniture: new Map(),
    surfaces: new Map(),
    skies: {},
    failed: [],
    dispose() {},
  }
}

export interface LoadProgress {
  /** 0..1 */
  ratio: number
  label: string
}

async function fetchBytes(
  path: string,
  signal: AbortSignal,
  onBytes: (n: number) => void,
): Promise<ArrayBuffer> {
  const res = await fetch(BASE + path, { signal })
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  if (!res.body) return res.arrayBuffer()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    total += value.byteLength
    onBytes(value.byteLength)
  }
  const out = new Uint8Array(total)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.byteLength
  }
  return out.buffer
}

async function decodeTexture(
  bytes: ArrayBuffer,
  srgb: boolean,
): Promise<THREE.Texture> {
  const bitmap = await createImageBitmap(
    new Blob([bytes], { type: 'image/webp' }),
    {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    },
  )
  const tex = new THREE.Texture(bitmap)
  tex.flipY = false
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

/** Every GPU resource reachable from `root`, so a scene can be freed on unmount. */
function disposeScene(root: THREE.Object3D) {
  // Parts welded together for instancing (see `mergedParts`)
  for (const g of (root.userData.weldedGeometry ?? []) as THREE.BufferGeometry[])
    g.dispose()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of mats) {
      for (const v of Object.values(m)) {
        if (v instanceof THREE.Texture) v.dispose()
      }
      m.dispose()
    }
  })
}

export async function loadWorldAssets(
  tier: QualityTier,
  lite: boolean,
  maxAnisotropy: number,
  signal: AbortSignal,
  onProgress: (p: LoadProgress) => void,
): Promise<WorldAssets> {
  const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

  const assets: WorldAssets = {
    ...emptyWorldAssets(),
    dispose() {
      for (const p of assets.people) disposeScene(p.gltf.scene)
      if (assets.player) disposeScene(assets.player.gltf.scene)
      for (const m of [
        assets.cars,
        assets.trees,
        assets.props,
        assets.furniture,
      ]) {
        for (const g of m.values()) disposeScene(g)
      }
      for (const s of assets.surfaces.values()) {
        s.map.dispose()
        s.normalMap?.dispose()
        s.arm?.dispose()
      }
      for (const t of Object.values(assets.skies)) t.dispose()
      for (const t of assets.farTrees) t.dispose()
    },
  }

  interface Job {
    kb: number
    label: string
    run: (onBytes: (n: number) => void) => Promise<void>
  }
  const jobs: Job[] = []

  /**
   * Resolves a file to its phone version, or null when phones go without it. `preferLite` asks for
   * the lighter version on any device, keeping the full one where no lighter one exists.
   */
  const pick = (
    path: string,
    kb: number,
    key = path.replace(/\.\w+$/, ''),
    preferLite = false,
  ) => {
    if (!lite && !preferLite) return { path, kb }
    if (key in LITE) return { path: `lite/${path}`, kb: LITE[key] }
    return lite ? null : { path, kb }
  }
  const glb = (
    path: string,
    kb: number,
    label: string,
    done: (g: GLTF) => void,
    preferLite = false,
  ) => {
    const file = pick(path, kb, undefined, preferLite)
    if (!file) return
    jobs.push({
      kb: file.kb,
      label,
      run: async (onBytes) => {
        const bytes = await fetchBytes(file.path, signal, onBytes)
        const gltf = await gltfLoader.parseAsync(bytes, '')
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh
          if (!mesh.isMesh) return
          // Static props only: instancing cannot carry morph targets
          mesh.geometry.morphAttributes = {}
          const m = mesh.material as THREE.MeshStandardMaterial
          for (const t of [m.map, m.normalMap, m.roughnessMap]) {
            if (t) t.anisotropy = Math.min(8, maxAnisotropy)
          }
          cheapGlass(m)
        })
        done(gltf)
      },
    })
  }

  for (const [id, kb] of SKIES) {
    const file = pick(`sky/${id}.webp`, kb)
    if (!file) continue
    jobs.push({
      kb: file.kb,
      label: 'Sky & light',
      run: async (onBytes) => {
        const tex = await decodeTexture(
          await fetchBytes(file.path, signal, onBytes),
          true,
        )
        tex.wrapS = THREE.RepeatWrapping
        tex.generateMipmaps = false
        tex.minFilter = THREE.LinearFilter
        assets.skies[id] = tex
      },
    })
  }

  for (const [id, kb] of SURFACES) {
    const base = lite ? 'lite/tex' : 'tex'
    jobs.push({
      kb: lite ? LITE[`tex/${id}`] : kb,
      label: 'Streets & stone',
      run: async (onBytes) => {
        const load = async (k: 'c' | 'n' | 'a') => {
          const t = await decodeTexture(
            await fetchBytes(`${base}/${id}_${k}.webp`, signal, onBytes),
            k === 'c',
          )
          t.wrapS = t.wrapT = THREE.RepeatWrapping
          t.anisotropy = lite ? Math.min(4, maxAnisotropy) : maxAnisotropy
          return t
        }
        const [map, normalMap, arm] = await Promise.all([
          load('c'),
          lite ? null : load('n'),
          lite ? null : load('a'),
        ])
        assets.surfaces.set(id, { map, normalMap, arm })
      },
    })
  }

  glb('people/anims.glb', 2545, 'Motion capture', (g) => {
    for (const c of g.animations) assets.clips.set(c.name, c)
  })
  glb(`people/${PLAYER.id}.glb`, PLAYER.kb, 'Characters', (gltf) => {
    assets.player = { id: PLAYER.id, set: PLAYER.set, gltf }
  })
  // Keep the authored order regardless of which download finishes first
  const people: (PersonAsset | undefined)[] = []
  const castList = lite ? PEOPLE : PEOPLE.slice(0, PEOPLE_BY_TIER[tier])
  castList.forEach((p, i) => {
    glb(`people/${p.id}.glb`, p.kb, 'Characters', (gltf) => {
      people[i] = { id: p.id, set: p.set, gltf }
    })
  })
  for (const [id, kb] of CARS) {
    glb(`cars/${id}.glb`, kb, 'Vehicles', (g) => assets.cars.set(id, g.scene))
  }
  // Street trees are the largest share of every frame's triangles; below the top tier, the
  // phone-weight models (about a third of the geometry) are indistinguishable at street distance
  for (const [id, kb] of TREES) {
    glb(
      `trees/${id}.glb`,
      kb,
      'Trees',
      (g) => assets.trees.set(id, g.scene),
      tier !== 'high',
    )
  }
  for (const id of ['oak', 'ash']) {
    const file = pick(`trees/${id}_far.webp`, 90)
    if (!file) continue
    jobs.push({
      kb: file.kb,
      label: 'Trees',
      run: async (onBytes) => {
        const t = await decodeTexture(
          await fetchBytes(file.path, signal, onBytes),
          true,
        )
        t.anisotropy = 4
        assets.farTrees.push(t)
      },
    })
  }
  for (const [id, kb] of PROPS) {
    glb(`props/${id}.glb`, kb, 'Street furniture', (g) =>
      assets.props.set(id, g.scene),
    )
  }

  if (lite || tier !== 'fast') {
    for (const [id, kb] of FURNITURE) {
      glb(`furniture/${id}.glb`, kb, 'Interiors', (g) => {
        // Indoors sees only a slice of the sky
        g.scene.traverse((o) => {
          const m = (o as THREE.Mesh).material as
            | THREE.MeshStandardMaterial
            | undefined
          if (m) m.envMapIntensity = 0.62
        })
        assets.furniture.set(id, g.scene)
      })
    }
  }

  const totalKb = jobs.reduce((a, j) => a + j.kb, 0)
  let doneKb = 0
  const inflight = new Map<Job, number>()
  const report = (label: string) => {
    let partial = 0
    for (const v of inflight.values()) partial += v
    onProgress({ ratio: Math.min(1, (doneKb + partial) / totalKb), label })
  }

  await Promise.all(
    jobs.map(async (job) => {
      inflight.set(job, 0)
      try {
        await job.run((n) => {
          // Downloading is 80% of a job's weight; decoding is the rest
          const next = (inflight.get(job) ?? 0) + (n / 1024) * 0.8
          inflight.set(job, Math.min(next, job.kb * 0.8))
          report(job.label)
        })
      } catch (err) {
        if (signal.aborted) return
        assets.failed.push(job.label)
        console.warn('[campus] asset skipped:', err)
      } finally {
        inflight.delete(job)
        doneKb += job.kb
        report(job.label)
      }
    }),
  )

  assets.people = people.filter((p): p is PersonAsset => Boolean(p))
  const pot = assets.props.get('pot')
  if (pot) assets.furniture.set('pot', pot)
  return assets
}

/**
 * Turns refractive glass into plain see-through glass. One transmissive surface on screen makes
 * three.js render the whole opaque scene a second time, which tripled the GPU time of the Foundry.
 */
export function cheapGlass(material: THREE.Material) {
  const m = material as THREE.MeshPhysicalMaterial
  if (!m.isMeshPhysicalMaterial || !(m.transmission > 0)) return
  m.opacity = Math.min(m.opacity, 1 - 0.65 * m.transmission)
  m.transmission = 0
  m.transparent = true
  m.depthWrite = false
  m.needsUpdate = true
}
