// Drivable avatars:
// 1. Cine-quadcopter: faceted graphite airframe, folding arms, copper-stator motors, aero-tipped
//    props, and an active horizon-stabilizing 3-axis gimbal
// 2. The visitor's character: a rigged, motion-captured person (a simple articulated figure
//    stands in if that asset could not be loaded)
import * as THREE from 'three'
import type { WorldAssets } from './assets'
import { batchStatic, markDynamic } from './batch'
import { U } from './env'
import { lathe } from './kit'
import { createPlayerCharacter } from './people'
import {
  sampleGroundHeight,
  sampleHoverHeight,
  type KinematicState,
} from './physics'

export interface AvatarRig {
  root: THREE.Group
  droneGroup: THREE.Group
  walkerGroup: THREE.Group
  groundRing: THREE.Mesh
  update: (state: KinematicState, nowSec: number, dt: number) => void
  dispose: () => void
}

export function createAvatarRig(assets?: WorldAssets): AvatarRig {
  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r)
    return r
  }

  const root = new THREE.Group()
  root.name = 'player-avatar-root'

  // ---- Shared High-Craft PBR Materials
  const mavicGraphiteMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#5c626b',
      metalness: 0.55,
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
    }),
  )
  const darkCarbonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#151820',
      metalness: 0.55,
      roughness: 0.32,
    }),
  )
  const cncAluminumMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cfd8e3',
      metalness: 0.88,
      roughness: 0.2,
    }),
  )
  const copperWindingMat = track(
    new THREE.MeshStandardMaterial({
      color: '#c86d3b',
      metalness: 0.85,
      roughness: 0.28,
    }),
  )
  const lensGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#071324',
      metalness: 0.2,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      emissive: '#0ea5e9',
      emissiveIntensity: 0.35,
    }),
  )
  const propOrangeTipMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f97316',
      roughness: 0.35,
      emissive: '#ea580c',
      emissiveIntensity: 0.2,
    }),
  )
  const navRedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  )
  const navGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  )
  const batteryLedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  )

  // =========================================================================
  // 1. DJI MAVIC 3 PRO-INSPIRED CINE-QUADCOPTER
  // =========================================================================
  const droneGroup = new THREE.Group()
  droneGroup.name = 'cine-drone'
  const droneTiltPivot = new THREE.Group()
  droneGroup.add(droneTiltPivot)

  // Lofted monocoque: superellipse sections swept nose-to-tail, so the shell reads as one
  // moulded part with soft shoulders instead of an extruded block
  // [z, half-width, half-height, centre y, squareness]
  const sections: [number, number, number, number, number][] = [
    [-0.56, 0.05, 0.03, 0.0, 2.2],
    [-0.53, 0.11, 0.06, 0.005, 2.4],
    [-0.45, 0.155, 0.088, 0.02, 2.8],
    [-0.3, 0.178, 0.108, 0.034, 3.2],
    [-0.08, 0.186, 0.118, 0.044, 3.6],
    [0.16, 0.182, 0.118, 0.044, 3.8],
    [0.36, 0.168, 0.108, 0.04, 3.8],
    [0.47, 0.15, 0.094, 0.036, 3.4],
    [0.505, 0.135, 0.08, 0.034, 3.0],
  ]
  const ringN = 48
  const loftPos: number[] = []
  const loftIdx: number[] = []
  for (const [z, hw, hh, cy, n] of sections) {
    for (let i = 0; i < ringN; i++) {
      const t = (i / ringN) * Math.PI * 2
      const c = Math.cos(t)
      const sn = Math.sin(t)
      loftPos.push(
        Math.sign(c) * Math.abs(c) ** (2 / n) * hw,
        cy + Math.sign(sn) * Math.abs(sn) ** (2 / n) * hh,
        z,
      )
    }
  }
  for (let r = 0; r < sections.length - 1; r++) {
    for (let i = 0; i < ringN; i++) {
      const i0 = r * ringN + i
      const i1 = r * ringN + ((i + 1) % ringN)
      loftIdx.push(i0, i1, i0 + ringN, i1, i1 + ringN, i0 + ringN)
    }
  }
  for (const [r, flip] of [
    [0, true],
    [sections.length - 1, false],
  ] as [number, boolean][]) {
    const c = loftPos.length / 3
    loftPos.push(0, sections[r][3], sections[r][0])
    for (let i = 0; i < ringN; i++) {
      const i0 = r * ringN + i
      const i1 = r * ringN + ((i + 1) % ringN)
      if (flip) loftIdx.push(c, i1, i0)
      else loftIdx.push(c, i0, i1)
    }
  }
  const fuselageGeo = track(new THREE.BufferGeometry())
  fuselageGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(loftPos, 3),
  )
  fuselageGeo.setIndex(loftIdx)
  fuselageGeo.computeVertexNormals()
  const fuselageMesh = new THREE.Mesh(fuselageGeo, mavicGraphiteMat)
  fuselageMesh.castShadow = true
  fuselageMesh.receiveShadow = true
  droneTiltPivot.add(fuselageMesh)

  const detail = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => {
    const m = new THREE.Mesh(track(geo), mat)
    m.position.set(x, y, z)
    m.rotation.x = rx
    m.castShadow = true
    droneTiltPivot.add(m)
    return m
  }
  const seamMat = track(
    new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 0.8 }),
  )
  // Battery pack: seam, latches, knurled grip and rear charge indicator
  detail(new THREE.BoxGeometry(0.375, 0.006, 0.006), seamMat, 0, 0.164, 0.06)
  for (const sx of [-1, 1]) {
    detail(
      new THREE.BoxGeometry(0.006, 0.12, 0.006),
      seamMat,
      sx * 0.186,
      0.07,
      0.06,
    )
    detail(
      new THREE.CapsuleGeometry(0.012, 0.07, 4, 10).rotateX(Math.PI / 2),
      cncAluminumMat,
      sx * 0.182,
      0.06,
      0.3,
    )
    for (let i = 0; i < 5; i++) {
      detail(
        new THREE.BoxGeometry(0.004, 0.05, 0.012),
        seamMat,
        sx * 0.186,
        0.045,
        -0.02 - i * 0.03,
      )
    }
  }
  for (let i = 0; i < 6; i++) {
    detail(
      new THREE.BoxGeometry(0.17, 0.005, 0.008),
      seamMat,
      0,
      0.163,
      0.14 + i * 0.022,
    )
  }
  detail(new THREE.BoxGeometry(0.2, 0.1, 0.012), seamMat, 0, 0.034, 0.502)
  detail(
    new THREE.BoxGeometry(0.185, 0.085, 0.012),
    darkCarbonMat,
    0,
    0.034,
    0.506,
  )
  for (let i = 0; i < 4; i++) {
    detail(
      new THREE.CapsuleGeometry(0.006, 0.022, 4, 10).rotateZ(Math.PI / 2),
      batteryLedMat,
      -0.054 + i * 0.036,
      0.056,
      0.514,
    )
  }
  detail(
    new THREE.TorusGeometry(0.014, 0.0035, 10, 28),
    cncAluminumMat,
    0,
    0.018,
    0.513,
  )
  for (const sx of [-1, 1]) {
    detail(
      new THREE.BoxGeometry(0.03, 0.035, 0.01),
      lensGlassMat,
      sx * 0.068,
      0.018,
      0.512,
    )
  }
  // GPS puck on the spine, with a fine status light
  detail(
    new THREE.CylinderGeometry(0.068, 0.074, 0.016, 40),
    darkCarbonMat,
    0,
    0.166,
    -0.16,
  )
  detail(
    new THREE.TorusGeometry(0.058, 0.0022, 8, 48).rotateX(Math.PI / 2),
    batteryLedMat,
    0,
    0.175,
    -0.16,
  )
  // Forward stereo sensors
  for (const ex of [-0.095, 0.095]) {
    const eye = detail(
      new THREE.CylinderGeometry(0.026, 0.029, 0.03, 28),
      darkCarbonMat,
      ex,
      0.045,
      -0.482,
      Math.PI / 2,
    )
    eye.rotation.z = ex * -1.2
    detail(
      new THREE.SphereGeometry(0.019, 24, 16),
      lensGlassMat,
      ex,
      0.045,
      -0.492,
    )
  }

  // ---- Active 3-Axis Horizon-Stabilizing Triple-Camera Cine Gimbal!
  const gimbalMount = new THREE.Group()
  gimbalMount.position.set(0, -0.07, -0.5)
  droneTiltPivot.add(gimbalMount)

  const gimbalYoke = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.22, 0.035, 0.14)),
    cncAluminumMat,
  )
  gimbalYoke.position.set(0, 0.08, 0.03)
  gimbalMount.add(gimbalYoke)

  const gimbalHead = new THREE.Group()
  gimbalMount.add(gimbalHead)

  // Rounded triangular Hasselblad-style pro camera housing
  const camHousing = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.07, 0.045, 8, 28).rotateZ(Math.PI / 2)),
    darkCarbonMat,
  )
  camHousing.castShadow = true
  gimbalHead.add(camHousing)

  const bezelRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.052, 0.008, 10, 24)),
    copperWindingMat,
  )
  bezelRing.position.set(0, -0.015, -0.082)
  gimbalHead.add(bezelRing)

  const mainLens = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.046, 0.046, 0.025, 20)),
    lensGlassMat,
  )
  mainLens.rotation.x = Math.PI / 2
  mainLens.position.set(0, -0.015, -0.08)
  const teleLensL = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 14)),
    lensGlassMat,
  )
  teleLensL.rotation.x = Math.PI / 2
  teleLensL.position.set(-0.038, 0.038, -0.08)
  const teleLensR = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 14)),
    lensGlassMat,
  )
  teleLensR.rotation.x = Math.PI / 2
  teleLensR.position.set(0.038, 0.038, -0.08)
  gimbalHead.add(mainLens, teleLensL, teleLensR)

  // ---- Staggered Folding-Hinge Aero Arms, Copper-Stator Motors & Orange-Tipped Props
  const hingeCylGeo = track(new THREE.CylinderGeometry(0.04, 0.04, 0.085, 28))
  const armBoomGeo = track(
    new THREE.CapsuleGeometry(0.024, 0.74, 6, 18).rotateX(Math.PI / 2),
  )
  const frontLegGeo = track(new THREE.CapsuleGeometry(0.014, 0.2, 4, 14))
  const statorCopperGeo = track(
    new THREE.CylinderGeometry(0.07, 0.07, 0.06, 36),
  )
  const motorBellGeo = track(
    lathe(
      [
        [0.086, 0.01],
        [0.088, 0.075],
        [0.074, 0.098],
        [0.022, 0.105],
        [0.001, 0.11],
      ],
      40,
    ),
  )

  // Tapered swept low-noise propeller blade + orange aero tip
  const bladeRootGeo = track(new THREE.BoxGeometry(0.36, 0.009, 0.052))
  const bladeTipGeo = track(new THREE.BoxGeometry(0.075, 0.01, 0.044))
  const blurDiscGeo = track(new THREE.RingGeometry(0.09, 0.43, 32))
  blurDiscGeo.rotateX(-Math.PI / 2)
  const blurDiscMat = track(
    new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  const tipArcGeo = track(new THREE.RingGeometry(0.415, 0.435, 32))
  tipArcGeo.rotateX(-Math.PI / 2)
  const tipArcMat = track(
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )

  const rotors: THREE.Group[] = []
  // [motorX, motorY, motorZ, hingeX, hingeZ, isFront]
  const armSpecs: [number, number, number, number, number, boolean][] = [
    [-0.72, 0.08, -0.62, -0.19, -0.26, true], // Front-Left (high boom + landing leg)
    [0.72, 0.08, -0.62, 0.19, -0.26, true], // Front-Right
    [-0.68, -0.02, 0.62, -0.18, 0.22, false], // Rear-Left (low swept Mavic boom)
    [0.68, -0.02, 0.62, 0.18, 0.22, false], // Rear-Right
  ]

  for (const [mx, my, mz, hx, hz, isFront] of armSpecs) {
    // Folding hinge knuckle
    const hinge = new THREE.Mesh(hingeCylGeo, cncAluminumMat)
    hinge.position.set(hx, my, hz)
    droneTiltPivot.add(hinge)

    // Swept carbon boom connecting hinge -> motor
    const dx = mx - hx
    const dz = mz - hz
    const len = Math.hypot(dx, dz)
    const boom = new THREE.Mesh(armBoomGeo, darkCarbonMat)
    boom.scale.set(1, 1, len / 0.78)
    boom.position.set((hx + mx) * 0.5, my, (hz + mz) * 0.5)
    boom.rotation.y = Math.atan2(dx, dz)
    boom.castShadow = true
    droneTiltPivot.add(boom)

    // Front vertical antenna/landing leg under front motors + aviation nav strobe!
    if (isFront) {
      const leg = new THREE.Mesh(frontLegGeo, darkCarbonMat)
      leg.position.set(mx, my - 0.13, mz)
      leg.castShadow = true
      droneTiltPivot.add(leg)
    }

    const navLed = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.02, 16, 12)),
      isFront ? navRedMat : navGreenMat,
    )
    navLed.position.set(mx, my - 0.03, mz)
    droneTiltPivot.add(navLed)

    // Exposed copper motor stator + machined outer motor bell
    const stator = new THREE.Mesh(statorCopperGeo, copperWindingMat)
    stator.position.set(mx, my + 0.038, mz)
    const bell = new THREE.Mesh(motorBellGeo, cncAluminumMat)
    bell.position.set(mx, my + 0.01, mz)
    bell.castShadow = true
    droneTiltPivot.add(stator, bell)

    // Motion-blur rotor disc + orange tip ring
    const disc = new THREE.Mesh(blurDiscGeo, blurDiscMat)
    disc.position.set(mx, my + 0.122, mz)
    disc.userData.noAO = true
    const tipRing = new THREE.Mesh(tipArcGeo, tipArcMat)
    tipRing.position.set(mx, my + 0.124, mz)
    tipRing.userData.noAO = true
    droneTiltPivot.add(disc, tipRing)

    // Twin-blade folding propeller with orange aero tips
    const rotorSpin = new THREE.Group()
    rotorSpin.position.set(mx, my + 0.125, mz)
    const hub = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.034, 0.034, 0.024, 12)),
      darkCarbonMat,
    )
    rotorSpin.add(hub)
    for (const dir of [-1, 1]) {
      const bMain = new THREE.Mesh(bladeRootGeo, darkCarbonMat)
      bMain.position.x = dir * 0.19
      bMain.rotation.x = dir * 0.12 // Realistic aerodynamic blade pitch!
      const bTip = new THREE.Mesh(bladeTipGeo, propOrangeTipMat)
      bTip.position.x = dir * 0.395
      bTip.rotation.x = dir * 0.12
      rotorSpin.add(bMain, bTip)
    }
    droneTiltPivot.add(rotorSpin)
    for (const g of batchStatic(rotorSpin, true)) track(g)
    markDynamic(rotorSpin)
    rotors.push(rotorSpin)
  }

  for (const g of batchStatic(gimbalHead, true)) track(g)
  markDynamic(gimbalHead)
  for (const g of batchStatic(droneTiltPivot, true)) track(g)
  root.add(droneGroup)

  // =========================================================================
  // 2. ARTICULATED EXPLORER ENGINEER (HUMANOID WALKER, 1.78m TALL)
  // =========================================================================
  const walkerGroup = new THREE.Group()
  walkerGroup.name = 'explorer-walker'
  walkerGroup.visible = false

  const jacketMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.68,
      metalness: 0.08,
    }),
  )
  const vestTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.45,
      metalness: 0.2,
    }),
  )
  const trousersMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.85,
    }),
  )
  const sneakerSoleMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.55,
    }),
  )
  const skinToneMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d6a584',
      roughness: 0.62,
    }),
  )
  const hairMat = track(
    new THREE.MeshStandardMaterial({
      color: '#18181b',
      roughness: 0.85,
    }),
  )

  const walkerBody = new THREE.Group()
  walkerGroup.add(walkerBody)

  // Tailored Techwear Jacket Torso + Amber Accent Zip/Collar
  const torsoMesh = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.205, 0.38, 8, 16)),
    jacketMat,
  )
  torsoMesh.position.set(0, 1.12, 0)
  torsoMesh.scale.set(1.08, 1, 0.72)
  torsoMesh.castShadow = true
  torsoMesh.receiveShadow = true
  walkerBody.add(torsoMesh)

  const collarMesh = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.145, 0.032, 8, 20)),
    vestTrimMat,
  )
  collarMesh.rotation.x = Math.PI / 2
  collarMesh.position.set(0, 1.4, 0)
  walkerBody.add(collarMesh)

  // Hardshell Laptop Backpack + Status Strip
  const packMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.31, 0.41, 0.15)),
    darkCarbonMat,
  )
  packMesh.position.set(0, 1.14, 0.19)
  packMesh.castShadow = true
  const packPocket = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.25, 0.18, 0.05)),
    mavicGraphiteMat,
  )
  packPocket.position.set(0, 1.04, 0.27)
  const packLed = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.045, 0.16, 0.02)),
    batteryLedMat,
  )
  packLed.position.set(0, 1.24, 0.27)
  walkerBody.add(packMesh, packPocket, packLed)

  // Head + Styled Hair + Sleek Sunglasses/Visor
  const headGroup = new THREE.Group()
  headGroup.position.set(0, 1.58, 0)
  const headMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.145, 18, 16)),
    skinToneMat,
  )
  headMesh.castShadow = true
  const hairCap = new THREE.Mesh(
    track(
      new THREE.SphereGeometry(
        0.152,
        16,
        12,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.58,
      ),
    ),
    hairMat,
  )
  hairCap.position.y = 0.015
  hairCap.rotation.x = -0.18
  const glasses = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.22, 0.052, 0.08)),
    lensGlassMat,
  )
  glasses.position.set(0, 0.015, -0.115)
  headGroup.add(headMesh, hairCap, glasses)
  walkerBody.add(headGroup)

  const createArm = () => {
    const pivot = new THREE.Group()
    const sleeve = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.064, 0.4, 6, 12)),
      jacketMat,
    )
    sleeve.position.y = -0.25
    sleeve.castShadow = true
    const hand = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.055, 10, 10)),
      skinToneMat,
    )
    hand.position.y = -0.49
    pivot.add(sleeve, hand)
    return pivot
  }

  const createLeg = () => {
    const pivot = new THREE.Group()
    const leg = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.084, 0.55, 6, 12)),
      trousersMat,
    )
    leg.position.y = -0.35
    leg.castShadow = true
    const shoeUpper = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.16, 0.09, 0.27)),
      darkCarbonMat,
    )
    shoeUpper.position.set(0, -0.71, -0.045)
    shoeUpper.castShadow = true
    const shoeSole = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.17, 0.035, 0.285)),
      sneakerSoleMat,
    )
    shoeSole.position.set(0, -0.765, -0.045)
    pivot.add(leg, shoeUpper, shoeSole)
    return pivot
  }

  const leftArm = createArm()
  leftArm.position.set(-0.28, 1.35, 0)
  const rightArm = createArm()
  rightArm.position.set(0.28, 1.35, 0)
  walkerBody.add(leftArm, rightArm)

  const leftLeg = createLeg()
  leftLeg.position.set(-0.115, 0.8, 0)
  const rightLeg = createLeg()
  rightLeg.position.set(0.115, 0.8, 0)
  walkerBody.add(leftLeg, rightLeg)

  root.add(walkerGroup)

  const character = assets ? createPlayerCharacter(assets) : null
  if (character) {
    walkerBody.visible = false
    walkerGroup.add(character.group)
  }

  // =========================================================================
  // 3. GROUND-PROJECTED TELEMETRY RING & DOWNWASH POOL LIGHT
  // =========================================================================
  const groundRingGeo = track(new THREE.RingGeometry(0.66, 0.71, 72))
  groundRingGeo.rotateX(-Math.PI / 2)
  const groundRingMat = track(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
  )
  const groundRing = new THREE.Mesh(groundRingGeo, groundRingMat)
  groundRing.userData.noAO = true
  groundRing.position.y = 0.03

  const dronePoolLight = new THREE.PointLight('#38bdf8', 0, 11, 2)
  dronePoolLight.position.set(0, -0.3, 0)
  root.add(dronePoolLight)

  return {
    root,
    droneGroup,
    walkerGroup,
    groundRing,
    update(state: KinematicState, nowSec: number, dt: number) {
      root.position.set(state.x, state.y, state.z)
      root.rotation.y = -state.heading

      const isDrone = state.mode === 'drone'
      droneGroup.visible = isDrone
      walkerGroup.visible = !isDrone

      const nightBoost = 1 + U.uNight.value * 1.5
      navRedMat.emissiveIntensity = 1.6 * nightBoost
      navGreenMat.emissiveIntensity = 1.6 * nightBoost
      if (state.stun > 0) {
        // Fault strobe while recovering from a knock
        navRedMat.emissiveIntensity = Math.sin(nowSec * 55) > 0 ? 7 : 0.2
      }
      batteryLedMat.emissiveIntensity =
        (1.1 + Math.sin(nowSec * 3.0) * 0.25) * nightBoost
      dronePoolLight.intensity = isDrone ? 0.7 + U.uNight.value * 5.5 : 0
      dronePoolLight.visible = dronePoolLight.intensity > 0.05

      if (isDrone) {
        droneTiltPivot.rotation.x = -state.pitch
        droneTiltPivot.rotation.z = state.roll
        // Real 3-axis DJI Gimbal counter-stabilization keeps camera horizon level!
        gimbalHead.rotation.x = state.pitch * 0.85
        gimbalHead.rotation.z = -state.roll * 0.85

        const spinRate = 32 + state.speedNorm * 26
        for (let i = 0; i < rotors.length; i++) {
          rotors[i].rotation.y +=
            (i % 2 === 0 ? 1 : -1) * spinRate * Math.max(dt, 0.016)
        }
      } else if (character) {
        character.update(
          Math.hypot(state.vx, state.vz),
          state.y > sampleGroundHeight(state.x, state.z) + 0.12,
          dt,
        )
      } else {
        const speed = Math.hypot(state.vx, state.vz)
        const strideAmp = Math.min(1, speed / 5.5) * 0.68
        const phase = state.walkCycle
        leftLeg.rotation.x = Math.sin(phase) * strideAmp
        rightLeg.rotation.x = -Math.sin(phase) * strideAmp
        leftArm.rotation.x = -Math.sin(phase) * strideAmp * 0.78
        rightArm.rotation.x = Math.sin(phase) * strideAmp * 0.78
        walkerBody.position.y =
          strideAmp > 0.03
            ? Math.abs(Math.cos(phase)) * 0.055 * (strideAmp / 0.68)
            : Math.sin(nowSec * 2.1) * 0.012
        walkerBody.rotation.x = -state.pitch
      }

      const gY = sampleHoverHeight(state.x, state.z)
      groundRing.position.set(state.x, gY + 0.028, state.z)
      const pulse = 1 + Math.sin(nowSec * 3.2) * 0.05
      groundRing.scale.setScalar(isDrone ? 1.05 * pulse : 0.72)
      groundRing.visible = isDrone
      groundRingMat.opacity = 0.4 + U.uNight.value * 0.25
    },
    dispose() {
      for (const d of disposables) d.dispose()
    },
  }
}
