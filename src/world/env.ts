// Photographic HDR skies (with a physical Sky as fallback until they arrive), sun, sky-baked PMREM
// image-based lighting, starry night dome, FogExp2, and 4096 texel-snapped directional shadows.
import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import {
  LIGHT_PRESETS,
  type LightPresetConfig,
  type LightPresetName,
} from './constants'

export const U = {
  uTime: { value: 0 },
  uWind: { value: 0.52 },
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.5) },
}

const NUM_KEYS = [
  'skyEl',
  'el',
  'az',
  'sunI',
  'hemiI',
  'envI',
  'turb',
  'ray',
  'mie',
  'mieG',
  'fogD',
  'exp',
  'night',
  'cloudA',
] as const

const COL_KEYS = [
  'sunC',
  'hemiS',
  'hemiG',
  'fogC',
  'cloudLit',
  'cloudShade',
] as const

type LiveEnvState = Omit<
  LightPresetConfig,
  (typeof COL_KEYS)[number] | 'skyGain'
> & {
  sunC: THREE.Color
  hemiS: THREE.Color
  hemiG: THREE.Color
  fogC: THREE.Color
  cloudLit: THREE.Color
  cloudShade: THREE.Color
}

export function dirFrom(el: number, az: number): THREE.Vector3 {
  const e = THREE.MathUtils.degToRad(el)
  const a = THREE.MathUtils.degToRad(az)
  return new THREE.Vector3(
    Math.sin(a) * Math.cos(e),
    Math.sin(e),
    -Math.cos(a) * Math.cos(e),
  )
}

function createCloudLayer(height: number, size: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(size, size)
  g.rotateX(Math.PI / 2)
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: U.uTime,
      uWind: U.uWind,
      uLit: { value: new THREE.Color('#ffffff') },
      uShade: { value: new THREE.Color('#b7c2d0') },
      uA: { value: 0.68 },
      uScale: { value: 9 / size },
    },
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: `
      uniform float uTime, uWind, uA, uScale;
      uniform vec3 uLit, uShade;
      varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1.0, 0.0)), u.x),
                   mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p){
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++){ s += a * n(p); p = p * 2.07 + 13.1; a *= 0.5; }
        return s;
      }
      void main(){
        vec2 p = vW.xz * uScale + vec2(uTime * (0.004 + uWind * 0.011), uTime * 0.002);
        vec2 q = vec2(fbm(p), fbm(p + 5.2));
        float d = fbm(p + q * 1.3);
        float c = smoothstep(0.45, 0.73, d);
        float edge = smoothstep(0.45, 0.57, d) - smoothstep(0.57, 0.86, d);
        float fade = 1.0 - smoothstep(0.15, 0.48, length(vW.xz - cameraPosition.xz) * uScale / 9.0);
        vec3 col = mix(uShade, uLit, clamp(0.35 + edge * 0.9 + (1.0 - c) * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(col, c * fade * uA);
      }
    `,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.position.y = height
  mesh.renderOrder = -1
  mesh.frustumCulled = false
  mesh.userData.noAO = true
  return mesh
}

/** Sun position inside each HDR panorama, so the image can be turned to match the sun light. */
const SKY_META: Record<LightPresetName, { sunAz: number }> = {
  // azimuth measured like `dirFrom`: 0 = north (-Z), 90 = east (+X)
  morning: { sunAz: 124.2 },
  golden: { sunAz: 127.7 },
  night: { sunAz: 125.6 },
}
/** Panoramas are cropped just below the horizon; this is the V coordinate of the crop. */
const SKY_V_MIN = 0.45996

interface SkyDome {
  mesh: THREE.Mesh
  uniforms: Record<string, THREE.IUniform>
}

