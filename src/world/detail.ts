// Distance-based detail: small things stop drawing once they are a few pixels tall, and ambient
// occlusion is skipped where it could not be seen.
import * as THREE from 'three'
import { renderBudget } from './materials'

export interface DetailController {
  update: (camera: THREE.Vector3) => void
}

interface Entry {
  o: THREE.Mesh
  center: THREE.Vector3
  radius: number
  /** Beyond this many metres the object is not drawn */
  far: number
  ao: boolean
}

const AO_RANGE = 58

export function createDetail(root: THREE.Object3D): DetailController {
  root.updateMatrixWorld(true)
  const entries: Entry[] = []
  const reach = renderBudget.lite ? 0.55 : 1
  const m = new THREE.Matrix4()
  const scale = new THREE.Vector3()

  const visit = (o: THREE.Object3D) => {
    if (o.userData.dynamic && !o.name.startsWith('lobby-')) return
    const mesh = o as THREE.Mesh
    if (mesh.isMesh) {
      const inst = o as THREE.InstancedMesh
      const geo = mesh.geometry
      if (!geo.boundingSphere) geo.computeBoundingSphere()
      const local = geo.boundingSphere as THREE.Sphere
      const sphere = new THREE.Sphere()
      let size = local.radius
      if (inst.isInstancedMesh) {
        if (!inst.boundingSphere) inst.computeBoundingSphere()
        sphere
          .copy(inst.boundingSphere as THREE.Sphere)
          .applyMatrix4(o.matrixWorld)
        // Size of one instance decides when the set is too small to see
        inst.getMatrixAt(0, m)
        size *= scale.setFromMatrixScale(m).length() / Math.SQRT2 / 1.2247
      } else {
        sphere.copy(local).applyMatrix4(o.matrixWorld)
      }
      // Windows and columns are what make a distant building read as one
      const small =
        inst.isInstancedMesh &&
        mesh.frustumCulled &&
        !/^(win|rotundaCol|skyTower)/.test(o.name)
      entries.push({
        o: mesh,
        center: sphere.center,
        radius: sphere.radius,
        far: !small
          ? Infinity
          : reach *
            (size < 0.35 ? 58 : size < 1 ? 82 : size < 2 ? 120 : Infinity),
        ao: !mesh.userData.noAO,
      })
    }
    for (const c of o.children) visit(c)
  }
  visit(root)

  let tick = 0
  return {
    update(camera) {
      // Spread the work: a third of the list per frame
      const n = entries.length
      const part = tick++ % 3
      for (let i = part; i < n; i += 3) {
        const e = entries[i]
        const gap = e.center.distanceTo(camera) - e.radius
        if (e.far !== Infinity) e.o.visible = gap < e.far
        if (e.ao) e.o.userData.noAO = gap > AO_RANGE
      }
    },
  }
}
