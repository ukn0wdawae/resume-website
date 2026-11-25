import { expect, test, type Page } from '@playwright/test'

const phone = {
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
}
const ready = (page: Page) =>
  page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 })

/** Overlapping panels and buttons too small for a thumb. */
const layoutProblems = (page: Page) =>
  page.evaluate(() => {
    const shown = (e: Element) => {
      const r = e.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight
    }
    const small = [...document.querySelectorAll('button, a')]
      .filter(shown)
      .filter((e) => {
        const r = e.getBoundingClientRect()
        return Math.min(r.width, r.height) < 40
      })
      .map((e) => e.textContent?.trim() || e.getAttribute('aria-label'))
    const boxes = [
      ...document.querySelectorAll(
        'header, aside, [role=navigation], [data-testid=touch-stick], [data-testid=touch-ascend], [data-testid=touch-boost], [data-testid=drawer-expand-btn], [data-testid=autopilot-banner]',
      ),
    ]
      .filter(shown)
      .map(
        (e) =>
          [
            (e as HTMLElement).dataset.testid ?? e.tagName,
            e.getBoundingClientRect(),
          ] as const,
      )
    const overlaps: string[] = []
    boxes.forEach(([an, a], i) =>
      boxes.slice(0, i).forEach(([bn, b]) => {
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 3 && h > 3) overlaps.push(`${an} over ${bn}`)
      }),
    )
    return {
      small,
      overlaps,
      sideways: document.documentElement.scrollWidth - innerWidth,
    }
  })
const CLEAN = { small: [], overlaps: [], sideways: 0 }

