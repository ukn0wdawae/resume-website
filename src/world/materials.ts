// Material library: world-scaled PBR surfaces, interior-mapped curtain-wall glass, rippling
// water, and a helper that turns an authored GLB into GPU-instanced meshes.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chunkOf, floatGeometry } from './batch'
import type { SurfaceTextures } from './assets'
import { U } from './env'

// One NaN or runaway-bright pixel is smeared over the whole frame by bloom. Every built-in
// material ends in this chunk, so sanitise there once.
const GUARD = '/* campus-nan-guard */'
if (!THREE.ShaderChunk.opaque_fragment.includes(GUARD)) {
  THREE.ShaderChunk.opaque_fragment += `
  ${GUARD}
  if (!(dot(gl_FragColor.rgb, vec3(1.0)) >= 0.0)) gl_FragColor.rgb = vec3(0.0);
  gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(48.0));
  `
}

const HASH = `
float mHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x),
             mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`

export interface SurfaceOptions {
  /** Metres covered by one texture tile */
  tile: number
  color?: string
  normalScale?: number
  roughness?: number
  /** Breaks up visible tiling on large ground planes */
  macro?: number
  envMapIntensity?: number
  /** Ignore the scanned roughness and use `roughness` everywhere */
  flatRoughness?: boolean
  /** Scales highlights from the sun and sky; 0 is fully matte */
  sheen?: number
}

/**
 * PBR surface whose texel density is fixed in world metres, so a 2 m kerb and a 460 m lawn
 * both read at the right scale no matter how the underlying box was stretched.
 */
export function surfaceMaterial(
  tex: SurfaceTextures | undefined,
  fallbackColor: string,
  opts: SurfaceOptions,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: tex ? opts.color ?? '#ffffff' : fallbackColor,
    roughness: opts.roughness ?? 1,
    metalness: 0,
    envMapIntensity: opts.envMapIntensity ?? 1,
  })
  if (!tex) return mat
  mat.map = tex.map
  const cheap = renderBudget.lowPower || renderBudget.lite
  if (!cheap) {
    mat.normalMap = tex.normalMap
    if (!opts.flatRoughness) mat.roughnessMap = tex.arm
  }
  const ns = opts.normalScale ?? 1
  mat.normalScale.set(ns, ns)

  const macro = cheap ? 0 : opts.macro ?? 0
  mat.customProgramCacheKey = () =>
    `campus-surface-${macro > 0 ? 'm' : 'p'}${mat.normalMap ? 'n' : ''}${mat.roughnessMap ? 'r' : ''}`
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTile = { value: 1 / opts.tile }
    sh.uniforms.uMacro = { value: macro }
    sh.uniforms.uSheen = { value: opts.sheen ?? 1 }
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uTile;\nvarying vec2 vGround;',
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        {
          vec4 sp = vec4(position, 1.0);
          vec3 sn = normal;
          #ifdef USE_INSTANCING
            sp = instanceMatrix * sp;
            sn = mat3(instanceMatrix) * sn;
          #endif
          sp = modelMatrix * sp;
          sn = abs(normalize(mat3(modelMatrix) * sn));
          vec2 suv = sn.y > 0.55 ? sp.xz : (sn.x > sn.z ? sp.zy : sp.xy);
          vGround = suv;
          suv *= uTile;
          vMapUv = suv;
          #ifdef USE_NORMALMAP
            vNormalMapUv = suv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = suv;
          #endif
        }`,
      )
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <common>',
      `#include <common>\nuniform float uMacro, uSheen;\nvarying vec2 vGround;\n${HASH}`,
    )
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      reflectedLight.directSpecular *= uSheen;
      reflectedLight.indirectSpecular *= uSheen;`,
    )
    if (macro > 0) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
        // Second sample at an unrelated scale/rotation, mixed by low-frequency noise
        vec4 texA = texture2D(map, vMapUv);
        vec2 ruv = mat2(0.809, -0.588, 0.588, 0.809) * vMapUv * 0.41 + 0.37;
        vec4 texB = texture2D(map, ruv);
        float mixN = smoothstep(0.35, 0.65, mNoise(vGround * 0.11));
        diffuseColor *= mix(texA, texB, mixN * 0.65);
        float big = mNoise(vGround * 0.045) * 0.6 + mNoise(vGround * 0.19 + 7.0) * 0.4;
        diffuseColor.rgb *= 1.0 + (big - 0.5) * uMacro;
        `,
      )
    }
  }
  return mat
}