function createSkyDome(radius: number, forReflections: boolean): SkyDome {
  const uniforms: Record<string, THREE.IUniform> = {
    tA: { value: null },
    tB: { value: null },
    uMix: { value: 0 },
    uGain: { value: new THREE.Vector2(1, 1) },
    uRot: { value: new THREE.Vector2(0, 0) },
    uGround: { value: new THREE.Color('#4d4a44') },
    uHaze: { value: new THREE.Color('#dcae88') },
    uNight: U.uNight,
    uStars: { value: forReflections ? 0 : 1 },
  }
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vD;
      void main(){
        vD = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tA, tB; uniform float uMix, uNight, uStars; uniform vec2 uGain, uRot; uniform vec3 uGround, uHaze;
      varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      vec3 pano(sampler2D t, vec3 d, float rot){
        float c = cos(rot), s = sin(rot);
        vec3 q = vec3(c * d.x + s * d.z, d.y, -s * d.x + c * d.z);
        float u = atan(q.z, q.x) * 0.15915494 + 0.5;
        float v = asin(clamp(q.y, -1.0, 1.0)) * 0.31830989 + 0.5;
        vec3 e = texture2D(t, vec2(u, max((v - ${SKY_V_MIN}) / (1.0 - ${SKY_V_MIN}), 0.002))).rgb;
        // Undo the reversible tone curve the panorama was stored with
        return e / max(1.0 - max(e.r, max(e.g, e.b)), 0.04);
      }
      void main(){
        vec3 d = normalize(vD);
        vec3 up = vec3(d.x, max(d.y, 0.0), d.z);
        up = normalize(up);
        vec3 col = pano(tA, up, uRot.x) * uGain.x;
        if (uMix > 0.001) col = mix(col, pano(tB, up, uRot.y) * uGain.y, uMix);
        float haze = exp(-max(d.y, 0.0) * 20.0);
        col = mix(col, uHaze, haze * 0.42);
        vec3 c = floor(d * 640.0);
        col += vec3(0.85, 0.9, 1.0) * step(0.9977, h(c)) * smoothstep(0.06, 0.35, d.y) * (0.25 + 0.75 * h(c + 1.0)) * uNight * uStars * 0.9;
        col = mix(uStars > 0.5 ? uHaze : uGround, col, smoothstep(-0.03, 0.005, d.y));
        gl_FragColor = vec4(col, 1.0);
        // No-ops inside the composer; needed when the low-power path draws straight to screen
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), m)
  mesh.renderOrder = -3
  mesh.frustumCulled = false
  mesh.userData.noAO = true
  return { mesh, uniforms }
}