test.describe('Phones', () => {
  test.use(phone)

  test('open on the static site without touching the 3D world, then enter on request', async ({
    page,
  }) => {
    const heavy: string[] = []
    page.on('request', (r) => {
      if (/world-assets|CampusWorldApp/.test(r.url())) heavy.push(r.url())
    })
    await page.goto('/')
    await expect(page).toHaveURL(/\/home\/?$/)
    await expect(page.locator('h1').first()).toContainText('Hallow')
    await page.waitForLoadState('load')
    expect(heavy).toEqual([])
    expect((await layoutProblems(page)).sideways).toBe(0)

    await page.getByTestId('enter-3d').tap()
    await ready(page)
    await expect(page.getByTestId('world-hud')).toBeVisible()
    // Only the light pack is ever requested
    const full = heavy.filter(
      (u) => /world-assets/.test(u) && !/\/lite\/|key-art/.test(u),
    )
    expect(full).toEqual([])

    await page.goBack()
    await expect(page).toHaveURL(/\/home\/?$/)
  })

  test('send shared deep links to the matching static page, and keep 3D links in 3D', async ({
    page,
  }) => {
    await page.goto('/?station=software')
    await expect(page).toHaveURL(/\/projects\/?$/)
    await page.goto('/?station=academics')
    await expect(page).toHaveURL(/\/academics\/?$/)
    await page.goto('/projects/detail/vasavi-diagnostics')
    await page.getByRole('link', { name: /Fly to 03/i }).tap()
    await ready(page)
    expect(
      (await page.evaluate(() => window.__app?.getState()))?.activeDistrictId,
    ).toBe('software')
  })

  test('have a clean layout: menu, panel and travel, portrait and landscape', async ({
    page,
  }) => {
    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 640 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size)
      await page.goto('/?enter=3d')
      await ready(page)
      await expect(page.getByTestId('world-loader')).toBeHidden()
      const at = `${size.width}x${size.height}`
      expect(await layoutProblems(page), at).toEqual(CLEAN)
      await page.getByTestId('hud-menu-btn').tap()
      await expect(page.getByTestId('download-resume-btn')).toBeVisible()
      expect(await layoutProblems(page), `${at} menu`).toEqual(CLEAN)
      await page.getByTestId('hud-menu-btn').tap()
      await page.getByTestId('drawer-expand-btn').tap()
      await expect(page.getByTestId('district-drawer')).toBeVisible()
      expect((await layoutProblems(page)).overlaps, `${at} panel`).toEqual([])
      await page.getByTestId('drawer-collapse-btn').tap()
    }
  })

  test('can leave the loading screen with a thumb', async ({ page }) => {
    // Never let the models arrive, as on a very slow connection
    await page.route('**/world-assets/lite/**', () => {})
    for (const size of [
      { width: 390, height: 844 },
      { width: 667, height: 375 },
    ]) {
      await page.setViewportSize(size)
      await page.goto('/?enter=3d')
      await expect(page.getByTestId('loader-static-link')).toBeInViewport({
        ratio: 1,
      })
      const loader = page.getByTestId('world-loader')
      for (const link of await loader.getByRole('link').all()) {
        await expect(link).toBeInViewport({ ratio: 1 })
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40)
      }
    }
    await page.getByTestId('loader-static-link').tap()
    await expect(page).toHaveURL(/\/home\/?$/)
  })

  test('steer, climb and pinch with touch', async ({ page, context }) => {
    await page.goto('/?enter=3d')
    await ready(page)
    const cdp = await context.newCDPSession(page)
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      touchPoints: { x: number; y: number; id?: number }[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const centre = async (id: string) => {
      const b = (await page.getByTestId(id).boundingBox())!
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }
    const state = () => page.evaluate(() => window.__app!.getState())

    const z0 = (await state()).z
    const s = await centre('touch-stick')
    await touch('touchStart', [s])
    await touch('touchMove', [{ x: s.x, y: s.y - 32 }])
    await expect
      .poll(async () => (await state()).z, { timeout: 15_000 })
      .toBeLessThan(z0 - 2)
    await touch('touchEnd', [])

    const y0 = (await state()).y
    await touch('touchStart', [await centre('touch-ascend')])
    await expect
      .poll(async () => (await state()).y, { timeout: 15_000 })
      .toBeGreaterThan(y0 + 1)
    await touch('touchEnd', [])

    const distance = () =>
      page.evaluate(() => {
        const c = window.__app!.camera
        const p = window.__app!.getState()
        return Math.hypot(c.position.x - p.x, c.position.z - p.z)
      })
    await page.waitForTimeout(1500)
    const d0 = await distance()
    await touch('touchStart', [
      { x: 120, y: 380, id: 1 },
      { x: 270, y: 380, id: 2 },
    ])
    for (let i = 1; i <= 6; i++) {
      await touch('touchMove', [
        { x: 120 + i * 9, y: 380, id: 1 },
        { x: 270 - i * 9, y: 380, id: 2 },
      ])
      await page.waitForTimeout(40)
    }
    await touch('touchEnd', [])
    await expect.poll(distance, { timeout: 15_000 }).toBeGreaterThan(d0 * 1.3)
    expect((await state()).autopilotActive).toBe(false)
  })

  test('offer the static site if the browser takes the GPU away', async ({
    page,
  }) => {
    await page.goto('/?enter=3d')
    await ready(page)
    await page.evaluate(() =>
      window
        .__app!.renderer.getContext()
        .getExtension('WEBGL_lose_context')
        ?.loseContext(),
    )
    await expect(page.getByTestId('gpu-lost')).toBeVisible()
    await page.getByRole('link', { name: 'Open static site' }).tap()
    await expect(page).toHaveURL(/\/home\/?$/)
  })
})

test.describe('Not phones', () => {
  test('tablets stay in 3D with the light pack and thumb controls', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 820, height: 1180 },
      screen: { width: 820, height: 1180 },
      hasTouch: true,
      isMobile: true,
    })
    const page = await ctx.newPage()
    await page.goto('/')
    await ready(page)
    await expect(page.getByTestId('world-hud')).toBeVisible()
    await expect(page.getByTestId('touch-stick')).toBeVisible()
    expect((await layoutProblems(page)).overlaps).toEqual([])
    await ctx.close()
  })

  test('a narrow desktop window still opens in 3D', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 800 })
    await page.goto('/')
    await ready(page)
    await expect(page).not.toHaveURL(/home/)
  })
})