export interface FacadeOptions {
  /** Window bay width / storey height in metres */
  cell?: [number, number]
  /** Radius when wrapped around a cylinder; 0 for flat boxes */
  radius?: number
  frame?: string
  glass?: string
  /** Height of the opaque spandrel band, as a fraction of a storey */
  spandrel?: number
}

/** Set before building the world on machines without a GPU: swaps in single-sample shading. */
export const renderBudget = {
  lowPower: false,
  /** Phones and tablets: light asset pack, fewer bodies, cheaper shading */
  lite: false,
}

/**
 * Curtain-wall glass with interior mapping: every pane ray-marches a virtual room behind it, so
 * floors, back walls, desks and lit ceilings shift with true parallax as the camera moves.
 */
export function facadeMaterial(
  opts: FacadeOptions = {},
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 })
  mat.userData.objectSpace = true
  const cell = opts.cell ?? [1.9, 3.4]
  const lite = renderBudget.lowPower || renderBudget.lite
  if (lite) mat.defines = { ...mat.defines, FACADE_LITE: '' }
  mat.customProgramCacheKey = () => `campus-facade-v3${lite ? '-lite' : ''}`
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uNight: U.uNight,
      uCell: { value: new THREE.Vector2(cell[0], cell[1]) },
      uRadius: { value: opts.radius ?? 0 },
      uFrame: { value: new THREE.Color(opts.frame ?? '#23272e') },
      uGlass: { value: new THREE.Color(opts.glass ?? '#7f93a6') },
      uSpandrel: { value: opts.spandrel ?? 0.17 },
    })
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vFP; varying vec3 vFN; varying vec3 vFV; varying float vFY; varying float vFS;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        mat4 fm = modelMatrix;
        #ifdef USE_INSTANCING
          fm = modelMatrix * instanceMatrix;
        #endif
        vec3 fsc = vec3(length(fm[0].xyz), length(fm[1].xyz), length(fm[2].xyz));
        vFP = position * fsc;
        vFN = normal;
        vec4 fw = fm * vec4(position, 1.0);
        vec3 toCam = cameraPosition - fw.xyz;
        vFV = vec3(dot(toCam, fm[0].xyz / fsc.x), dot(toCam, fm[1].xyz / fsc.y), dot(toCam, fm[2].xyz / fsc.z));
        vFY = fw.y;
        vFS = fract(dot(fm[3].xyz, vec3(0.131, 0.373, 0.717)));`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNight, uRadius, uSpandrel; uniform vec2 uCell; uniform vec3 uFrame, uGlass;
        varying vec3 vFP; varying vec3 vFN; varying vec3 vFV; varying float vFY; varying float vFS;
        float gGlass = 0.0; vec3 gRoom = vec3(0.0); vec2 gTilt = vec2(0.0);
        ${HASH}
        float fLine(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, d); }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec3 fN = normalize(vFN);
        if (abs(fN.y) > 0.6) {
          diffuseColor.rgb = vec3(0.30, 0.30, 0.31);
        } else {
          vec3 fT = normalize(vec3(fN.z, 0.0, -fN.x));
          float fu = uRadius > 0.0 ? atan(fN.x, fN.z) * uRadius : dot(vFP, fT);
          vec2 fc = vec2(fu / uCell.x + 0.5, vFY / uCell.y);
          vec2 id = floor(fc) + floor(vec2(vFS * 91.0, vFS * 37.0));
          vec2 f = fract(fc);
          vec2 aa = max(fwidth(fc), vec2(1e-4));
          float far = smoothstep(0.18, 0.75, max(aa.x, aa.y));

          float mull = fLine(min(f.x, 1.0 - f.x), 0.030, aa.x);
          float trans = fLine(abs(f.y - 0.72), 0.010, aa.y);
          float slab = fLine(f.y, uSpandrel, aa.y);
          float frame = clamp(max(max(mull, trans), slab), 0.0, 1.0);
          frame = mix(frame, 0.24, far);
          gGlass = 1.0 - frame;

          #ifdef FACADE_LITE
          float on = step(mix(0.62, 0.36, uNight), mHash(id));
          gRoom = mix(vec3(0.04), vec3(0.30, 0.23, 0.15), on) * mix(0.35, 0.9, uNight) * gGlass;
          #else
          // ---- interior mapping: intersect the view ray with a room two bays wide
          vec3 V = normalize(vFV);
          vec3 r = vec3(-dot(V, fT), -V.y, max(dot(V, fN), 0.05));
          float rx = fc.x * 0.5;
          vec2 rid = vec2(floor(rx) + floor(vFS * 53.0), id.y);
          vec3 room = vec3(uCell.x * 2.0, uCell.y, 5.2);
          vec3 p = vec3(fract(rx) * room.x, f.y * room.y, 0.0);
          vec3 tt = vec3((r.x > 0.0 ? room.x - p.x : -p.x) / (abs(r.x) < 1e-4 ? 1e-4 : r.x),
                         (r.y > 0.0 ? room.y - p.y : -p.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y),
                         room.z / r.z);
          float t = min(tt.x, min(tt.y, tt.z));
          vec3 h = p + r * t;
          float h1 = mHash(rid), h2 = mHash(rid + 17.3), h3 = mHash(rid + 41.9);
          vec3 wall = mix(vec3(0.74, 0.68, 0.60), vec3(0.50, 0.58, 0.66), step(0.55, h2));
          wall = mix(wall, vec3(0.62, 0.36, 0.24), step(0.88, h3));
          vec3 c;
          if (t == tt.z) {
            c = wall;
            // shelving / screens along the back wall
            float shelf = step(0.45, h3) * step(fract(h.x * 0.8 + h1), 0.55) * step(0.55, h.y) * step(h.y, 2.1);
            vec3 books = mix(vec3(0.20, 0.16, 0.13), vec3(0.45, 0.28, 0.18), mHash(floor(vec2(h.x * 7.0, h.y * 2.6)) + rid));
            c = mix(c, books, shelf);
            float screen = step(0.72, h2) * step(abs(fract(h.x * 0.45 + h1) - 0.5), 0.23) * step(abs(h.y - 1.45), 0.34);
            c = mix(c, vec3(0.35, 0.75, 1.15), screen);
          } else if (t == tt.y) {
            if (r.y > 0.0) {
              float strip = step(abs(fract(h.z * 0.42) - 0.5), 0.10) * step(0.12, h.x / room.x) * step(h.x / room.x, 0.88);
              c = mix(vec3(0.62), vec3(2.6, 2.45, 2.15), strip);
            } else {
              c = mix(vec3(0.16, 0.15, 0.15), vec3(0.30, 0.22, 0.15), step(0.5, h2));
            }
          } else {
            c = wall * 0.78;
          }
          // desk line, a third of the way into the room
          float td = (1.9 - p.z) / r.z;
          vec3 hd = p + r * td;
          float desk = step(td, t) * step(hd.y, 0.78) * step(0.0, hd.y) * step(0.25, fract(hd.x * 0.32 + h1));
          c = mix(c, vec3(0.13, 0.11, 0.10), desk * 0.85);
          c *= mix(1.0, 0.42, clamp(h.z / room.z, 0.0, 1.0));
          // roller blinds on some windows
          float blind = step(0.66, mHash(id + 3.7)) * step(1.0 - mHash(id + 9.1) * 0.7, f.y);
          c = mix(c, vec3(0.78, 0.75, 0.70), blind * 0.9);

          float on = step(mix(0.62, 0.36, uNight), h1);
          vec3 lamp = mix(vec3(1.0, 0.74, 0.44), vec3(0.86, 0.93, 1.0), step(0.72, h2));
          vec3 lit = c * lamp * on * mix(0.34, 0.62, uNight);
          vec3 day = c * 0.10 * (1.0 - uNight);
          vec3 avg = mix(vec3(0.04), lamp * 0.26, on) * mix(0.35, 0.8, uNight);
          gRoom = mix(lit + day, avg, far) * gGlass;
          gTilt = (vec2(mHash(id + 5.1), mHash(id + 8.3)) - 0.5) * 0.022 * (1.0 - far);
          #endif

          diffuseColor.rgb = mix(uGlass, uFrame, frame);
          // streaky weathering on the spandrels
          diffuseColor.rgb *= 1.0 - slab * 0.18 * mNoise(vec2(fu * 3.0, vFY * 0.4));
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(abs(normalize(vFN).y) > 0.6 ? 0.9 : 0.42, 0.045, gGlass);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `float metalnessFactor = mix(0.35, 0.42, gGlass);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize(normal + vec3(gTilt, 0.0) * gGlass);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += gRoom;`,
      )
  }
  return mat
}

/** Canal / basin water: layered ripple normals over a low-roughness sky-reflecting surface. */
export function waterMaterial(): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#0b2029',
    roughness: 0.07,
    metalness: 0.0,
    ior: 1.33,
    specularIntensity: 0.9,
    envMapIntensity: 0.42,
  })
  mat.customProgramCacheKey = () => 'campus-water-v5'
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWater;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWater = (modelMatrix * vec4(position, 1.0)).xyz;',
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime; varying vec3 vWater;
        ${HASH}
        // Sum of travelling ripples, analytic slope
        vec2 wSlope(vec2 p){
          vec2 g = vec2(0.0);
          vec2 d; float k, w, amp = 0.075;
          for (int i = 0; i < 7; i++){
            float fi = float(i);
            float a = fi * 2.399 + 0.6;
            d = vec2(cos(a), sin(a));
            k = 1.7 + fi * fi * 0.62;
            w = sqrt(9.8 * k) * 0.42;
            float ph = dot(d, p) * k + uTime * w + mNoise(p * 0.35 + fi * 3.1) * 5.0;
            g += d * cos(ph) * amp;
            amp *= 0.86;
          }
          return g;
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float fade = 1.0 / (1.0 + length(vViewPosition) * 0.035);
          vec2 sl = wSlope(vWater.xz) * fade;
          vec3 wn = normalize(vec3(-sl.x, 1.0, -sl.y));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      )
    // A low sun over rippled water is one sheet of glare; keep the sparkle, lose the sheet
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      reflectedLight.directSpecular = min(reflectedLight.directSpecular * 0.12, vec3(0.8));
      {
        float wl = max(dot(reflectedLight.indirectSpecular, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
        reflectedLight.indirectSpecular *= 0.34 / (wl + 1.1);
      }`,
    )
  }
  return mat
}

