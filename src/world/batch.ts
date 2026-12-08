// Collapses the hundreds of small static blocks that make up the architecture into one mesh per
// material. Originals leave the scene (they cost nothing per frame) but keep their world matrix, so
// click picking still works on them directly.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Length of street per cullable piece. Longer pieces mean fewer draw calls (the CPU's main cost) for
 * a few more off-screen triangles (cheap): 88 m took the plaza from 15.9 to 13 ms a frame on a 2×
 * slower CPU, with GPU time unchanged.
 */
export const CHUNK = 88
export const chunkOf = (z: number) => Math.floor(z / CHUNK)

/** Layer that raycasts can see and the camera cannot. */
export const PICK_LAYER = 1

/**
 * A copy of `attr` as plain 32-bit floats. Compressed models store positions as normalised 16-bit
 * integers and scale them back up in the node's matrix; transforming those integers in place
 * clamps every vertex to ±1 and squashes the model (a 4 m lamp post into a stub).
 */
export function floatAttribute(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
): THREE.BufferAttribute {
  const plain =
    !(attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute &&
    !attr.normalized &&
    attr.array instanceof Float32Array
  if (plain) return (attr as THREE.BufferAttribute).clone()
  const n = attr.itemSize
  const out = new Float32Array(attr.count * n)
  const get = [attr.getX, attr.getY, attr.getZ, attr.getW]
  for (let i = 0; i < attr.count; i++)
    for (let k = 0; k < n; k++) out[i * n + k] = get[k].call(attr, i)
  return new THREE.BufferAttribute(out, n)
}

/** A copy of `geometry` whose vertex data is plain floats, safe to transform. */
export function floatGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  for (const [name, attr] of Object.entries(geometry.attributes))
    g.setAttribute(name, floatAttribute(attr))
  if (geometry.index) g.setIndex(geometry.index.clone())
  for (const group of geometry.groups) g.addGroup(group.start, group.count, group.materialIndex)
  return g
}

/** Excludes an animated object (and everything under it) from batching. */
export function markDynamic<T extends THREE.Object3D>(o: T): T {
  o.userData.dynamic = true
  return o
}

export function batchStatic(
  root: THREE.Object3D,
  /** Leave `root` itself free to move (e.g. a vehicle body) */
  moving = false,
): THREE.BufferGeometry[] {
  root.updateMatrixWorld(true)
  const toLocal = root.matrixWorld.clone().invert()
  const chunk = (m: THREE.Matrix4) => (moving ? 0 : chunkOf(m.elements[14]))
  const buckets = new Map<string, THREE.Mesh[]>()

  const visit = (o: THREE.Object3D) => {
    if (o.userData.dynamic || !o.visible) return
    const mesh = o as THREE.Mesh
    const isPlain =
      mesh.isMesh &&
      !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh &&
      !(mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh
    if (isPlain && !Array.isArray(mesh.material)) {
      const m = mesh.material
      // Blended surfaces need per-object sorting; object-space shaders need their own transform
      if (!m.transparent && !m.userData.objectSpace) {
        const key = [
          m.uuid,
          chunk(mesh.matrixWorld),
          mesh.castShadow,
          mesh.receiveShadow,
          Boolean(mesh.userData.noAO),
        ].join()
        const list = buckets.get(key)
        if (list) list.push(mesh)
        else buckets.set(key, [mesh])
      }
    }
    for (const c of o.children) visit(c)
  }
  visit(root)

  const created: THREE.BufferGeometry[] = []
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue
    const parts = meshes.map((mesh) => {
      const g = new THREE.BufferGeometry()
      for (const name of ['position', 'normal', 'uv']) {
        const a = mesh.geometry.attributes[name]
        if (a) g.setAttribute(name, floatAttribute(a))
      }
      if (!g.attributes.uv) {
        g.setAttribute(
          'uv',
          new THREE.Float32BufferAttribute(
            new Float32Array(g.attributes.position.count * 2),
            2,
          ),
        )
      }
      const n = g.attributes.position.count
      g.setIndex(
        mesh.geometry.index
          ? Array.from(mesh.geometry.index.array)
          : Array.from({ length: n }, (_, i) => i),
      )
      g.applyMatrix4(
        new THREE.Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld),
      )
      return g
    })
    const merged = mergeGeometries(parts)
    for (const g of parts) g.dispose()
    if (!merged) continue
    const first = meshes[0]
    const batch = new THREE.Mesh(merged, first.material)
    batch.castShadow = first.castShadow
    batch.receiveShadow = first.receiveShadow
    if (first.userData.noAO) batch.userData.noAO = true
    batch.name = 'static-batch'
    batch.matrixAutoUpdate = false
    root.add(batch)
    created.push(merged)
    for (const mesh of meshes) {
      mesh.layers.set(PICK_LAYER)
      mesh.removeFromParent()
    }
  }
  if (!moving) freeze(root)
  return created
}

const skip = () => {}

/**
 * Nothing static needs its matrices rebuilt. Returns true when the whole branch is static, in which
 * case it also drops out of the per-frame world-matrix walk.
 */
function freeze(o: THREE.Object3D): boolean {
  if (o.userData.dynamic || (o as THREE.Light).isLight) return false
  o.updateMatrix()
  o.matrixAutoUpdate = false
  let still = true
  for (const c of o.children) still = freeze(c) && still
  if (still) {
    o.updateWorldMatrix(true, true)
    o.updateMatrixWorld = skip
  }
  return still
}
