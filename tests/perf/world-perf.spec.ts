// Does the 3D campus run smoothly on a mid-range laptop?
//
// Runs in Chromium on this machine's real GPU (project `perf-gpu`) and checks three things:
//   1. CPU: with the main thread slowed 2× (a mid-range laptop CPU against a fast desktop one),
//      the balanced tier holds 60 fps in every district, and the scene stays inside its budget
//      of draw calls, triangles, people and cars.
//   2. GPU: the GPU time of each frame, scaled to a mid-range integrated GPU
//      (PERF_GPU_SCALE, default 3 = how much slower a Radeon 780M is than the RTX 3060 Laptop
//      this was tuned on), fits a 60 fps frame on the tier such a laptop starts on.
//   3. Auto quality: on a slow machine the watchdog steps down until the frame rate is smooth.
//
// Run it on the laptop itself for a real answer: PERF_GPU_SCALE=1 npm run test:perf
import { expect, test, type Page } from '@playwright/test'
import { CROWD_BUDGET } from '../../src/world/people'
import { LIVE_CARS } from '../../src/world/vehicles'
import { attachProbe, capture, throttleCpu, type Summary } from './harness'

const DISTRICTS = ['about', 'highlights', 'software', 'mechanical', 'academics', 'blog'] as const
const FRAME_60 = 1000 / 60
const GPU_SCALE = Number(process.env.PERF_GPU_SCALE ?? 3)

const BUDGET = {
  /** Median frame interval: vsync at 60 Hz, with timer jitter */
  intervalP50: 18,
  /** The slow 5% of frames still at 40 fps or better */
  intervalP95: 25,
  /** Frames over 50 ms (a visible hitch) in a 3 s window */
  longFrames: 2,
  /** Engine time per frame on the slowed CPU */
  cpuP50: FRAME_60 * 0.85,
  calls: 900,
  triangles: 2_000_000,
}

test.describe.configure({ mode: 'serial' })

async function open(page: Page, query: string) {
  await attachProbe(page)
  await page.goto(`/${query}`)
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 90_000 })
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info')
    return String(gl && dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '')
  })
  test.skip(
    /swiftshader|llvmpipe|softpipe|software/i.test(gpu) || !gpu,
    `needs a hardware GPU, got "${gpu}"`,
  )
  return gpu
}

async function tour(page: Page, settleMs = 1200, ms = 3000) {
  const rows: (Summary & { district: string; people: number; cars: number })[] = []
  for (const district of DISTRICTS) {
    await page.evaluate((d) => window.__app!.flyToDistrict(d, true), district)
    await page.waitForTimeout(settleMs)
    const s = await capture(page, ms)
    const life = await page.evaluate(() => window.__app!.getLife())
    rows.push({ district, ...s, ...life })
  }
  return rows
}

const table = (title: string, rows: object[], keys: string[]) => {
  console.log(`\n${title}`)
  console.table(
    rows.map((r) => Object.fromEntries(keys.map((k) => [k, (r as Record<string, unknown>)[k]]))),
  )
}

test('balanced holds 60 fps in every district on a 2× slower CPU', async ({ page }) => {
  await open(page, '?quality=balanced')
  await throttleCpu(page, 2)
  await page.waitForTimeout(2000)
  const rows = await tour(page)
  table('balanced, CPU 2× slower', rows, [
    'district', 'quality', 'intervalP50', 'intervalP95', 'longFrames', 'cpuP50', 'cpuP95',
    'callsMax', 'trianglesMax', 'skinnedMax', 'people', 'cars',
  ])
  for (const r of rows) {
    const at = `in ${r.district}`
    expect(r.quality, at).toBe('balanced')
    expect(r.frames, at).toBeGreaterThan(120)
    expect(r.intervalP50, at).toBeLessThanOrEqual(BUDGET.intervalP50)
    expect(r.intervalP95, at).toBeLessThanOrEqual(BUDGET.intervalP95)
    expect(r.longFrames, at).toBeLessThanOrEqual(BUDGET.longFrames)
    expect(r.cpuP50, at).toBeLessThanOrEqual(BUDGET.cpuP50)
    expect(r.callsMax, at).toBeLessThanOrEqual(BUDGET.calls)
    expect(r.trianglesMax, at).toBeLessThanOrEqual(BUDGET.triangles)
    expect(r.people, at).toBeLessThanOrEqual(CROWD_BUDGET.balanced.visible)
    expect(r.cars, at).toBeLessThanOrEqual(LIVE_CARS.desktop)
  }

  // On foot through the plaza crowd
  await page.evaluate(() => window.__app!.flyToDistrict('about', true))
  await page.evaluate(() => window.__app!.setAvatar('walker'))
  await page.waitForTimeout(800)
  await page.keyboard.down('KeyW')
  const walk = await capture(page, 4000)
  await page.keyboard.up('KeyW')
  table('walking, balanced, CPU 2× slower', [walk], [
    'intervalP50', 'intervalP95', 'longFrames', 'cpuP50', 'cpuP95', 'callsMax',
  ])
  expect(walk.intervalP50).toBeLessThanOrEqual(BUDGET.intervalP50)
  expect(walk.intervalP95).toBeLessThanOrEqual(BUDGET.intervalP95)
  expect(walk.longFrames).toBeLessThanOrEqual(BUDGET.longFrames)
})

test(`GPU frame time fits a mid-range integrated GPU (×${GPU_SCALE})`, async ({ page }) => {
  const gpu = await open(page, '?quality=balanced')
  await page.waitForTimeout(2000)
  const rows = await tour(page)
  test.skip(
    rows.every((r) => r.gpuP50 === 0),
    'GPU timer queries are not available on this driver',
  )
  const est = rows.map((r) => ({
    ...r,
    estP50: Math.round(r.gpuP50 * GPU_SCALE * 10) / 10,
    estP95: Math.round(r.gpuP95 * GPU_SCALE * 10) / 10,
  }))
  table(`balanced GPU time on ${gpu}, and ×${GPU_SCALE} for an integrated GPU`, est, [
    'district', 'gpuP50', 'gpuP95', 'estP50', 'estP95',
  ])
  for (const r of est) expect(r.estP50, `in ${r.district}`).toBeLessThanOrEqual(FRAME_60)
})

test('auto quality settles on a smooth tier on a slow machine', async ({ page }) => {
  await open(page, '')
  await throttleCpu(page, 2)
  await page.evaluate(() => window.__app!.flyToDistrict('mechanical', true))
  // The watchdog looks at 2.5 s windows; give it two of them
  await page.waitForTimeout(6000)
  const s = await capture(page, 3000)
  table('auto, CPU 2× slower, in the Foundry', [s], [
    'quality', 'intervalP50', 'intervalP95', 'longFrames', 'cpuP50',
  ])
  expect(s.intervalP50).toBeLessThanOrEqual(BUDGET.intervalP50)
  expect(s.longFrames).toBeLessThanOrEqual(BUDGET.longFrames)
})