/** Soft radial gradient used for light pools, lamp halos and blob shadows. */
export function radialTexture(stops: [number, string][]): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  if (g) {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [o, col] of stops) grad.addColorStop(o, col)
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export interface InstanceOptions {
  cast?: boolean
  receive?: boolean
  noAO?: boolean
  /** Set dressing that low-power machines can do without */
  decor?: boolean
  /** Return false to leave a mesh out (e.g. a variant packed in the same file) */
  filter?: (mesh: THREE.Mesh) => boolean
}

/** Draws an authored GLB many times with one draw call per material. */
export function instanceModel(
  parent: THREE.Object3D,
  model: THREE.Object3D | undefined,
  matrices: THREE.Matrix4[],
  opts: InstanceOptions = {},
): THREE.InstancedMesh[] {
  const out: THREE.InstancedMesh[] = []
  if (!model || matrices.length === 0) return out
  if (opts.decor && renderBudget.lowPower) return out
  model.updateMatrixWorld(true)
  // One set per stretch of street, so what is behind the camera is never drawn
  const chunks = new Map<number, THREE.Matrix4[]>()
  parent.updateWorldMatrix(true, false)
  const w = new THREE.Vector3()
  for (const mm of matrices) {
    const k = chunkOf(
      w.setFromMatrixPosition(mm).applyMatrix4(parent.matrixWorld).z,
    )
    const l = chunks.get(k)
    if (l) l.push(mm)
    else chunks.set(k, [mm])
  }
  if (chunks.size > 1) {
    for (const list of chunks.values()) {
      out.push(...instanceModel(parent, model, list, opts))
    }
    return out
  }
  const m = new THREE.Matrix4()
  for (const mesh of mergedParts(model, opts.filter)) {
    const im = new THREE.InstancedMesh(
      mesh.geometry,
      mesh.material,
      matrices.length,
    )
    matrices.forEach((mm, i) =>
      im.setMatrixAt(i, m.multiplyMatrices(mm, mesh.matrixWorld)),
    )
    const mat = mesh.material as THREE.Material
    const blended = mat.transparent
    im.castShadow = opts.cast !== false && !blended
    im.receiveShadow = opts.receive !== false
    if (opts.noAO || blended || mat.alphaTest > 0) im.userData.noAO = true
    im.name = mesh.name
    im.computeBoundingSphere()
    parent.add(im)
    out.push(im)
  }
  return out
}

