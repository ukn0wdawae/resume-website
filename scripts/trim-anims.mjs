// Cuts the campus motion-capture file down to the clips the landing page uses, so the home page
// downloads ~0.5 MB of animation instead of 2.6 MB.
//
//   node scripts/trim-anims.mjs
//
// Reads  scripts/source/anims.glb: the Rocketbox motion-capture set (EXT_meshopt_compression, animation only)
// Writes public/world-assets/people/anims-arcade.glb with only the KEEP clips. The streams are
// decoded, sliced to the accessors those clips use, and re-encoded with meshopt.
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js'
import { MeshoptEncoder } from 'meshoptimizer/meshopt_encoder.module.js'

const SRC = 'scripts/source/anims.glb'
const OUT = 'public/world-assets/people/anims-arcade.glb'
// Keep in step with KEEP in src/arcade/character.ts
const KEEP = ['m_desk', 'm_sit', 'm_idle', 'm_talk']

await MeshoptDecoder.ready
await MeshoptEncoder.ready

const glb = readFileSync(SRC)
const jsonLen = glb.readUInt32LE(12)
const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString())
const binLen = glb.readUInt32LE(20 + jsonLen)
const bin = glb.subarray(28 + jsonLen, 28 + jsonLen + binLen)

// Decode every compressed stream
const views = json.bufferViews.map((bv) => {
  const ext = bv.extensions.EXT_meshopt_compression
  if (ext.mode !== 'ATTRIBUTES' || ext.filter) throw new Error('unexpected meshopt mode')
  const src = bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength)
  const out = new Uint8Array(ext.count * ext.byteStride)
  MeshoptDecoder.decodeVertexBuffer(out, ext.count, ext.byteStride, src)
  return { data: out, stride: ext.byteStride, parts: [], size: 0 }
})

const animations = json.animations.filter((a) => KEEP.includes(a.name))
if (animations.length !== KEEP.length) throw new Error('missing clips')

// Copy each used accessor into its stream's new layout
const accessors = []
const remap = new Map()
const take = (index) => {
  if (remap.has(index)) return remap.get(index)
  const acc = json.accessors[index]
  const view = views[acc.bufferView]
  const bytes = acc.count * view.stride
  const offset = view.size
  view.parts.push(view.data.subarray(acc.byteOffset ?? 0, (acc.byteOffset ?? 0) + bytes))
  view.size += bytes
  accessors.push({ ...acc, byteOffset: offset })
  remap.set(index, accessors.length - 1)
  return accessors.length - 1
}
for (const a of animations) {
  for (const s of a.samplers) {
    s.input = take(s.input)
    s.output = take(s.output)
  }
}

// Re-encode, packing the compressed streams into buffer 0
const compressed = []
let packed = 0
let fallback = 0
const bufferViews = views.map((view) => {
  const raw = new Uint8Array(view.size)
  let o = 0
  for (const p of view.parts) {
    raw.set(p, o)
    o += p.length
  }
  const count = view.size / view.stride
  const enc = MeshoptEncoder.encodeVertexBuffer(raw, count, view.stride)
  const bv = {
    buffer: 1,
    byteOffset: fallback,
    byteLength: view.size,
    extensions: {
      EXT_meshopt_compression: { buffer: 0, byteOffset: packed, byteLength: enc.length, mode: 'ATTRIBUTES', byteStride: view.stride, count },
    },
  }
  compressed.push(enc)
  packed += enc.length
  const pad = (4 - (packed % 4)) % 4
  if (pad) compressed.push(new Uint8Array(pad))
  packed += pad
  fallback += view.size
  return bv
})

const out = {
  ...json,
  accessors,
  bufferViews,
  animations,
  buffers: [{ byteLength: packed }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }],
}

const jsonBytes = Buffer.from(JSON.stringify(out))
const jsonPad = Buffer.alloc((4 - (jsonBytes.length % 4)) % 4, 0x20)
const binBytes = Buffer.concat(compressed.map((c) => Buffer.from(c)))
const total = 12 + 8 + jsonBytes.length + jsonPad.length + 8 + binBytes.length
const header = Buffer.alloc(12)
header.writeUInt32LE(0x46546c67, 0)
header.writeUInt32LE(2, 4)
header.writeUInt32LE(total, 8)
const chunk = (len, type) => {
  const b = Buffer.alloc(8)
  b.writeUInt32LE(len, 0)
  b.writeUInt32LE(type, 4)
  return b
}
writeFileSync(
  OUT,
  Buffer.concat([header, chunk(jsonBytes.length + jsonPad.length, 0x4e4f534a), jsonBytes, jsonPad, chunk(binBytes.length, 0x004e4942), binBytes]),
)
console.log(`${OUT}: ${animations.map((a) => a.name).join(', ')} — ${(total / 1024).toFixed(0)} KB (was ${(glb.length / 1024).toFixed(0)} KB)`)
