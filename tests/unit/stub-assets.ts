import * as THREE from 'three'
import { emptyWorldAssets, type WorldAssets } from '@/world/assets'

/** Minimal stand-ins with the node names and clips the real GLBs carry. */
export function stubAssets(): WorldAssets {
  const assets = emptyWorldAssets()
  const named = (name: string) => new THREE.MeshStandardMaterial({ name })
  for (const id of ['concept', 'ev', 'gt', 'hyper'] as const) {
    const car = new THREE.Group()
    for (const lod of ['lod0', 'lod1']) {
      const root = new THREE.Group()
      root.name = lod
      const body = new THREE.Group()
      body.name = `body_${lod}`
      for (const m of ['paint', 'glass', 'gloss', 'chrome', 'tail']) {
        body.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4.6), named(m)))
      }
      root.add(body)
      for (const [k, x, z] of [
        ['FL', 0.9, 1.3],
        ['FR', -0.9, 1.3],
        ['RL', 0.9, -1.4],
        ['RR', -0.9, -1.4],
      ] as const) {
        const hub = new THREE.Group()
        hub.name = `wheel_${k}_${lod}`
        hub.position.set(x, 0.42, z)
        hub.userData.radius = 0.42
        const spin = new THREE.Group()
        spin.name = `spin_${k}_${lod}`
        spin.add(
          new THREE.Mesh(new THREE.BoxGeometry(), named('tire')),
          new THREE.Mesh(new THREE.BoxGeometry(), named('rim')),
        )
        hub.add(spin)
        root.add(hub)
      }
      car.add(root)
    }
    assets.cars.set(id, car)
  }
  for (const set of ['m', 'f'] as const) {
    const scene = new THREE.Group()
    const hips = new THREE.Object3D()
    hips.name = 'Bip01'
    hips.position.y = 89.5
    scene.add(hips)
    assets.people.push({
      id: set === 'm' ? 'p02' : 'p08',
      set,
      gltf: { scene } as unknown as WorldAssets['people'][number]['gltf'],
    })
    for (const c of [
      'walk_a',
      'walk_b',
      'walk_c',
      'idle',
      'talk',
      'listen',
      'phone',
      'sit',
    ]) {
      assets.clips.set(
        `${set}_${c}`,
        new THREE.AnimationClip(`${set}_${c}`, 1.2, [
          new THREE.VectorKeyframeTrack(
            'Bip01.position',
            [0, 1.2],
            [0, 89.5, 0, 0, 89.5, 0],
          ),
        ]),
      )
    }
  }
  return assets
}
