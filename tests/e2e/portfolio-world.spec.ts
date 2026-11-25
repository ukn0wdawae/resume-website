import { expect, test } from '@playwright/test'

test.describe('3D Engineering Campus & Editorial Portfolio E2E Suite', () => {
  test('boots realistic 3D WebGL campus with zero console/page errors and zero overflow across desktop & mobile', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
    })

    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true, null, {
      timeout: 30_000,
    })

    await expect(page.getByTestId('campus-webgl-canvas')).toBeVisible()
    await expect(page.getByTestId('world-hud')).toBeVisible()
    await expect(page.getByTestId('district-drawer')).toContainText(
      'Central Arrival Plaza',
    )

    // Verify initial 3D coordinates match Arrival Plaza docking pad (0, 40)
    const snap = await page.evaluate(() => window.__app?.getState())
    expect(snap).toBeTruthy()
    expect(snap?.activeDistrictId).toBe('about')
    expect(snap?.x).toBeCloseTo(0, 1)
    expect(snap?.z).toBeCloseTo(40, 1)

    // Verify no horizontal overflow on Desktop (1440px) & Mobile (390px)
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(desktopOverflow).toBe(false)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(250)
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(mobileOverflow).toBe(false)

    expect(errors).toEqual([])
  })

  test('drives autonomous drone via Autopilot across all 6 districts and updates portfolio dossier', async ({
    page,
  }) => {
    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true)

    // Trigger Autopilot to 03 · Software & AI Tower -> verify live movement & Arrive Now snap
    await page.getByTestId('district-nav-software').click()
    await expect(page.getByTestId('autopilot-banner')).toBeVisible()

    // Wait for several animation frames so the drone physically advances North off initial pad (z=40)
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__app?.getState()))?.z ?? 40,
        { timeout: 10_000 },
      )
      .toBeLessThan(38.5)

    const snapBtn = page.getByTestId('autopilot-snap-btn')
    if (await snapBtn.isVisible()) {
      await snapBtn.click()
    }
    const dockedSoftware = await page.evaluate(() => window.__app?.getState())
    expect(dockedSoftware?.activeDistrictId).toBe('software')
    expect(dockedSoftware?.x).toBeCloseTo(10.6, 1)
    expect(dockedSoftware?.z).toBeCloseTo(-50, 1)
    await expect(page.getByTestId('district-drawer')).toContainText(
      'Software & AI Tower',
    )
    await expect(page.getByTestId('district-drawer')).toContainText(
      'Vasavi Diagnostics',
    )

    // Autopilot across remaining districts (`highlights`, `mechanical`, `academics`, `blog`)
    const checks: [string, number, number, string][] = [
      ['highlights', -10.6, -22, 'Signature Rotunda'],
      ['mechanical', -10.6, -78, 'Mechatronics Foundry'],
      ['academics', 10.6, -131, 'Academic Hall'],
      ['blog', 0, -209, 'Editorial Press & Dish'],
    ]

    for (const [id, ex, ez, headingText] of checks) {
      await page.getByTestId(`district-nav-${id}`).click()
      const snapBtn = page.getByTestId('autopilot-snap-btn')
      if (await snapBtn.isVisible()) {
        await snapBtn.click()
      }
      const s = await page.evaluate(() => window.__app?.getState())
      expect(s?.activeDistrictId).toBe(id)
      expect(s?.x).toBeCloseTo(ex, 1)
      expect(s?.z).toBeCloseTo(ez, 1)
      await expect(page.getByTestId('district-drawer')).toContainText(
        headingText,
      )
    }
  })

  test('supports manual WASD driving, Drone/Walker toggle, Morning/Golden/Night lighting & Quality tiers', async ({
    page,
  }) => {
    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true)

    // Hold W key -> drone flies North (-Z)
    await page.keyboard.down('KeyW')
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__app?.getState()))?.z ?? 40,
        { timeout: 10_000 },
      )
      .toBeLessThan(38.5)
    await page.keyboard.up('KeyW')

    // Switch to Explorer Walker mode
    await page.getByTestId('avatar-walker-btn').click()
    const walkerSnap = await page.evaluate(() => window.__app?.getState())
    expect(walkerSnap?.avatar).toBe('walker')
    expect(walkerSnap!.y).toBeLessThan(0.5)

    // Drive Walker manually East with D key
    const beforeX = walkerSnap!.x
    await page.keyboard.down('KeyD')
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__app?.getState()))?.x ?? beforeX,
        { timeout: 10_000 },
      )
      .toBeGreaterThan(beforeX + 0.5)
    await page.keyboard.up('KeyD')

    // Cycle Lighting Presets (`morning` -> `night` -> `golden`)
    await page.getByTestId('light-morning-btn').click()
    expect((await page.evaluate(() => window.__app?.getState()))?.light).toBe(
      'morning',
    )
    await page.getByTestId('light-night-btn').click()
    expect((await page.evaluate(() => window.__app?.getState()))?.light).toBe(
      'night',
    )

    // Cycle Quality Tier
    const initialQuality = (await page.evaluate(() => window.__app?.getState()))
      ?.quality
    await page.getByTestId('quality-tier-btn').click()
    const nextQuality = (await page.evaluate(() => window.__app?.getState()))
      ?.quality
    expect(nextQuality).not.toBe(initialQuality)
  })

  test('switches seamlessly between 3D Campus and Locomotive Editorial Index with search & filters', async ({
    page,
  }) => {
    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true)

    await page.getByTestId('switch-editorial-btn').click()
    await expect(page.getByTestId('editorial-showcase')).toBeVisible()
    await expect(page).toHaveURL(/mode=editorial/)

    await page.getByTestId('editorial-filter-mechanical').click()
    await expect(page.getByTestId('editorial-showcase')).toContainText('Nozzle')

    await page.getByTestId('editorial-filter-all').click()
    await page.getByTestId('editorial-search-input').fill('Vasavi')
    await expect(page.getByTestId('editorial-showcase')).toContainText(
      'Vasavi Diagnostics',
    )

    // Return to 3D Campus
    await page.getByTestId('enter-3d-world-btn').click()
    await expect(page.getByTestId('world-hud')).toBeVisible()
  })

  test('navigates into Astro detailed case-study & archive pages and deep-links back to exact 3D districts', async ({
    page,
  }) => {
    // Visit Software Case Study
    await page.goto('/projects/detail/vasavi-diagnostics')
    await expect(page.locator('h1').first()).toContainText('Vasavi Diagnostics')
    await expect(
      page.getByRole('link', { name: /03 · Software & AI Tower/i }).first(),
    ).toBeVisible()

    // Click deep link back to 03 · Software & AI Tower in 3D World!
    await page
      .getByRole('link', { name: /Fly to 03 · Software & AI Tower/i })
      .click()
    await page.waitForFunction(() => window.__ready === true)
    const state = await page.evaluate(() => window.__app?.getState())
    expect(state?.activeDistrictId).toBe('software')
    expect(state?.x).toBeCloseTo(10.6, 1)
    expect(state?.z).toBeCloseTo(-50, 1)

    // Check Blog detail & Archive routes return 200 OK and render headings
    for (const [route, expectedHeading] of [
      ['/blog/detail/pdf-generation', 'PDF'],
      ['/projects', 'Engineering'],
      ['/blog', 'Technical'],
      ['/academics', 'Academic'],
    ] as const) {
      const resp = await page.goto(route)
      expect(resp?.status()).toBe(200)
      await expect(page.locator('h1').first()).toContainText(expectedHeading)
    }
  })

  test('offers static site, resume download, email and copy-email under the name', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true)

    // Sits on the left, directly below the header that carries the name
    const actions = await page.getByTestId('quick-actions').boundingBox()
    const name = await page
      .getByTestId('world-hud')
      .getByText('Manvith Reddy Dayam', { exact: true })
      .first()
      .boundingBox()
    expect(actions!.x).toBeLessThan(40)
    expect(actions!.y).toBeGreaterThan(name!.y)

    // Email + copy share one row
    const email = await page.getByTestId('email-me-btn').boundingBox()
    const copy = await page.getByTestId('copy-email-btn').boundingBox()
    expect(Math.abs(email!.y - copy!.y)).toBeLessThan(2)
    expect(copy!.x).toBeGreaterThan(email!.x)
    await expect(page.getByTestId('email-me-btn')).toHaveAttribute(
      'href',
      'mailto:manvith10dayam@gmail.com',
    )

    await page.getByTestId('copy-email-btn').click()
    await expect(page.getByTestId('copy-email-btn')).toContainText('Copied!')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'manvith10dayam@gmail.com',
    )

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-resume-btn').click(),
    ])
    expect(download.suggestedFilename()).toMatch(/resume\.pdf$/i)
    const pdf = await page.request.get('/resume.pdf')
    expect(pdf.status()).toBe(200)
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-')

    await page.getByTestId('browse-static-btn').click()
    await expect(page).toHaveURL(/\/home\/?$/)
    await expect(page.locator('h1').first()).toContainText('Hallow')
  })

  test('static site never downloads the 3D world and stays navigable from its own header', async ({
    page,
  }) => {
    const heavy: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/world-assets/')) heavy.push(r.url())
    })
    await page.goto('/home')
    await page
      .getByRole('link', { name: 'projects', exact: true })
      .first()
      .click()
    await expect(page).toHaveURL(/\/projects/)
    await page.locator('header').getByText('Manvith Reddy Dayam').click()
    await expect(page).toHaveURL(/\/home\/?$/)
    expect((await page.goto('/credits'))?.status()).toBe(200)

    // The editorial view is also free of the download until someone asks for 3D
    await page.goto('/?mode=editorial')
    await expect(page.getByTestId('editorial-showcase')).toBeVisible()
    await page.waitForTimeout(800)
    // The loader's still image is part of the server-rendered page; the world itself is not
    expect(heavy.filter((u) => !u.endsWith('key-art.webp'))).toEqual([])
  })

  test('still opens the campus when some assets fail to download', async ({
    page,
  }) => {
    await page.route(/world-assets\/(cars|people\/p\d+|trees)/, (r) =>
      r.abort(),
    )
    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true, null, {
      timeout: 45_000,
    })
    await expect(page.getByTestId('world-hud')).toBeVisible()
    await expect(page.getByTestId('world-loader')).toHaveCount(0)
  })

  test('header shows just the name and status, and the map is a long strip', async ({
    page,
  }) => {
    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true)
    const header = page.locator('header').first()
    await expect(header).toContainText('Manvith Reddy Dayam')
    await expect(header).toContainText('Available')
    await expect(header).not.toContainText(/RIT|SNU|Engineering Campus/i)

    const map = await page
      .getByTestId('campus-minimap')
      .locator('svg')
      .boundingBox()
    expect(map!.height).toBeGreaterThan(map!.width * 2.5)

    // Tapping a stop on the strip sends the drone there
    await page.getByTestId('minimap-software').click()
    await expect(page.getByTestId('autopilot-banner')).toContainText('Software')
  })

  test('drone crashes into a tree, throws sparks and is knocked back', async ({
    page,
  }) => {
    await page.goto('/')
    await page.waitForFunction(() => window.__ready === true)
    // Dock, then fly due north from in line with the plaza oak at (-16, 36)
    await page.evaluate(() => window.__app?.pilotToPoint(-16, 46))
    await page.waitForTimeout(300)
    await page.evaluate(() => window.__app?.snapAutopilot())
    const start = await page.evaluate(() => window.__app?.getState())
    expect(start?.x).toBeCloseTo(-16, 0)

    // Point the camera due north with an orbit drag, then hold W
    for (let i = 0; i < 8; i++) {
      const err = await page.evaluate(() => {
        const c = window.__app!.camera
        const st = window.__app!.getState()
        return Math.atan2(st.x - c.position.x, c.position.z - st.z)
      })
      if (Math.abs(err) < 0.04) break
      await page.mouse.move(700, 560)
      await page.mouse.down()
      await page.mouse.move(700 + err / 0.0062, 560, { steps: 6 })
      await page.mouse.up()
      await page.waitForTimeout(900)
    }
    await page.keyboard.down('KeyW')
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__app?.getState()))?.impacts,
        { timeout: 20_000 },
      )
      .toBeGreaterThan(0)
    await page.keyboard.up('KeyW')
    const after = await page.evaluate(() => window.__app?.getState())
    expect(after!.z).toBeGreaterThan(37.2)
  })
})
