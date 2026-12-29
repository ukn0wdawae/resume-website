import { expect, test } from '@playwright/test'
import { readdirSync } from 'node:fs'

const projectPath = '/projects/detail/'

test('each published project links to its source or its GitHub case study', async ({ request }) => {
  for (const slug of readdirSync('dist/projects/detail')) {
    const response = await request.get(projectPath + slug)
    expect(response.ok(), slug).toBe(true)
    const html = await response.text()
    const actions = html.split('data-project-links')[1]?.split('</div>')[0]
    expect(actions, slug).toMatch(/href="https:\/\/github\.com\/ukn0wdawae\//)
    expect(html, slug).not.toMatch(/I wanted to know whether a small account|written with OpenAI|50% a year/i)
  }
})

test('the portfolio uses the original project years and reports measured results', async ({ page }) => {
  for (const [slug, date, result] of [
    ['handwriting-ocr', 'August 20, 2025', '235 of 261'],
    ['news-classifier-kafka', 'February 3, 2024', '59% to 79%'],
    ['trading-bot-cpp', 'December 16, 2026', '13.8 million'],
    ['qms-document-control', 'August 12, 2025', '60%'],
  ]) {
    await page.goto(projectPath + slug)
    await expect(page.locator('main')).toContainText(date)
    await expect(page.locator('article')).toContainText(result)
  }
})

test('the Coquí video requests muted playback on scroll and explains the earlier model', async ({ page }) => {
  await page.route('https://drive.google.com/**', route => route.fulfill({ contentType: 'text/html', body: '<html></html>' }))
  await page.goto(projectPath + 'autonomous-ugv-coqui-survey')
  const video = page.locator('[data-scroll-video]')
  const frame = video.locator('[data-video-frame]')
  await expect(video).toContainText('Recorded before I added the SegFormer-B0')
  await expect(page.locator('a[href*="coqui-survey-report"]')).toHaveCount(0)
  await expect(frame).not.toHaveAttribute('src', /autoplay=1/)
  await video.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(frame).toHaveAttribute('src', /preview\?autoplay=1&mute=1/)
})

test('reduced motion keeps the Drive player under manual control', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('https://drive.google.com/**', route => route.fulfill({ contentType: 'text/html', body: '<html></html>' }))
  await page.goto(projectPath + 'openpnp-simpore')
  const frame = page.locator('[data-video-frame]')
  await frame.scrollIntoViewIfNeeded()
  await expect(frame).toHaveAttribute('src', /\/preview$/)
})
