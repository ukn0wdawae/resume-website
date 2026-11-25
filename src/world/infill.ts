// The ordinary buildings between the landmarks: brick lofts, stone terraces and glass offices with
// shopfronts, awnings and blade signs, so the road reads as a street.
import * as THREE from 'three'
import { canvasTex, Kit, place } from './kit'
import { INFILL, STREET, type Infill } from './layout'
import { addBox, addBrickWindows, type Palette, type Track } from './palette'

export function buildInfill(parent: THREE.Group, mats: Palette, track: Track) {
  // All shop names share one texture, so every fascia is a single material
  const ROW = 96
  const atlas = track(
    canvasTex(1024, ROW * INFILL.length, (c, w) => {
      INFILL.forEach((b, i) => {
        c.fillStyle = '#171a1d'
        c.fillRect(0, i * ROW, w, ROW)
        c.fillStyle = '#f0e6d2'
        c.font = '600 50px Geist, system-ui, sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.letterSpacing = '8px'
        c.fillText(b.name, w / 2, i * ROW + ROW / 2 + 2)
      })
    }),
  )
  const fasciaMat = track(
    new THREE.MeshStandardMaterial({
      map: atlas,
      emissiveMap: atlas,
      emissive: '#ffffff',
      emissiveIntensity: 0.3,
      roughness: 0.5,
    }),
  )
  const shopGlass = track(new THREE.BoxGeometry(1, 1, 1))
  const bladeGeo = track(
    new THREE.CylinderGeometry(0.4, 0.4, 0.07, 32).rotateZ(Math.PI / 2),
  )
  const bladeMat = track(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }),
  )
  const signs = new Kit().def('bladeSign', bladeGeo, bladeMat)

  INFILL.forEach(build)
  signs.build(parent)

  function build(b: Infill, index: number) {
    const g = new THREE.Group()
    g.position.set(b.side * STREET.buildingLine, 0, b.z)
    g.rotation.y = b.side > 0 ? -Math.PI / 2 : Math.PI / 2
    parent.add(g)
    const shop = 3.7
    const wall =
      b.style === 'stone'
        ? mats.paleBrick
        : b.style === 'loft'
          ? mats.brick
          : mats.cityGlass

    // Upper floors
    addBox(
      g,
      track,
      wall,
      [b.w, b.h - shop, b.d],
      [0, shop + (b.h - shop) / 2, -b.d / 2],
    )
    if (b.style !== 'glass') {
      const floors = Math.floor((b.h - shop - 0.6) / 3.1)
      for (let f = 0; f < floors; f++) {
        addBrickWindows(g, track, mats, {
          w: b.w,
          d: b.d,
          cz: -b.d / 2,
          yBase: shop + 0.75 + f * 3.1,
          ww: b.style === 'loft' ? 1.7 : 1.2,
          wh: 1.85,
          pitch: b.style === 'loft' ? 2.5 : 2.1,
          faces: ['+z', '+x', '-x'],
        })
      }
    }
    // Cornice and parapet
    addBox(
      g,
      track,
      mats.stone,
      [b.w + 0.5, 0.34, b.d + 0.4],
      [0, b.h + 0.02, -b.d / 2 + 0.05],
    )
    addBox(g, track, mats.stone, [b.w + 0.2, 0.5, 0.3], [0, b.h + 0.4, -0.1])
    addBox(
      g,
      track,
      mats.stone,
      [b.w + 0.2, 0.36, b.d + 0.16],
      [0, shop, -b.d / 2 + 0.08],
    )

    // Shopfront: piers, stall riser, glass, fascia
    const pier = 0.55
    addBox(
      g,
      track,
      wall === mats.cityGlass ? mats.darkStone : wall,
      [b.w, shop, b.d - 0.5],
      [0, shop / 2, -b.d / 2 - 0.25],
    )
    for (const x of [-b.w / 2 + pier / 2, 0, b.w / 2 - pier / 2]) {
      addBox(g, track, mats.stone, [pier, shop, 0.56], [x, shop / 2, -0.26])
    }
    const bay = (b.w - pier * 3) / 2
    const panes = new Kit().def('winShop', shopGlass, mats.windowGlass, {
      cast: false,
    })
    for (const k of [-1, 1]) {
      const x = k * (bay / 2 + pier / 2)
      addBox(g, track, mats.darkSteel, [bay, 0.5, 0.2], [x, 0.25, -0.12])
      panes.add(
        'winShop',
        place(x, 0.5 + (shop - 1.2) / 2, -0.12, 0, bay, shop - 1.2, 0.1),
      )
      addBox(g, track, mats.darkSteel, [bay, 0.7, 0.26], [x, shop - 0.35, -0.1])
    }
    // Door
    addBox(
      g,
      track,
      mats.darkSteel,
      [1.16, 2.5, 0.14],
      [bay / 2 + pier / 2, 1.25, -0.05],
    )
    panes.add(
      'winShop',
      place(bay / 2 + pier / 2, 1.22, -0.04, 0, 0.94, 2.2, 0.16),
    )
    panes.build(g)
    addBox(
      g,
      track,
      mats.brass,
      [0.04, 0.5, 0.07],
      [bay / 2 + pier / 2 + 0.36, 1.15, 0.06],
      { cast: false },
    )

    // Striped awning over the first bay
    const stripes = track(
      canvasTex(256, 32, (c, w, h) => {
        for (let i = 0; i < 12; i++) {
          c.fillStyle = i % 2 ? '#efe9dc' : b.awning
          c.fillRect((i * w) / 12, 0, w / 12, h)
        }
      }),
    )
    const awningMat = track(
      new THREE.MeshStandardMaterial({
        map: stripes,
        roughness: 0.9,
        side: THREE.DoubleSide,
      }),
    )
    for (const k of b.style === 'glass' ? [] : [-1, 1]) {
      const x = k * (bay / 2 + pier / 2)
      const slope = new THREE.Mesh(
        track(new THREE.PlaneGeometry(bay, 1.5)),
        awningMat,
      )
      slope.position.set(x, shop - 0.72, 0.66)
      slope.rotation.x = -Math.PI / 2 + 0.42
      slope.castShadow = true
      const flap = new THREE.Mesh(
        track(new THREE.PlaneGeometry(bay, 0.22)),
        awningMat,
      )
      flap.position.set(x, shop - 1.13, 1.345)
      g.add(slope, flap)
    }

    // Fascia lettering and a hanging blade sign
    const fasciaGeo = track(
      new THREE.PlaneGeometry(Math.min(7, b.w - 1.2), 0.62),
    )
    {
      const uv = fasciaGeo.attributes.uv as THREE.BufferAttribute
      const n = INFILL.length
      for (let i = 0; i < uv.count; i++) {
        uv.setY(i, 1 - (index + 1 - uv.getY(i)) / n)
      }
    }
    const fascia = new THREE.Mesh(fasciaGeo, fasciaMat)
    fascia.position.set(0, shop - 0.33, 0.09)
    g.add(fascia)
    const bracket = addBox(
      g,
      track,
      mats.darkSteel,
      [0.05, 0.05, 1],
      [-b.w / 2 + 0.5, shop + 1.05, 0.5],
    )
    bracket.castShadow = false
    g.updateMatrixWorld(true)
    signs.add(
      'bladeSign',
      g.matrixWorld.clone().multiply(place(-b.w / 2 + 0.5, shop + 0.6, 0.62)),
      new THREE.Color(b.awning),
    )

    // Roof plant
    const kit = new Kit().def(
      'plant',
      track(new THREE.BoxGeometry(2, 1.2, 1.5)),
      mats.steel,
    )
    kit.add('plant', place(b.w * 0.2, b.h + 0.8, -b.d * 0.55))
    if (b.style !== 'stone') {
      kit.add('plant', place(-b.w * 0.22, b.h + 0.8, -b.d * 0.7, Math.PI / 2))
    }
    kit.build(g)
  }
}