function createNightDome(radius: number): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    fog: false,
    uniforms: { uNight: U.uNight },
    vertexShader: `
      varying vec3 vD;
      void main(){
        vD = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uNight;
      varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){
        float y = max(vD.y, 0.0);
        vec3 col = mix(vec3(0.065, 0.10, 0.19), vec3(0.008, 0.015, 0.042), pow(y, 0.5));
        col += vec3(0.15, 0.11, 0.08) * pow(1.0 - y, 8.0);
        vec3 c = floor(vD * 680.0);
        col += vec3(0.82, 0.88, 1.0) * step(0.9975, h(c)) * smoothstep(0.05, 0.3, y) * (0.4 + 0.6 * h(c + 1.0));
        gl_FragColor = vec4(col, uNight);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), m)
  mesh.renderOrder = -2
  mesh.frustumCulled = false
  mesh.userData.noAO = true
  return mesh
}

export interface EnvironmentController {
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  current: LightPresetName
  setPreset: (name: LightPresetName, seconds?: number) => void
  /** Swaps the procedural sky for photographic HDR panoramas */
  setSkies: (skies: Partial<Record<LightPresetName, THREE.Texture>>) => void
  update: (camera: THREE.Camera, target: THREE.Vector3) => void
  dispose: () => void
}

function cloneToLiveState(src: LightPresetConfig): LiveEnvState {
  return {
    skyEl: src.skyEl,
    el: src.el,
    az: src.az,
    sunI: src.sunI,
    hemiI: src.hemiI,
    envI: src.envI,
    turb: src.turb,
    ray: src.ray,
    mie: src.mie,
    mieG: src.mieG,
    fogD: src.fogD,
    exp: src.exp,
    night: src.night,
    cloudA: src.cloudA,
    sunC: new THREE.Color(src.sunC),
    hemiS: new THREE.Color(src.hemiS),
    hemiG: new THREE.Color(src.hemiG),
    fogC: new THREE.Color(src.fogC),
    cloudLit: new THREE.Color(src.cloudLit),
    cloudShade: new THREE.Color(src.cloudShade),
  }
}

export function createEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  {
    preset = 'golden',
    scale = 120,
  }: { preset?: LightPresetName; scale?: number } = {},
): EnvironmentController {
  const far = scale * 32
  const sky = new Sky()
  sky.scale.setScalar(far * 0.95)
  sky.renderOrder = -3
  sky.frustumCulled = false
  sky.userData.noAO = true
  scene.add(sky)

  const dome = createNightDome(far * 0.9)
  scene.add(dome)

  const clouds = createCloudLayer(scale * 5.2, far * 2.2)
  scene.add(clouds)

  const sun = new THREE.DirectionalLight(0xffffff, 3.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.bias = -0.00022
  sun.shadow.normalBias = scale * 0.00055
  sun.shadow.camera.near = 2
  sun.shadow.camera.far = scale * 10
  scene.add(sun, sun.target)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5)
  scene.add(hemi)

  const fog = new THREE.FogExp2(0xdcae88, 0.0035)
  scene.fog = fog

  // Private sky copy baked into PMREM environment map so glass, water & drone metals reflect real sky!
  const envScene = new THREE.Scene()
  const envSky = new Sky()
  envSky.scale.setScalar(far * 0.5)
  envScene.add(envSky)
  const envGroundMat = new THREE.MeshBasicMaterial({ color: 0x4d5a45 })
  const envGround = new THREE.Mesh(
    new THREE.CircleGeometry(far * 0.4, 32),
    envGroundMat,
  )
  envGround.rotation.x = -Math.PI / 2
  envGround.position.y = -2
  envScene.add(envGround)

  // Photographic skies: one dome on screen, a twin (sharing uniforms) for baking reflections
  const view = createSkyDome(far * 0.92, false)
  const refl = createSkyDome(far * 0.5, true)
  for (const k of ['tA', 'tB', 'uMix', 'uGain', 'uRot', 'uHaze']) {
    refl.uniforms[k] = view.uniforms[k]
  }
  ;(refl.mesh.material as THREE.ShaderMaterial).uniforms = refl.uniforms
  let skies: Partial<Record<LightPresetName, THREE.Texture>> = {}
  let skyFrom: LightPresetName = preset
  let skyTo: LightPresetName = preset

  function bindSkies() {
    const a = skies[skyFrom] ?? skies[skyTo]
    const b = skies[skyTo] ?? a
    const u = view.uniforms
    u.tA.value = a ?? null
    u.tB.value = b ?? null
    ;(u.uGain.value as THREE.Vector2).set(
      LIGHT_PRESETS[skyFrom].skyGain,
      LIGHT_PRESETS[skyTo].skyGain,
    )
    const rot = (n: LightPresetName) =>
      THREE.MathUtils.degToRad(LIGHT_PRESETS[n].az - SKY_META[n].sunAz)
    ;(u.uRot.value as THREE.Vector2).set(rot(skyFrom), rot(skyTo))
  }

  const pmrem = new THREE.PMREMGenerator(renderer)
  let envRT: THREE.WebGLRenderTarget | null = null

  const cur = cloneToLiveState(LIGHT_PRESETS[preset])
  let fromState: LiveEnvState | null = null
  let toPreset: LightPresetConfig | null = null
  let t0 = 0
  let dur = 1
  let envDirty = true
  let ticks = 0

  function apply() {
    const sd = dirFrom(cur.skyEl, cur.az)
    for (const s of [sky, envSky]) {
      const u = s.material.uniforms
      u.turbidity.value = cur.turb
      u.rayleigh.value = cur.ray
      u.mieCoefficient.value = cur.mie
      u.mieDirectionalG.value = cur.mieG
      u.sunPosition.value.copy(sd)
    }
    U.uSunDir.value.copy(dirFrom(cur.el, cur.az))
    sun.color.copy(cur.sunC)
    sun.intensity = cur.sunI
    hemi.color.copy(cur.hemiS)
    hemi.groundColor.copy(cur.hemiG)
    hemi.intensity = cur.hemiI
    fog.color.copy(cur.fogC)
    fog.density = cur.fogD * (120 / scale)
    renderer.toneMappingExposure = cur.exp
    U.uNight.value = cur.night
    scene.environmentIntensity = cur.envI

    const cu = (clouds.material as THREE.ShaderMaterial).uniforms
    cu.uLit.value.copy(cur.cloudLit)
    cu.uShade.value.copy(cur.cloudShade)
    cu.uA.value = cur.cloudA

    envGroundMat.color
      .setRGB(0.28, 0.34, 0.26)
      .multiplyScalar(1 - cur.night * 0.88)
    const hdr = view.mesh.visible
    sky.visible = !hdr && cur.night < 0.995
    clouds.visible = dome.visible = !hdr
    ;(view.uniforms.uHaze.value as THREE.Color).copy(cur.fogC)
    // Light the paving throws back up at undersides and car doors
    ;(refl.uniforms.uGround.value as THREE.Color)
      .copy(cur.sunC)
      .multiplyScalar(0.16 * (1 - cur.night * 0.9))
  }

  function regenEnv() {
    envRT?.dispose()
    envRT = pmrem.fromScene(envScene, 0, 1, far)
    scene.environment = envRT.texture
  }

  view.mesh.visible = refl.mesh.visible = false
  scene.add(view.mesh)
  envScene.add(refl.mesh)
  apply()
  regenEnv()

  const controller: EnvironmentController = {
    sun,
    hemi,
    current: preset,
    setPreset(name: LightPresetName, seconds = 1.8) {
      this.current = name
      skyFrom = skyTo
      skyTo = name
      view.uniforms.uMix.value = 0
      bindSkies()
      fromState = {
        ...cur,
        sunC: cur.sunC.clone(),
        hemiS: cur.hemiS.clone(),
        hemiG: cur.hemiG.clone(),
        fogC: cur.fogC.clone(),
        cloudLit: cur.cloudLit.clone(),
        cloudShade: cur.cloudShade.clone(),
      }
      toPreset = LIGHT_PRESETS[name]
      t0 = performance.now() / 1000
      dur = Math.max(seconds, 0.001)
      if (Math.abs(toPreset.az - fromState.az) > 180) {
        fromState.az += toPreset.az > fromState.az ? 360 : -360
      }
    },
    setSkies(next) {
      skies = next
      if (!Object.keys(skies).length) return
      view.mesh.visible = refl.mesh.visible = true
      envSky.visible = envGround.visible = false
      skyFrom = skyTo
      bindSkies()
      apply()
      envDirty = true
    },
    update(camera: THREE.Camera, target: THREE.Vector3) {
      if (toPreset && fromState) {
        const k = Math.min((performance.now() / 1000 - t0) / dur, 1)
        const e = k * k * (3 - 2 * k)
        for (const nKey of NUM_KEYS) {
          cur[nKey] = THREE.MathUtils.lerp(fromState[nKey], toPreset[nKey], e)
        }
        for (const cKey of COL_KEYS) {
          cur[cKey]
            .copy(fromState[cKey])
            .lerp(new THREE.Color(toPreset[cKey]), e)
        }
        view.uniforms.uMix.value = e
        apply()
        if (++ticks % 6 === 0 || k >= 1) envDirty = true
        if (k >= 1) {
          toPreset = null
          skyFrom = skyTo
          view.uniforms.uMix.value = 0
          bindSkies()
        }
      }
      if (envDirty) {
        regenEnv()
        envDirty = false
      }

      // Shadow frustum fitted tightly around the viewer target & snapped to shadow texels!
      const half = THREE.MathUtils.clamp(
        camera.position.distanceTo(target) * 1.15,
        28,
        82,
      )
      const sc = sun.shadow.camera
      if (Math.abs(sc.right - half) > 0.5) {
        sc.left = -half
        sc.right = half
        sc.top = half
        sc.bottom = -half
        sc.updateProjectionMatrix()
      }
      const texel = (2 * half) / sun.shadow.mapSize.x
      sun.target.position.set(
        Math.round(target.x / texel) * texel,
        0,
        Math.round(target.z / texel) * texel,
      )
      sun.position
        .copy(sun.target.position)
        .addScaledVector(U.uSunDir.value, scale * 5)
      sun.target.updateMatrixWorld()
      dome.position.copy(camera.position)
      view.mesh.position.copy(camera.position)
    },
    dispose() {
      envRT?.dispose()
      pmrem.dispose()
      sky.geometry.dispose()
      ;(sky.material as THREE.Material).dispose()
      envSky.geometry.dispose()
      ;(envSky.material as THREE.Material).dispose()
      envGround.geometry.dispose()
      envGroundMat.dispose()
      clouds.geometry.dispose()
      ;(clouds.material as THREE.Material).dispose()
      for (const d of [view, refl]) {
        d.mesh.geometry.dispose()
        ;(d.mesh.material as THREE.Material).dispose()
      }
      dome.geometry.dispose()
      ;(dome.material as THREE.Material).dispose()
      sun.shadow.map?.dispose()
    },
  }

  return controller
}
