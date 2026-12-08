// Open, furnished ground floors behind real glass. The layout (and who works where) comes from
// `lobby-data.ts`; this builds the rooms, places scanned furniture, and makes what is not scanned.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { DistrictId } from '@/lib/world-types'
import type { FurnitureId, WorldAssets } from './assets'
import { batchStatic, markDynamic } from './batch'
import { DISTRICT_BY_ID } from './constants'
import { U } from './env'
import { Kit, lathe, place, rng } from './kit'
import { DOOR_HALF, FLOOR_Y, ROTUNDA, SITES } from './layout'
import { LOBBIES, type BuiltItemId, type LobbyItem } from './lobby-data'
import { instanceModel, renderBudget } from './materials'
import { addBox, type Palette, type Track } from './palette'
import { createScreens } from './screens'

/** A cover picture for a lobby's big screen, by district */
export type Exhibits = Partial<Record<DistrictId, THREE.Texture>>

/** Width over height of every `screenwall` */
const SCREEN_ASPECT = 2

/** Crops a picture to fill a screen without stretching it */
export function fitCover(tex: THREE.Texture, aspect = SCREEN_ASPECT) {
  const img = tex.image as { width?: number; height?: number } | undefined
  const ratio = img?.width && img.height ? img.width / img.height : aspect
  if (ratio < aspect) {
    tex.repeat.set(1, ratio / aspect)
    tex.offset.set(0, (1 - ratio / aspect) / 2)
  } else {
    tex.repeat.set(aspect / ratio, 1)
    tex.offset.set((1 - aspect / ratio) / 2, 0)
  }
}

export interface LobbiesController {
  update: (nowSec: number, dt: number, focus: THREE.Vector3) => void
}

/** Beyond this, a room's contents are not drawn */
const ROOM_RANGE = 46

