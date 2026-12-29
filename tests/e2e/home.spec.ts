import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

/** Records every phase the home page passes through, with the time it got there */
async function trackPhases(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __phases: [string, number][] }
    w.__phases = []
    const watch = () => {
      const root = document.querySelector<HTMLElement>('.ar-root')
      if (!root) return requestAnimationFrame(watch)
      const note = () => {
        const p = root.dataset.phase ?? ''
        if (w.__phases.at(-1)?.[0] !== p) w.__phases.push([p, performance.now()])
      }
      note()
      new MutationObserver(note).observe(root, { attributes: true, attributeFilter: ['data-phase'] })
    }
    document.addEventListener('DOMContentLoaded', watch)
    document.addEventListener('astro:page-load', watch)
  })
}

const live = (page: Page) =>
  page.waitForFunction(() => document.querySelector<HTMLElement>('.ar-root')?.dataset.phase === 'live', null, {
    timeout: 90_000,
  })

test.describe('3D home', () => {
  test.setTimeout(150_000)

  test('loads, plays the intro and navigates its sections without errors', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

    await page.goto('/')
    await expect(page.locator('.ar-pre')).toContainText('Loading')
    await live(page)

    await expect(page.locator('h1')).toHaveAttribute('aria-label', /Manvith Reddy Dayam/)
    await expect(page.locator('body')).not.toContainText(/Player [12]|Classic site|Credits|Enter 3D/i)

    // A failed bloom pass can leave the canvas black even when the DOM and intro are working.
    // Sample the desk area, clear of the heading and navigation.
    await expect(page.locator('.ar-canvas')).toBeVisible()
    const { width, height } = page.viewportSize()!
    const desk = await page.screenshot({
      clip: { x: width * 0.55, y: height * 0.25, width: width * 0.35, height: height * 0.5 },
    })
    const { channels } = await sharp(desk).stats()
    expect(channels[0].stdev).toBeGreaterThan(15)

    const sections = page.getByRole('navigation', { name: 'Sections' })
    await sections.getByRole('button', { name: 'About' }).click()
    const profile = page.locator('#about .ar-box-bio')
    await expect(profile).toHaveAttribute('data-on', '1')
    await expect(profile.locator('.ar-box-card')).toBeInViewport({ ratio: 0.98 })
    const scan = page.locator('#about')
    await expect(scan.locator('.ar-box-list li')).toHaveCount(5)
    await expect(scan).not.toContainText(/Kafka|ROS\s*2/i)
    await expect(scan).toContainText('B.E. in Mechanical Engineering')
    await expect(page.locator('a[download][href="/resume.pdf"]')).toHaveCount(2)

    await sections.getByRole('button', { name: 'Projects' }).click()
    await expect(sections.getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-current', 'true', {
      timeout: 10_000,
    })
    await sections.getByRole('button', { name: 'Contact' }).click()
    await expect(page.locator('#ar-contact-title')).toBeInViewport({ timeout: 10_000 })
    await expect(page.locator('.ar-footer-links a')).toHaveText(['Projects', 'Blog', 'Academics'])

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    expect(errors).toEqual([])
  })

  test('coming back from a page skips the intro and keeps your place', async ({ page }) => {
    await trackPhases(page)
    await page.goto('/')
    await live(page)

    // Park on the projects, then leave from there without the browser scrolling anything
    await page.evaluate(() => scrollTo(0, document.getElementById('projects')!.offsetTop + 300))
    await page.waitForTimeout(500)
    const left = await page.evaluate(() => Math.round(scrollY))
    await page.evaluate(() => document.querySelector<HTMLAnchorElement>('a.ar-card-more')!.click())
    await page.waitForURL('**/projects')

    await page.goBack()
    await page.waitForURL((u) => u.pathname === '/')
    await live(page)
    const phases = await page.evaluate(() => (window as unknown as { __phases: [string, number][] }).__phases)
    const at = (p: string) => phases.findLast(([n]) => n === p)?.[1] ?? NaN
    // The full intro takes several seconds between the name landing and the page unlocking
    expect(at('live') - at('hero')).toBeLessThan(2000)
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(left)
  })

  test('works on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await live(page)
    await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'About' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)

    // In landscape the heading should move to the left of the room.
    await page.setViewportSize({ width: 820, height: 420 })
    await expect.poll(() => page.locator('h1').evaluate((el) => el.getBoundingClientRect().right / innerWidth))
      .toBeLessThan(0.5)
  })
})

test.describe('Static pages', () => {
  for (const path of ['/projects', '/blog', '/academics']) {
    test(`${path} links back home and has no campus leftovers`, async ({ page }) => {
      await page.goto(path)
      const home = page.locator('header').getByRole('link', { name: 'Home' })
      await expect(home).toHaveAttribute('href', '/')
      await expect(page.locator('body')).not.toContainText(/Enter 3D|Editorial Index|Fly Drone|Fly to|Credits|District/i)
    })
  }

  test('the removed pages are gone', async ({ page, baseURL }) => {
    expect((await page.goto('/credits'))?.status()).toBe(404)
    for (const old of ['/home', '/campus']) {
      await page.goto(old)
      // Same host: a redirect to the production site would also end on "/"
      await page.waitForURL((u) => u.origin === new URL(baseURL!).origin && u.pathname === '/')
    }
  })
})
