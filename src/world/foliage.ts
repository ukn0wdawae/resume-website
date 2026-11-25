// Trees with real bark, leaf cards, wind and back-lit translucency, plus a field of 3D grass
// that follows the visitor across every lawn.
import * as THREE from 'three'
import type { TreeId, WorldAssets } from './assets'
import { U } from './env'
import { chunkOf } from './batch'
import { rng } from './kit'
import { renderBudget } from './materials'

export interface FoliageController {
  update: (cameraX: number, cameraZ: number) => void
  setGrassVisible: (v: boolean) => void
  dispose: () => void
}

export interface TreeSpot {
  x: number
  z: number
  species: TreeId
  height: number
}

const SWAY = `
  #ifdef USE_INSTANCING
    vec4 swP = modelMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    vec4 swP = modelMatrix * vec4(position, 1.0);
  #endif
  float swPh = dot(swP.xz, vec2(0.21, 0.17));
  float swK = smoothstep(0.18, 1.0, position.y) * uWind;
  transformed.x += (sin(uTime * 1.1 + swPh) * 0.010 + sin(uTime * 3.7 + swP.y * 2.1 + swPh * 4.0) * 0.0035) * swK;
  transformed.z += (cos(uTime * 0.9 + swPh * 1.3) * 0.009 + cos(uTime * 3.1 + swP.x * 1.9) * 0.0035) * swK;
`