export function buildLobbies(
  parent: THREE.Group,
  assets: WorldAssets,
  mats: Palette,
  track: Track,
  gallery: THREE.Texture[],
  exhibits: Exhibits = {},
): LobbiesController {
  const screens = createScreens(track)
  // The lobby being furnished, so its screen can show that district's newest cover
  let exhibit: THREE.Texture | undefined
  const rooms: { z: number; x: number; g: THREE.Group }[] = []
  let robotTurret: THREE.Object3D | null = null
  let robotShoulder: THREE.Object3D | null = null
  let robotElbow: THREE.Object3D | null = null
  let weldTip: THREE.Mesh | null = null
  const leds: THREE.MeshStandardMaterial[] = []

  const box = (w: number, h: number, d: number, r = 0.02) =>
    track(
      new RoundedBoxGeometry(
        w,
        h,
        d,
        3,
        Math.min(r, w / 2.2, h / 2.2, d / 2.2),
      ),
    )

  const ledMat = (color: string) => {
    const m = track(
      new THREE.MeshStandardMaterial({
        color: '#06080a',
        emissive: color,
        emissiveIntensity: 1.6,
      }),
    )
    leds.push(m)
    return m
  }
  const ledGreen = ledMat('#34d399')
  const ledBlue = ledMat('#38bdf8')
  const ledAmber = ledMat('#fbbf24')
  const rugMats = ['#7c4a3a', '#2f4858'].map((c) =>
    track(new THREE.MeshStandardMaterial({ color: c, roughness: 1 })),
  )
  const robotYellow = track(
    new THREE.MeshPhysicalMaterial({
      color: '#e0a106',
      metalness: 0.15,
      roughness: 0.35,
      clearcoat: 0.6,
    }),
  )
  const hazard = track(
    new THREE.MeshStandardMaterial({ color: '#d8a400', roughness: 0.8 }),
  )

  for (const id of Object.keys(SITES) as DistrictId[]) {
    const s = SITES[id]
    const l = LOBBIES[id]
    const shell = new THREE.Group()
    shell.position.set(s.x, 0, s.z)
    shell.rotation.y = s.yaw
    parent.add(shell)
    if (s.round) buildDrum(shell)
    else buildRoom(id, shell)

    // Contents live in their own group so a whole room can be skipped when far away
    const g = new THREE.Group()
    g.name = `lobby-${id}`
    g.position.copy(shell.position)
    g.rotation.y = s.yaw
    parent.add(g)
    rooms.push({ x: s.x, z: s.z, g })

    const scanned = new Map<FurnitureId, THREE.Matrix4[]>()
    exhibit = exhibits[id]
    for (const it of l.items) {
      const model = assets.furniture.get(it.m as FurnitureId)
      if (model) {
        const m = place(
          it.x,
          FLOOR_Y + (it.y ?? 0),
          it.z,
          it.yaw ?? 0,
          it.s ?? 1,
          it.s ?? 1,
          it.s ?? 1,
        )
        const list = scanned.get(it.m as FurnitureId)
        if (list) list.push(m)
        else scanned.set(it.m as FurnitureId, [m])
      } else {
        make(it, g)
      }
    }
    for (const [m, list] of scanned) {
      instanceModel(g, assets.furniture.get(m), list, {
        decor: m !== 'desk' && m !== 'sofa' && m !== 'armchair',
        cast: !/lamp|succulent|vase|circuit|microscope/.test(m),
      })
    }
    for (const geo of batchStatic(g)) track(geo)
    markDynamic(g)
  }

  // ------------------------------------------------------------------ Shells
  function storefront(g: THREE.Group, w: number, h: number) {
    const side = w / 2 - DOOR_HALF
    for (const k of [-1, 1]) {
      const x = k * (DOOR_HALF + side / 2)
      const pane = new THREE.Mesh(
        track(new THREE.PlaneGeometry(side, h)),
        mats.glass,
      )
      pane.position.set(x, FLOOR_Y + h / 2, 0)
      pane.userData.noAO = true
      g.add(pane)
      const n = Math.max(2, Math.round(side / 1.6))
      for (let i = 0; i <= n; i++) {
        addBox(
          g,
          track,
          mats.darkSteel,
          [0.06, h, 0.1],
          [k * (DOOR_HALF + (side * i) / n), FLOOR_Y + h / 2, 0],
        )
      }
      addBox(
        g,
        track,
        mats.darkSteel,
        [side, 0.1, 0.12],
        [x, FLOOR_Y + 0.05, 0],
      )
      addBox(
        g,
        track,
        mats.darkSteel,
        [side, 0.07, 0.1],
        [x, FLOOR_Y + 2.7, 0],
        { cast: false },
      )
      // Door leaf, folded back flat against the glass
      const leaf = new THREE.Mesh(
        track(new THREE.PlaneGeometry(DOOR_HALF - 0.1, 2.55)),
        mats.glass,
      )
      leaf.position.set(k * (DOOR_HALF + DOOR_HALF / 2), FLOOR_Y + 1.32, -0.12)
      leaf.userData.noAO = true
      g.add(leaf)
      addBox(
        g,
        track,
        mats.aluminum,
        [0.03, 0.9, 0.05],
        [k * (DOOR_HALF * 1.86), FLOOR_Y + 1.1, -0.16],
        { cast: false },
      )
    }
    const top = new THREE.Mesh(
      track(new THREE.PlaneGeometry(DOOR_HALF * 2, Math.max(0.1, h - 2.7))),
      mats.glass,
    )
    top.position.set(0, FLOOR_Y + 2.7 + (h - 2.7) / 2, 0)
    top.userData.noAO = true
    g.add(top)
    addBox(
      g,
      track,
      mats.darkSteel,
      [DOOR_HALF * 2, 0.09, 0.12],
      [0, FLOOR_Y + 2.7, 0],
    )
    addBox(
      g,
      track,
      mats.darkSteel,
      [w, 0.12, 0.14],
      [0, FLOOR_Y + h - 0.06, 0],
    )
    addBox(
      g,
      track,
      mats.rubber,
      [DOOR_HALF * 1.7, 0.014, 1],
      [0, FLOOR_Y + 0.008, 0.65],
      { cast: false },
    )
  }

  function buildRoom(id: DistrictId, g: THREE.Group) {
    const l = LOBBIES[id]
    const floor =
      id === 'mechanical'
        ? mats.floorConcrete
        : id === 'about' || id === 'blog'
          ? mats.floorStone
          : mats.floorWood
    const wall = id === 'mechanical' ? mats.roomBrick : mats.plaster
    const plane = (
      w: number,
      h: number,
      mat: THREE.Material,
      pos: [number, number, number],
      rot: [number, number, number],
    ) => {
      const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), mat)
      m.position.set(...pos)
      m.rotation.set(...rot)
      m.receiveShadow = true
      g.add(m)
    }
    plane(l.w, l.d, floor, [0, FLOOR_Y + 0.006, -l.d / 2], [-Math.PI / 2, 0, 0])
    plane(
      l.w,
      l.d,
      mats.plaster,
      [0, FLOOR_Y + l.h - 0.004, -l.d / 2],
      [Math.PI / 2, 0, 0],
    )
    plane(l.w, l.h, wall, [0, FLOOR_Y + l.h / 2, -l.d + 0.01], [0, 0, 0])
    plane(
      l.d,
      l.h,
      wall,
      [-l.w / 2 + 0.01, FLOOR_Y + l.h / 2, -l.d / 2],
      [0, Math.PI / 2, 0],
    )
    plane(
      l.d,
      l.h,
      wall,
      [l.w / 2 - 0.01, FLOOR_Y + l.h / 2, -l.d / 2],
      [0, -Math.PI / 2, 0],
    )
    addBox(
      g,
      track,
      mats.darkSteel,
      [l.w, 0.1, 0.03],
      [0, FLOOR_Y + 0.05, -l.d + 0.02],
      { cast: false },
    )
    for (const k of [-1, 1]) {
      addBox(
        g,
        track,
        mats.darkSteel,
        [0.03, 0.1, l.d],
        [k * (l.w / 2 - 0.02), FLOOR_Y + 0.05, -l.d / 2],
        { cast: false },
      )
    }

    // Ceiling: recessed light lines between timber battens
    const rows = Math.max(2, Math.round(l.d / 2.4))
    for (let i = 0; i < rows; i++) {
      const z = -((i + 0.5) / rows) * l.d
      addBox(
        g,
        track,
        mats.ceilingGlow,
        [l.w * 0.82, 0.03, 0.14],
        [0, FLOOR_Y + l.h - 0.03, z],
        { cast: false, receive: false },
      )
    }
    if (id !== 'mechanical') {
      const battens = new Kit().def(
        'batten',
        box(0.06, 0.1, l.d - 0.3, 0.01),
        mats.oak,
        { cast: false },
      )
      for (let x = -l.w / 2 + 0.4; x < l.w / 2 - 0.2; x += 0.42) {
        battens.add('batten', place(x, FLOOR_Y + l.h - 0.12, -l.d / 2))
      }
      battens.build(g)
      // Slatted timber feature wall behind the screens
      const slats = new Kit().def(
        'slat',
        box(0.05, l.h - 0.3, 0.04, 0.008),
        mats.oak,
        { cast: false },
      )
      for (let x = -l.w / 2 + 0.15; x < l.w / 2; x += 0.13) {
        slats.add('slat', place(x, FLOOR_Y + l.h / 2, -l.d + 0.04))
      }
      slats.build(g)
    } else {
      const beams = new Kit()
        .def('beam', box(0.22, 0.34, l.d, 0.02), mats.darkSteel, {
          cast: false,
        })
        .def(
          'duct',
          track(
            new THREE.CylinderGeometry(0.22, 0.22, l.w - 0.6, 24).rotateZ(
              Math.PI / 2,
            ),
          ),
          mats.aluminum,
          { cast: false },
        )
      for (const x of [-3.6, 0, 3.6])
        beams.add('beam', place(x, FLOOR_Y + l.h - 0.18, -l.d / 2))
      beams.add('duct', place(0, FLOOR_Y + l.h - 0.62, -6.4))
      beams.build(g)
      // Painted work cell around the robot
      for (const [x, z, w, d] of [
        [2.7, -3.55, 3.6, 0.1],
        [0.9, -5.3, 0.1, 3.6],
        [2.7, -7.1, 3.6, 0.1],
        [4.5, -5.3, 0.1, 3.6],
      ]) {
        addBox(g, track, hazard, [w, 0.006, d], [x, FLOOR_Y + 0.01, z], {
          cast: false,
        })
      }
    }
    // A coloured wash along the top of the back wall ties each room to its district
    const accent = track(
      new THREE.MeshStandardMaterial({
        color: '#0a0a0a',
        emissive: DISTRICT_BY_ID[id].accent,
        emissiveIntensity: 1.4,
      }),
    )
    addBox(
      g,
      track,
      accent,
      [l.w * 0.9, 0.03, 0.03],
      [0, FLOOR_Y + l.h - 0.26, -l.d + 0.1],
      { cast: false, receive: false },
    )
    storefront(g, l.w, l.h)
  }

  function buildDrum(g: THREE.Group) {
    const H = LOBBIES.highlights.h
    const R = ROTUNDA.glass
    const floor = new THREE.Mesh(
      track(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2)),
      mats.floorWood,
    )
    floor.position.y = FLOOR_Y + 0.006
    floor.receiveShadow = true
    const ceil = new THREE.Mesh(
      track(new THREE.CircleGeometry(R + 1.4, 96).rotateX(Math.PI / 2)),
      mats.plaster,
    )
    ceil.position.y = FLOOR_Y + H - 0.01
    g.add(floor, ceil)
    for (const r of [2.2, 4.2]) {
      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(r, 0.05, 12, 96).rotateX(Math.PI / 2)),
        mats.ceilingGlow,
      )
      ring.position.y = FLOOR_Y + H - 0.12
      g.add(ring)
    }
    // Solid gallery wall round the back, glass to the street
    const half = (100 * Math.PI) / 180
    const wall = new THREE.Mesh(
      track(
        new THREE.CylinderGeometry(
          R,
          R,
          H,
          96,
          1,
          true,
          half,
          Math.PI * 2 - half * 2,
        ),
      ),
      track(
        new THREE.MeshStandardMaterial({
          color: '#ddd5c8',
          roughness: 0.95,
          envMapIntensity: 0.5,
          side: THREE.DoubleSide,
        }),
      ),
    )
    wall.position.y = FLOOR_Y + H / 2
    wall.castShadow = true
    wall.receiveShadow = true
    g.add(wall)
    const door = Math.asin(DOOR_HALF / R)
    for (const k of [-1, 1]) {
      const arcLen = half - door
      const pane = new THREE.Mesh(
        track(
          new THREE.CylinderGeometry(
            R,
            R,
            H,
            40,
            1,
            true,
            k > 0 ? door : -half,
            arcLen,
          ),
        ),
        mats.glass,
      )
      pane.position.y = FLOOR_Y + H / 2
      pane.userData.noAO = true
      g.add(pane)
      const n = 7
      for (let i = 0; i <= n; i++) {
        const a = k * (door + (arcLen * i) / n)
        const m = addBox(
          g,
          track,
          mats.darkSteel,
          [0.07, H, 0.1],
          [Math.sin(a) * R, FLOOR_Y + H / 2, Math.cos(a) * R],
        )
        m.rotation.y = a
      }
    }
    const lintel = new THREE.Mesh(
      track(
        new THREE.CylinderGeometry(R, R, H - 2.9, 20, 1, true, -door, door * 2),
      ),
      mats.glass,
    )
    lintel.position.y = FLOOR_Y + 2.9 + (H - 2.9) / 2
    lintel.userData.noAO = true
    g.add(lintel)
  }

  // ------------------------------------------------------------------ Built items
  function make(it: LobbyItem, g: THREE.Group) {
    const o = new THREE.Group()
    o.position.set(it.x, FLOOR_Y + (it.y ?? 0), it.z)
    o.rotation.y = it.yaw ?? 0
    g.add(o)
    const s = it.s ?? 1
    const v = it.variant ?? 0
    const add = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x = 0,
      y = 0,
      z = 0,
      ry = 0,
    ) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(x, y, z)
      m.rotation.y = ry
      m.castShadow = m.receiveShadow = true
      o.add(m)
      return m
    }
    const builders: Record<BuiltItemId, () => void> = {
      reception() {
        add(box(3.2, 1.02, 0.55, 0.05), mats.stone, 0, 0.51, 0.1)
        add(box(3.3, 0.06, 0.85, 0.02), mats.oak, 0, 1.06, 0)
        add(box(3.0, 0.05, 0.02), mats.ceilingGlow, 0, 0.08, 0.385)
        for (let i = 0; i < 24; i++)
          add(
            box(0.05, 0.86, 0.03, 0.008),
            mats.oak,
            -1.5 + i * 0.13,
            0.52,
            0.39,
          )
        add(box(0.5, 0.32, 0.02), screens.monitor(0), 0.5, 1.4, -0.2, Math.PI)
        add(box(0.06, 0.2, 0.06), mats.darkSteel, 0.5, 1.17, -0.18)
      },
      modeltable() {
        add(box(2.7, 0.08, 1.6, 0.02), mats.oak, 0, 0.86, 0)
        add(box(2.4, 0.06, 1.3, 0.02), mats.white, 0, 0.92, 0)
        for (const x of [-1.15, 1.15])
          for (const z of [-0.6, 0.6])
            add(box(0.07, 0.84, 0.07), mats.darkSteel, x, 0.42, z)
        // A scale model of the street it stands on
        add(box(2.3, 0.012, 0.13), mats.black, 0, 0.957, 0)
        add(box(0.06, 0.014, 1.2), mats.cyan, 0.25, 0.958, 0)
        const r = rng(9)
        const kit = new Kit().def('block', box(1, 1, 1, 0.02), mats.white)
        for (let i = 0; i < 11; i++) {
          for (const k of [-1, 1]) {
            const h = 0.06 + r() * 0.16
            kit.add(
              'block',
              place(
                -1.05 + i * 0.2,
                0.95 + h / 2,
                k * (0.2 + r() * 0.05),
                0,
                0.13,
                h,
                0.16,
              ),
            )
            if (r() > 0.4)
              kit.add(
                'block',
                place(
                  -1.05 + i * 0.2,
                  0.95 + h / 4,
                  k * 0.46,
                  0,
                  0.1,
                  h / 2,
                  0.12,
                ),
              )
          }
        }
        kit.build(o)
        add(
          track(new THREE.SphereGeometry(0.06, 24, 16)),
          mats.brass,
          -1.12,
          0.99,
          0,
        )
      },
      pedestal() {
        add(box(0.9 * s, 0.9, 0.9 * s, 0.02), mats.white, 0, 0.45, 0)
        add(box(0.96 * s, 0.05, 0.96 * s, 0.01), mats.darkStone, 0, 0.025, 0)
      },
      panel() {
        add(box(1.9, 2.5, 0.1, 0.02), mats.plasterDark, 0, 1.45, 0)
        const art = gallery.length
          ? track(
              new THREE.MeshStandardMaterial({
                map: gallery[v % gallery.length],
                emissiveMap: gallery[v % gallery.length],
                emissive: '#ffffff',
                emissiveIntensity: 0.28,
                roughness: 0.6,
              }),
            )
          : screens.wall(v)
        add(box(1.72, 1.16, 0.04, 0.01), mats.brass, 0, 1.72, 0.055)
        add(track(new THREE.PlaneGeometry(1.62, 1.06)), art, 0, 1.72, 0.08)
        add(box(0.5, 0.3, 0.02), mats.white, 0, 0.82, 0.06)
        add(box(1.2, 0.04, 0.1), mats.ceilingGlow, 0, 2.62, 0.2)
        for (const x of [-0.8, 0.8])
          add(box(0.06, 0.24, 0.6), mats.darkSteel, x, 0.12, 0)
      },
      screenwall() {
        const h = s / SCREEN_ASPECT
        add(box(s + 0.12, h + 0.12, 0.08, 0.02), mats.black, 0, 1.95, 0)
        let face: THREE.Material = screens.wall(v)
        if (exhibit) {
          fitCover(exhibit)
          face = track(
            new THREE.MeshStandardMaterial({
              color: '#05070a',
              emissive: '#ffffff',
              emissiveMap: exhibit,
              emissiveIntensity: 0.9,
              roughness: 0.65,
              envMapIntensity: 0.4,
            }),
          )
          face.name = 'exhibit'
          // One screen per lobby carries the cover
          exhibit = undefined
        }
        add(track(new THREE.PlaneGeometry(s, h)), face, 0, 1.95, 0.05)
      },
      rack() {
        add(box(0.62, 2.1, 0.86, 0.02), mats.black, 0, 1.05, 0)
        for (let i = 0; i < 13; i++) {
          add(
            box(0.52, 0.11, 0.02, 0.006),
            mats.darkSteel,
            0,
            0.2 + i * 0.145,
            0.435,
          )
          for (let k = 0; k < 4; k++) {
            add(
              box(0.016, 0.016, 0.012, 0.003),
              [ledGreen, ledBlue, ledGreen, ledAmber][(i * 3 + k + v) % 4],
              0.12 + k * 0.034,
              0.2 + i * 0.145,
              0.45,
            )
          }
        }
      },
      workbench() {
        add(box(2.7, 0.08, 1, 0.015), mats.oak, 0, 0.88, 0)
        add(box(2.6, 0.06, 0.9), mats.darkSteel, 0, 0.2, 0)
        for (const x of [-1.25, 1.25])
          for (const z of [-0.4, 0.4])
            add(box(0.09, 0.84, 0.09), mats.darkSteel, x, 0.42, z)
        add(box(2.6, 0.9, 0.03), mats.steel, 0, 1.55, -0.48)
        for (const x of [-1.28, 1.28])
          add(box(0.06, 1.1, 0.06), mats.darkSteel, x, 1.45, -0.46)
        // Tools hung on the board
        const r = rng(3 + Math.round(it.z * 10))
        for (let i = 0; i < 14; i++) {
          const len = 0.16 + r() * 0.24
          add(
            box(0.03, len, 0.02, 0.008),
            i % 3 ? mats.aluminum : mats.rubber,
            -1.15 + i * 0.175,
            1.82 - len / 2,
            -0.45,
          )
        }
        add(box(1.6, 0.035, 0.1), mats.ceilingGlow, 0, 2.06, -0.3)
        add(box(0.34, 0.02, 0.24), mats.white, 0.85, 0.93, 0.1, 0.2)
      },
      robot() {
        add(
          track(new THREE.CylinderGeometry(0.46, 0.54, 0.32, 48)),
          mats.darkSteel,
          0,
          0.16,
          0,
        )
        const turret = new THREE.Group()
        turret.position.y = 0.32
        o.add(markDynamic(turret))
        const part = (
          p: THREE.Object3D,
          geo: THREE.BufferGeometry,
          mat: THREE.Material,
          x: number,
          y: number,
          z: number,
        ) => {
          const m = new THREE.Mesh(geo, mat)
          m.position.set(x, y, z)
          m.castShadow = true
          p.add(m)
          return m
        }
        part(
          turret,
          track(
            lathe(
              [
                [0.001, 0],
                [0.4, 0],
                [0.4, 0.1],
                [0.32, 0.34],
                [0.3, 0.42],
                [0.001, 0.46],
              ],
              40,
            ),
          ),
          robotYellow,
          0,
          0,
          0,
        )
        const shoulder = new THREE.Group()
        shoulder.position.set(0, 0.5, 0.12)
        turret.add(shoulder)
        const drum = track(
          new THREE.CylinderGeometry(0.2, 0.2, 0.5, 36).rotateZ(Math.PI / 2),
        )
        part(shoulder, drum, mats.darkSteel, 0, 0, 0)
        part(shoulder, box(0.24, 1.15, 0.28, 0.1), robotYellow, 0, 0.56, 0)
        const elbow = new THREE.Group()
        elbow.position.set(0, 1.12, 0)
        shoulder.add(elbow)
        part(
          elbow,
          track(
            new THREE.CylinderGeometry(0.17, 0.17, 0.42, 36).rotateZ(
              Math.PI / 2,
            ),
          ),
          mats.darkSteel,
          0,
          0,
          0,
        )
        part(elbow, box(0.2, 0.22, 1.0, 0.08), robotYellow, 0, 0.06, 0.48)
        part(
          elbow,
          track(
            new THREE.CylinderGeometry(0.1, 0.12, 0.26, 28).rotateX(
              Math.PI / 2,
            ),
          ),
          mats.darkSteel,
          0,
          0.06,
          1.08,
        )
        part(
          elbow,
          track(new THREE.CylinderGeometry(0.03, 0.06, 0.24, 20)),
          mats.brass,
          0,
          -0.08,
          1.2,
        )
        const tip = part(
          elbow,
          track(new THREE.SphereGeometry(0.05, 16, 12)),
          ledBlue,
          0,
          -0.22,
          1.2,
        )
        robotTurret = turret
        robotShoulder = shoulder
        robotElbow = elbow
        weldTip = tip
        // Workpiece on a positioner
        add(
          track(new THREE.CylinderGeometry(0.34, 0.4, 0.8, 36)),
          mats.steel,
          0,
          0.4,
          1.15,
        )
        add(
          track(
            new THREE.TorusGeometry(0.3, 0.06, 16, 48).rotateX(Math.PI / 2),
          ),
          mats.aluminum,
          0,
          0.86,
          1.15,
        )
      },
      blackboard() {
        add(box(s + 0.2, 2.1, 0.06, 0.02), mats.oak, 0, 1.75, 0)
        add(
          track(new THREE.PlaneGeometry(s, 1.9)),
          screens.board(),
          0,
          1.75,
          0.04,
        )
        add(box(s, 0.05, 0.14), mats.oak, 0, 0.74, 0.08)
      },
      bookwall() {
        const len = s
        add(box(len, 2.5, 0.04), mats.oak, 0, 1.25, -0.16)
        const kit = new Kit()
          .def('board', box(1, 0.04, 0.34, 0.006), mats.oak)
          .def('post', box(0.045, 2.5, 0.34, 0.006), mats.oak)
          .def(
            'book',
            // A few centimetres wide: rounded corners would cost 50× the triangles, unseen
            track(new THREE.BoxGeometry(1, 1, 1)),
            track(
              new THREE.MeshStandardMaterial({
                color: '#ffffff',
                roughness: 0.82,
              }),
            ),
            { cast: false },
          )
        const r = rng(21 + v * 13)
        const tones = [
          '#7a2e22',
          '#2d4a5c',
          '#8a6a2f',
          '#3d5a3a',
          '#52324f',
          '#b7a88a',
          '#1f2a36',
          '#a14a2e',
        ].map((c) => new THREE.Color(c))
        for (let y = 0; y < 6; y++)
          kit.add('board', place(0, 0.06 + y * 0.48, 0, 0, len, 1, 1))
        const bays = Math.round(len / 0.95)
        for (let i = 0; i <= bays; i++)
          kit.add('post', place(-len / 2 + (i * len) / bays, 1.25, 0))
        for (let y = 0; y < 5; y++) {
          let x = -len / 2 + 0.08
          while (x < len / 2 - 0.1) {
            if (r() < 0.06) {
              x += 0.14
              continue
            }
            const w = 0.025 + r() * 0.035
            const h = 0.24 + r() * 0.14
            kit.add(
              'book',
              place(
                x + w / 2,
                0.08 + y * 0.48 + h / 2,
                0.02 - r() * 0.02,
                0,
                w,
                h,
                0.2 + r() * 0.06,
              ),
              tones[(r() * tones.length) | 0],
            )
            x += w + 0.003
          }
        }
        kit.build(o)
      },
      mictable() {
        add(
          track(new THREE.CylinderGeometry(0.8, 0.8, 0.06, 64)),
          mats.oak,
          0,
          0.72,
          0,
        )
        add(
          track(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 24)),
          mats.darkSteel,
          0,
          0.36,
          0,
        )
        add(
          track(new THREE.CylinderGeometry(0.42, 0.46, 0.04, 48)),
          mats.darkSteel,
          0,
          0.02,
          0,
        )
        for (const a of [Math.PI, 1.2, -1.2]) {
          const x = Math.sin(a) * 0.52
          const z = Math.cos(a) * 0.52
          add(
            track(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 24)),
            mats.black,
            x,
            0.76,
            z,
          )
          add(
            track(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 12)),
            mats.darkSteel,
            x,
            0.87,
            z,
          )
          add(
            track(new THREE.CapsuleGeometry(0.045, 0.09, 8, 20)),
            mats.black,
            x,
            1.02,
            z,
          )
        }
        add(
          track(new THREE.CylinderGeometry(0.04, 0.034, 0.09, 20)),
          mats.white,
          0.1,
          0.8,
          0.12,
        )
      },
      tripod() {
        add(
          track(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 16)),
          mats.darkSteel,
          0,
          1.13,
          0,
        )
        const leg = track(new THREE.CylinderGeometry(0.018, 0.022, 1.02, 12))
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2
          const m = add(
            leg,
            mats.darkSteel,
            Math.sin(a) * 0.19,
            0.48,
            Math.cos(a) * 0.19,
          )
          m.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(
              -Math.sin(a) * 0.37,
              1,
              -Math.cos(a) * 0.37,
            ).normalize(),
          )
        }
      },
      rug() {
        add(box(s, 0.012, s * 0.72, 0.005), rugMats[v % 2], 0, 0.012, 0)
        add(
          box(s - 0.3, 0.013, s * 0.72 - 0.3, 0.005),
          rugMats[(v + 1) % 2],
          0,
          0.0125,
          0,
        )
        add(
          box(s - 0.5, 0.014, s * 0.72 - 0.5, 0.005),
          rugMats[v % 2],
          0,
          0.013,
          0,
        )
      },
      monitor() {
        add(box(0.62, 0.38, 0.03, 0.012), mats.black, 0, 0.36, 0)
        add(
          track(new THREE.PlaneGeometry(0.58, 0.34)),
          screens.monitor(v),
          0,
          0.36,
          0.017,
        )
        add(box(0.05, 0.2, 0.04), mats.darkSteel, 0, 0.1, -0.03)
        add(box(0.22, 0.015, 0.18, 0.006), mats.darkSteel, 0, 0.008, -0.02)
        add(box(0.42, 0.018, 0.14, 0.006), mats.black, 0.02, 0.01, 0.3)
        add(box(0.06, 0.025, 0.1, 0.012), mats.black, 0.32, 0.013, 0.3)
      },
      laptop() {
        add(box(0.32, 0.014, 0.22, 0.005), mats.aluminum, 0, 0.008, 0)
        const lid = add(
          box(0.32, 0.21, 0.01, 0.005),
          mats.aluminum,
          0,
          0.11,
          -0.13,
        )
        lid.rotation.x = -0.25
        const scr = add(
          track(new THREE.PlaneGeometry(0.295, 0.185)),
          screens.monitor(v),
          0,
          0.111,
          -0.123,
        )
        scr.rotation.x = -0.25
      },
      onair() {
        add(box(1.1, 0.36, 0.08, 0.03), mats.black, 0, 0, 0)
        add(
          track(new THREE.PlaneGeometry(0.98, 0.26)),
          screens.onAir(),
          0,
          0,
          0.045,
        )
      },
    }
    builders[it.m as BuiltItemId]?.()
  }

  // ------------------------------------------------------------------ Lights
  // Two warm lights follow the visitor to whichever rooms are closest
  const lights = Array.from(
    {
      length: renderBudget.lowPower ? 0 : renderBudget.lite ? 1 : 2,
    },
    () => {
      const p = new THREE.PointLight('#ffdcae', 0, 15, 1.7)
      parent.add(p)
      return { p, room: -1, k: 0 }
    },
  )
  const near = rooms.map((_, i) => i)

  return {
    update(nowSec, dt, focus) {
      const night = U.uNight.value
      mats.ceilingGlow.emissiveIntensity = 1.15 + night * 0.5
      ledGreen.emissiveIntensity = 1.2 + Math.sin(nowSec * 9) * 0.7
      ledBlue.emissiveIntensity = 1.6 + Math.sin(nowSec * 6.3 + 1) * 0.9
      ledAmber.emissiveIntensity = Math.sin(nowSec * 4.1) > 0.2 ? 1.8 : 0.2

      for (const r of rooms) {
        r.g.visible =
          (r.x - focus.x) ** 2 + (r.z - focus.z) ** 2 < ROOM_RANGE * ROOM_RANGE
      }
      if (robotTurret && robotShoulder && robotElbow) {
        robotTurret.rotation.y = Math.sin(nowSec * 0.8) * 0.5
        robotShoulder.rotation.x = 0.12 + Math.sin(nowSec * 1.1) * 0.16
        robotElbow.rotation.x = 0.35 + Math.sin(nowSec * 1.6 + 0.6) * 0.2
        if (weldTip)
          weldTip.scale.setScalar(0.8 + Math.abs(Math.sin(nowSec * 31)) * 0.9)
      }

      near.sort(
        (a, b) =>
          (rooms[a].x - focus.x) ** 2 +
          (rooms[a].z - focus.z) ** 2 -
          (rooms[b].x - focus.x) ** 2 -
          (rooms[b].z - focus.z) ** 2,
      )
      const want = near.slice(0, lights.length)
      for (const l of lights) {
        const keep = want.includes(l.room)
        l.k += ((keep ? 1 : 0) - l.k) * (1 - Math.exp(-4 * dt))
        if (!keep && l.k < 0.04) {
          const next = want.find((i) => !lights.some((o) => o.room === i))
          if (next !== undefined) {
            l.room = next
            const g = rooms[next].g
            const id = g.name.slice(6) as DistrictId
            l.p.position.set(
              0,
              FLOOR_Y + LOBBIES[id].h * 0.72,
              SITES[id].round ? 0 : -LOBBIES[id].d * 0.5,
            )
            g.localToWorld(l.p.position)
          }
        }
        l.p.intensity = l.k * (13 + night * 22)
      }
    },
  }
}
