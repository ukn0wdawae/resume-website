// Reuse the reference design's local fonts, Letter geometry and print styles.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 816, height: 1056 } })
  await page.emulateMedia({ media: 'print' })
  await page.route(/^https?:/, route => route.abort())
  const css = (await readFile(new URL('../design-1-systems-architect.html', import.meta.url), 'utf8'))
    .split('<style>')[1].split('</style>')[0]
  for (const path of process.argv.slice(2)) {
    await page.goto(pathToFileURL(path).href)
    await page.addStyleTag({ content: css })
    await page.addStyleTag({ content: `
      .skills-grid { display: block }
      .skill-row { display: flex; gap:8px }
      .skill-row + .skill-row { margin-top:3.2px }
      .skill-cat { width:132px; flex:none }
      .skill-items { flex:1 }
      ul.bullets li { position:static; text-indent:-10px }
      ul.bullets li::before { content:none }
      .dot { color:var(--accent); font-weight:700; padding-right:2px }
      .badge-link { text-indent:0 }
      .contact .mono-handle { font-family:ResumeSans; font-size:7.35pt; font-weight:600 }
      .summary-box, .books-card { text-wrap:pretty }
      .contact { flex-shrink:1 }
      header { gap:6px }
      .contact-line { letter-spacing:-.01em }
      .entry-title { letter-spacing:-.005em }
      .entry-head { gap:4px }
      .entry-sub-inline { font-size:7.85pt }
      .entry-date { font-size:7.2pt }
    ` })
    const info = await page.evaluate(async () => {
      await document.fonts.ready
      if (!document.fonts.check('800 18pt ResumeSans')) throw Error('Missing font')
      const content = document.querySelector('.books-card')
      const spacing = document.createElement('style')
      document.head.appendChild(spacing)
      // Keep the exact body font size. Adjust only leading and vertical whitespace.
      function measure(d) {
        spacing.textContent = `
          header, section {margin-bottom:${9+d}px}
          h2 {margin-bottom:${6+d*.6}px}
          .entry {margin-bottom:${7+d}px}
          ul.bullets li, .project-idea {line-height:${1.30+d*.022}}
          ul.bullets li:not(:last-child), .project-idea {margin-bottom:${1.6+d*.4}px}
          .skill-row + .skill-row { margin-top:${3.2+d*.4}px }
          .coursework {line-height:${1.27+d*.02}}
        `
        return content.getBoundingClientRect().bottom
      }
      const initial = measure(0)
      let low = -3.5, high = 3.5
      for (let i=0; i<10; i++) {
        const d = (high+low)/2
        if (measure(d)>1018) high=d
        else low=d
      }
      const bottom = measure(low)
      const long = [...document.querySelectorAll('.skill-cat,.skill-items,.entry-title,.project-idea,li')]
        .filter(el => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight) > (el.matches('.entry-title,.skill-items,.skill-cat') ? 1.5 : 2.5))
        .map(el=>el.innerText.slice(0,45))
      const header = document.querySelector('header')
      if(header.scrollWidth > header.clientWidth+1) throw Error('Contact overflow')
      return {initial, bottom, long}
    })
    console.log(path.split('/').at(-1),info)
    await page.pdf({ path:path.replace(/\.html$/,'.pdf'), printBackground:true, preferCSSPageSize:true, tagged:true })
  }
} finally {
  await browser.close()
}