function addSway(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.uniforms.uTime = U.uTime
  sh.uniforms.uWind = U.uWind
  sh.vertexShader =
    'uniform float uTime, uWind;\n' +
    sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${SWAY}`,
    )
}

/** Axis-aligned keep-out rectangles for grass: [minX, maxX, minZ, maxZ] */
export type Rect = [number, number, number, number]

export interface FoliageOptions {
  paved: Rect[]
  discs: [number, number, number][]
  grass: boolean
}

const MASK = { x0: -48, x1: 48, z0: -250, z1: 80 } as const
const MASK_W = 384
const MASK_H = 1320
const GRASS_COUNT = 30000
const GRASS_FIELD = 30

export function createFoliage(
  parent: THREE.Group,
  assets: WorldAssets,
  spots: TreeSpot[],
  opts: FoliageOptions,
): FoliageController {
  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r)
    return r
  }
  const rand = rng(4471)

  // ---------------------------------------------------------------- Trees
  const bySpecies = new Map<string, TreeSpot[]>()
  // Without a GPU every tree becomes a camera-facing cut-out
  for (const s of renderBudget.lowPower ? [] : spots) {
    // If a species failed to download, plant one that did arrive
    const id = assets.trees.has(s.species)
      ? s.species
      : [...assets.trees.keys()][0] ?? null
    if (!id) continue
    const key = `${id}|${chunkOf(s.z)}`
    const list = bySpecies.get(key) ?? []
    list.push(s)
    bySpecies.set(key, list)
  }

  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (const [key, list] of bySpecies) {
    const src = assets.trees.get(key.split('|')[0] as TreeId)
    if (!src) continue
    src.updateMatrixWorld(true)
    const mats = list.map((s) => {
      q.setFromAxisAngle(up, rand() * Math.PI * 2)
      const w = s.height * (0.92 + rand() * 0.2)
      return new THREE.Matrix4().compose(
        new THREE.Vector3(s.x, -0.05, s.z),
        q,
        new THREE.Vector3(w, s.height, w),
      )
    })
    src.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = mesh.material as THREE.MeshStandardMaterial
      const isLeaves = mat.alphaTest > 0
      const im = new THREE.InstancedMesh(mesh.geometry, mat, mats.length)
      const m = new THREE.Matrix4()
      const tint = new THREE.Color()
      mats.forEach((mm, i) => {
        im.setMatrixAt(i, m.multiplyMatrices(mm, mesh.matrixWorld))
        if (isLeaves) {
          tint.setHSL(0.25 + (rand() - 0.5) * 0.05, 0.28, 0.6 + rand() * 0.14)
          im.setColorAt(i, tint)
        }
      })
      im.castShadow = true
      im.receiveShadow = true
      if (isLeaves) {
        mat.alphaTest = 0.42
        mat.roughness = 0.78
        mat.envMapIntensity = 0.55
        mat.customProgramCacheKey = () => 'campus-leaves-v3'
        mat.onBeforeCompile = (sh) => {
          addSway(sh)
          sh.uniforms.uSunDir = U.uSunDir
          sh.uniforms.uNight = U.uNight
          // Canopy-shaped normals shade the crown as one soft volume instead of noisy cards
          sh.vertexShader = sh.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nvarying vec3 vLeafW;',
            )
            .replace(
              '#include <beginnormal_vertex>',
              `#include <beginnormal_vertex>
               objectNormal = normalize(mix(objectNormal, position - vec3(0.0, 0.52, 0.0), 0.82));`,
            )
            .replace(
              '#include <worldpos_vertex>',
              `#include <worldpos_vertex>
               vLeafW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`,
            )
          sh.fragmentShader = sh.fragmentShader
            .replace(
              '#include <common>',
              '#include <common>\nuniform vec3 uSunDir; uniform float uNight; varying vec3 vLeafW;',
            )
            .replace(
              '#include <alphatest_fragment>',
              `#include <alphatest_fragment>
               {
                 // Dissolve leaves right in front of the lens
                 float dc = length(cameraPosition - vLeafW);
                 float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
                 if (dn > smoothstep(1.2, 4.6, dc)) discard;
               }`,
            )
            .replace(
              'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
              'float faceDirection = 1.0;',
            )
            .replace(
              '#include <normal_fragment_begin>',
              THREE.ShaderChunk.normal_fragment_begin.replace(
                'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
                'float faceDirection = 1.0;',
              ),
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
               {
                 vec3 vd = normalize(cameraPosition - vLeafW);
                 float back = pow(clamp(dot(-vd, uSunDir), 0.0, 1.0), 3.0);
                 totalEmissiveRadiance += diffuseColor.rgb * vec3(1.15, 1.0, 0.45) * (0.03 + back * 0.6) * (1.0 - uNight);
               }`,
            )
        }
        const depth = track(
          new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: mat.map,
            alphaTest: 0.42,
            side: THREE.DoubleSide,
          }),
        )
        depth.customProgramCacheKey = () => 'campus-leaf-depth-v2'
        depth.onBeforeCompile = addSway
        im.customDepthMaterial = depth
        im.userData.noAO = true
      } else {
        mat.customProgramCacheKey = () => 'campus-bark-v2'
        mat.onBeforeCompile = addSway
      }
      im.computeBoundingSphere()
      parent.add(im)
    })
  }

  // ---------------------------------------------------------------- Distant tree line
  if (assets.farTrees.length > 0) {
    const plane = track(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0))
    assets.farTrees.forEach((map, k) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          map,
          alphaTest: 0.4,
          side: THREE.DoubleSide,
          roughness: 0.95,
          envMapIntensity: 0.6,
        }),
      )
      // Turn each cut-out to face the camera about its trunk
      mat.customProgramCacheKey = () => 'campus-far-tree-v1'
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `vec2 ftC = normalize(cameraPosition.xz - instanceMatrix[3].xz);
             vec3 objectNormal = normalize(vec3(ftC.x * 0.5, 0.85, ftC.y * 0.5));
             #ifdef USE_TANGENT
               vec3 objectTangent = vec3(1.0, 0.0, 0.0);
             #endif`,
          )
          .replace(
            '#include <begin_vertex>',
            'vec3 transformed = vec3(ftC.y * position.x, position.y, -ftC.x * position.x);',
          )
      }
      const spotsFar: THREE.Matrix4[] = []
      const tints: THREE.Color[] = []
      if (renderBudget.lowPower) {
        spots.forEach((t, i) => {
          if (i % assets.farTrees.length !== k) return
          spotsFar.push(
            new THREE.Matrix4()
              .makeScale(t.height, t.height, t.height)
              .setPosition(t.x, -0.05, t.z),
          )
          tints.push(new THREE.Color().setHSL(0.25, 0.24, 0.62))
        })
      }
      const ring = renderBudget.lowPower ? 70 : renderBudget.lite ? 110 : 260
      for (let i = 0; i < ring; i++) {
        if (i % assets.farTrees.length !== k) continue
        // Woodland down both sides of the street, closing off each end
        const u = (i + rand() * 0.8) / ring
        const end = i % 9 === 0
        const sgn = i % 2 ? 1 : -1
        const depth = (i % 3) * 9 + rand() * 8
        const x = end ? (rand() - 0.5) * 110 : sgn * (47 + depth)
        const z = end ? (sgn > 0 ? 86 + depth : -252 - depth) : 92 - u * 356
        const h = 8.5 + rand() * 6.5
        spotsFar.push(
          new THREE.Matrix4().compose(
            new THREE.Vector3(x, -0.15, z),
            q.identity(),
            new THREE.Vector3(h, h, h),
          ),
        )
        tints.push(
          new THREE.Color().setHSL(
            0.24 + rand() * 0.04,
            0.2,
            0.62 + rand() * 0.2,
          ),
        )
      }
      const im = new THREE.InstancedMesh(plane, mat, spotsFar.length)
      spotsFar.forEach((m, i) => {
        im.setMatrixAt(i, m)
        im.setColorAt(i, tints[i])
      })
      im.receiveShadow = false
      im.castShadow = false
      im.userData.noAO = true
      im.frustumCulled = false
      parent.add(im)
    })
  }

  // ---------------------------------------------------------------- Grass
  let grass: THREE.InstancedMesh | null = null
  const grassU = {
    uTime: U.uTime,
    uWind: U.uWind,
    uCam: { value: new THREE.Vector2() },
    uMask: { value: null as THREE.Texture | null },
    uField: { value: GRASS_FIELD },
    uSunDir: U.uSunDir,
    uNight: U.uNight,
  }

  if (opts.grass && typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = MASK_W
    c.height = MASK_H
    const g = c.getContext('2d')
    if (g) {
      const kx = MASK_W / (MASK.x1 - MASK.x0)
      const kz = MASK_H / (MASK.z1 - MASK.z0)
      const px = (v: number) => (v - MASK.x0) * kx
      const pz = (v: number) => (v - MASK.z0) * kz
      g.fillStyle = '#fff'
      g.fillRect(0, 0, MASK_W, MASK_H)
      g.fillStyle = '#000'
      for (const [x0, x1, z0, z1] of opts.paved) {
        g.fillRect(px(x0), pz(z0), (x1 - x0) * kx, (z1 - z0) * kz)
      }
      for (const [x, z, r] of opts.discs) {
        g.beginPath()
        g.ellipse(px(x), pz(z), r * kx, r * kz, 0, 0, Math.PI * 2)
        g.fill()
      }
      const mask = track(new THREE.CanvasTexture(c))
      mask.flipY = false
      mask.generateMipmaps = false
      mask.minFilter = THREE.LinearFilter
      grassU.uMask.value = mask

      // One tuft: four tapered, bent blades
      const pos: number[] = []
      const nor: number[] = []
      const hgt: number[] = []
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2 + 0.4
        const lean = 0.35 + (b % 3) * 0.22
        const h = 0.75 + ((b * 7) % 5) * 0.09
        const dx = Math.cos(a)
        const dz = Math.sin(a)
        const bx = dx * 0.34
        const bz = dz * 0.34
        const w = 0.1
        const px = -dz * w
        const pz = dx * w
        const ring = (t: number): [number, number, number, number] => [
          bx + dx * lean * t * t * 0.6,
          h * t,
          bz + dz * lean * t * t * 0.6,
          1 - t,
        ]
        const [x0, y0, z0, w0] = ring(0)
        const [x1, y1, z1, w1] = ring(0.55)
        const [x2, y2, z2] = ring(1)
        const quad = [
          [x0 - px * w0, y0, z0 - pz * w0],
          [x0 + px * w0, y0, z0 + pz * w0],
          [x1 + px * w1, y1, z1 + pz * w1],
          [x0 - px * w0, y0, z0 - pz * w0],
          [x1 + px * w1, y1, z1 + pz * w1],
          [x1 - px * w1, y1, z1 - pz * w1],
          [x1 - px * w1, y1, z1 - pz * w1],
          [x1 + px * w1, y1, z1 + pz * w1],
          [x2, y2, z2],
        ]
        for (const v of quad) {
          pos.push(...v)
          nor.push(dx * 0.25, 0.97, dz * 0.25)
          hgt.push(v[1])
        }
      }
      const geo = track(new THREE.BufferGeometry())
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
      geo.setAttribute('aH', new THREE.Float32BufferAttribute(hgt, 1))

      const mat = track(
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.9,
          side: THREE.DoubleSide,
          envMapIntensity: 0.5,
        }),
      )
      mat.customProgramCacheKey = () => 'campus-grass-v1'
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, grassU)
        sh.vertexShader = sh.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute float aH;
            uniform float uTime, uWind, uField; uniform vec2 uCam; uniform sampler2D uMask;
            varying float vH; varying float vTone; varying vec3 vGW;
            float gHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`,
          )
          .replace(
            '#include <begin_vertex>',
            `
            // Wrap each tuft around the visitor so a fixed budget always surrounds them
            vec2 cell = instanceMatrix[3].xz;
            vec2 base = cell + floor((uCam - cell) / uField + 0.5) * uField;
            float seed = gHash(base);
            vec2 muv = (base - vec2(${MASK.x0.toFixed(1)}, ${MASK.z0.toFixed(1)})) / vec2(${(MASK.x1 - MASK.x0).toFixed(1)}, ${(MASK.z1 - MASK.z0).toFixed(1)});
            float keep = texture2D(uMask, muv).r;
            float dist = length(base - uCam);
            float fade = 1.0 - smoothstep(uField * 0.30, uField * 0.49, dist);
            float clump = 0.55 + 0.75 * gHash(floor(base * 0.45));
            float s = keep * fade * (0.085 + 0.06 * seed) * clump;
            float ca = cos(seed * 6.283), sa = sin(seed * 6.283);
            vec3 transformed = vec3(ca * position.x - sa * position.z, position.y, sa * position.x + ca * position.z) * s;
            float bend = aH * aH * s;
            float gust = sin(uTime * 1.7 + base.x * 0.35 + base.y * 0.22) + 0.5 * sin(uTime * 4.3 + base.x * 1.3);
            transformed.x += gust * bend * 0.35 * uWind;
            transformed.z += cos(uTime * 1.3 + base.y * 0.4) * bend * 0.28 * uWind;
            transformed += vec3(base.x, 0.0, base.y) - vec3(cell.x, 0.0, cell.y);
            vH = aH; vTone = seed; vGW = vec3(base.x, transformed.y, base.y);
            `,
          )
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform vec3 uSunDir; uniform float uNight; varying float vH; varying float vTone; varying vec3 vGW;`,
          )
          .replace(
            '#include <map_fragment>',
            `
            vec3 root = vec3(0.055, 0.078, 0.022);
            vec3 tip = mix(vec3(0.135, 0.205, 0.048), vec3(0.235, 0.255, 0.085), vTone * vTone);
            diffuseColor.rgb = mix(root, tip, smoothstep(0.0, 0.95, vH));`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            {
              vec3 vd = normalize(cameraPosition - vGW);
              float back = pow(clamp(dot(-vd, uSunDir), 0.0, 1.0), 4.0);
              totalEmissiveRadiance += diffuseColor.rgb * vec3(1.2, 1.0, 0.4) * back * vH * 1.6 * (1.0 - uNight);
            }`,
          )
      }

      grass = new THREE.InstancedMesh(geo, mat, GRASS_COUNT)
      const m = new THREE.Matrix4()
      for (let i = 0; i < GRASS_COUNT; i++) {
        m.makeTranslation(
          (rand() - 0.5) * GRASS_FIELD,
          0.005,
          (rand() - 0.5) * GRASS_FIELD,
        )
        grass.setMatrixAt(i, m)
      }
      grass.frustumCulled = false
      grass.receiveShadow = true
      grass.castShadow = false
      grass.userData.noAO = true
      grass.name = 'grass-field'
      parent.add(grass)
    }
  }

  return {
    update(cx, cz) {
      grassU.uCam.value.set(cx, cz)
    },
    setGrassVisible(v) {
      if (grass) grass.visible = v
    },
    dispose() {
      for (const d of disposables) d.dispose()
    },
  }
}