type Part = Pick<THREE.Mesh, 'geometry' | 'material' | 'matrixWorld' | 'name'>
const IDENTITY = new THREE.Matrix4()
const partCache = new WeakMap<
  THREE.Object3D,
  Map<InstanceOptions['filter'] | undefined, Part[]>
>()

/**
 * The meshes of `model`, with every group of parts that share one material welded into a single
 * geometry in model space. Authored props often split one material over many nodes (a drill press
 * is 13); welded, each is one draw call per pass instead of one per node. Parts that cannot be
 * welded safely (mirrored, morphing, mismatched attributes) are passed through untouched.
 * Welded geometry is kept on `model.userData.weldedGeometry` so it is freed with the model.
 */
export function mergedParts(
  model: THREE.Object3D,
  filter?: InstanceOptions['filter'],
): Part[] {
  const byFilter = partCache.get(model) ?? new Map()
  partCache.set(model, byFilter)
  const hit = byFilter.get(filter)
  if (hit) return hit

  model.updateMatrixWorld(true)
  const groups = new Map<THREE.Material, THREE.Mesh[]>()
  const parts: Part[] = []
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || (filter && !filter(mesh))) return
    const weldable =
      !Array.isArray(mesh.material) &&
      !(mesh as THREE.Mesh & { isSkinnedMesh?: boolean }).isSkinnedMesh &&
      Object.keys(mesh.geometry.morphAttributes).length === 0 &&
      mesh.matrixWorld.determinant() > 0
    if (!weldable) {
      parts.push(mesh)
      return
    }
    const mat = mesh.material as THREE.Material
    const list = groups.get(mat)
    if (list) list.push(mesh)
    else groups.set(mat, [mesh])
  })

  const welded: THREE.BufferGeometry[] = (model.userData.weldedGeometry ??= [])
  for (const [material, meshes] of groups) {
    if (meshes.length === 1) {
      parts.push(meshes[0])
      continue
    }
    const geos = meshes.map((mesh) => {
      const g = floatGeometry(mesh.geometry)
      g.applyMatrix4(mesh.matrixWorld)
      return g
    })
    const merged = mergeGeometries(geos, false)
    for (const g of geos) g.dispose()
    if (!merged) {
      parts.push(...meshes)
      continue
    }
    merged.computeBoundingSphere()
    welded.push(merged)
    parts.push({
      geometry: merged,
      material,
      matrixWorld: IDENTITY,
      name: meshes[0].name,
    })
  }
  byFilter.set(filter, parts)
  return parts
}
