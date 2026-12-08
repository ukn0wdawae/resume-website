// Frame-cost probe for the 3D campus. Injected before any page script runs, it wraps
// requestAnimationFrame so every engine frame is timed on the CPU and, through
// EXT_disjoint_timer_query_webgl2, on the GPU, and it counts the draw calls and triangles of the
// whole frame (three.js resets its counters on every pass of the composer, so they are summed here).
import type { CDPSession, Page } from '@playwright/test'

export interface FrameStats {
  frames: number
  /** JavaScript time spent inside the engine's frame callback, ms */
  cpu: number[]
  /** GPU time of everything the frame submitted, ms (empty when timer queries are missing) */
  gpu: number[]
  /** Time between consecutive frames, ms */
  interval: number[]
  calls: number[]
  triangles: number[]
  /** Skinned meshes attached to the scene graph, sampled per frame */
  skinned: number[]
  gpuName: string
  quality: string
}

export interface Summary {
  frames: number
  cpuP50: number
  cpuP95: number
  gpuP50: number
  gpuP95: number
  intervalP50: number
  intervalP95: number
  longFrames: number
  callsMax: number
  callsP50: number
  trianglesMax: number
  skinnedMax: number
  gpuName: string
  quality: string
}

declare global {
  interface Window {
    __perf?: {
      start: () => void
      stop: () => FrameStats
    }
  }
}

/** Runs in the page. Kept self-contained: it is serialised into an init script. */
function installProbe() {
  type GL = WebGL2RenderingContext
  let gl: GL | null = null
  let timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null =
    null
  const origGetContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    type: string,
    ...rest: unknown[]
  ) {
    const ctx = (origGetContext as (...a: unknown[]) => unknown).call(
      this,
      type,
      ...rest,
    )
    if (ctx && type === 'webgl2' && !gl && this.isConnected) {
      gl = ctx as GL
      timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    }
    return ctx as never
  } as typeof HTMLCanvasElement.prototype.getContext

  let capturing = false
  let stats: {
    cpu: number[]
    gpu: number[]
    interval: number[]
    calls: number[]
    triangles: number[]
    skinned: number[]
  } = { cpu: [], gpu: [], interval: [], calls: [], triangles: [], skinned: [] }
  let lastFrame = 0
  const pending: { q: WebGLQuery; keep: boolean }[] = []

  const drain = () => {
    if (!gl || !timer) return
    while (pending.length) {
      const { q, keep } = pending[0]
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break
      pending.shift()
      const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT)
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number
      if (keep && !disjoint && capturing) stats.gpu.push(ns / 1e6)
      gl.deleteQuery(q)
    }
  }

  const countSkinned = () => {
    const scene = window.__app?.scene
    if (!scene) return 0
    let n = 0
    scene.traverseVisible((o) => {
      if ((o as { isSkinnedMesh?: boolean }).isSkinnedMesh) n++
    })
    return n
  }

  const origRaf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (cb: FrameRequestCallback) =>
    origRaf((ts) => {
      const app = window.__app
      if (!capturing || !app) {
        cb(ts)
        return
      }
      const info = app.renderer.info
      info.autoReset = false
      info.reset()
      let q: WebGLQuery | null = null
      if (gl && timer) {
        q = gl.createQuery()
        gl.beginQuery(timer.TIME_ELAPSED_EXT, q!)
      }
      const t0 = performance.now()
      cb(ts)
      const t1 = performance.now()
      // Only the engine's own frame draws; React and UI callbacks are left out
      const drew = info.render.calls > 0
      if (gl && timer && q) {
        gl.endQuery(timer.TIME_ELAPSED_EXT)
        pending.push({ q, keep: drew })
      }
      drain()
      if (!drew) return
      stats.cpu.push(t1 - t0)
      if (lastFrame) stats.interval.push(t0 - lastFrame)
      lastFrame = t0
      stats.calls.push(info.render.calls)
      stats.triangles.push(info.render.triangles)
      if (stats.cpu.length % 10 === 1) stats.skinned.push(countSkinned())
    })

  window.__perf = {
    start() {
      stats = {
        cpu: [],
        gpu: [],
        interval: [],
        calls: [],
        triangles: [],
        skinned: [],
      }
      lastFrame = 0
      capturing = true
    },
    stop() {
      capturing = false
      drain()
      if (window.__app) window.__app.renderer.info.autoReset = true
      let gpuName = ''
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info')
        gpuName = String(
          gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
        )
      }
      return {
        frames: stats.cpu.length,
        ...stats,
        gpuName,
        quality: window.__app?.getState().quality ?? '',
      }
    },
  }
}

export async function attachProbe(page: Page) {
  await page.addInitScript(installProbe)
}

/** Slows the page's main thread the way a thinner laptop CPU would. */
export async function throttleCpu(page: Page, rate: number): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate })
  return cdp
}

const pct = (xs: number[], p: number) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]
}

export function summarise(s: FrameStats): Summary {
  const r = (v: number) => Math.round(v * 100) / 100
  return {
    frames: s.frames,
    cpuP50: r(pct(s.cpu, 50)),
    cpuP95: r(pct(s.cpu, 95)),
    gpuP50: r(pct(s.gpu, 50)),
    gpuP95: r(pct(s.gpu, 95)),
    intervalP50: r(pct(s.interval, 50)),
    intervalP95: r(pct(s.interval, 95)),
    longFrames: s.interval.filter((v) => v > 50).length,
    callsMax: Math.max(0, ...s.calls),
    callsP50: pct(s.calls, 50),
    trianglesMax: Math.max(0, ...s.triangles),
    skinnedMax: Math.max(0, ...s.skinned),
    gpuName: s.gpuName,
    quality: s.quality,
  }
}

export async function capture(page: Page, ms: number): Promise<Summary> {
  await page.evaluate(() => window.__perf!.start())
  await page.waitForTimeout(ms)
  return summarise(await page.evaluate(() => window.__perf!.stop()))
}
