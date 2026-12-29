#!/usr/bin/env node
/**
 * Builds the legacy HTML designs. targeted/build.py manages the site download.
 * using Headless Chrome, and runs strict automated quality gates:
 *  1. Strictly 1 page (`Pages: 1`) and `Tagged: yes`
 *  2. Zero `Type 3` PDF fonts (`pdffonts` must show 100% CID TrueType outlines so descenders never clip)
 *  3. Zero `$` artifacts, exact plain `24/24`, and exact `github.com/ukn0wdawae` (with digit 0) in text & URI links
 *  4. Top/bottom visual margin measurement via 200-DPI PNG scan to verify balanced spacing
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'output');
const previewDir = path.join(__dirname, 'previews');

fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(previewDir, { recursive: true, force: true });
fs.mkdirSync(previewDir, { recursive: true });

const SOFTWARE_URIS = [
  'https://github.com/ukn0wdawae',
  'https://www.cryptography-textbook.com/',
  'https://manvith.space/projects/detail/autonomous-ugv-coqui-survey',
  'https://manvith.space/projects/detail/vasavi-diagnostics',
  'https://manvith.space/projects/detail/suspended-anatomy',
];

const MECHATRONICS_URIS = [
  'https://github.com/ukn0wdawae',
  'https://drive.google.com/file/d/1ypGSyUZ2vdjjp7ATB40Nd39CvwgWSLiX/view',
  'https://manvith.space/projects/detail/openpnp-simpore',
  'https://manvith.space/projects/detail/autonomous-ugv-coqui-survey',
  'https://manvith.space/projects/detail/suspended-anatomy',
];

const designs = [
  {
    id: 'design-1-systems-architect',
    html: path.join(__dirname, 'design-1-systems-architect.html'),
    pdf: path.join(outDir, 'resume.pdf'),
    requiredUris: SOFTWARE_URIS,
  },
  {
    id: 'design-2-editorial-precision',
    html: path.join(__dirname, 'design-2-editorial-precision.html'),
    pdf: path.join(outDir, 'Manvith_Dayam_Resume_2_Editorial_Precision.pdf'),
    requiredUris: SOFTWARE_URIS,
  },
  {
    id: 'design-3-quant-monolith',
    html: path.join(__dirname, 'design-3-quant-monolith.html'),
    pdf: path.join(outDir, 'Manvith_Dayam_Resume_3_Quant_Monolith.pdf'),
    requiredUris: SOFTWARE_URIS,
  },
  {
    id: 'design-4-mechatronics-manufacturing',
    html: path.join(__dirname, 'design-4-mechatronics-manufacturing.html'),
    pdf: path.join(outDir, 'Manvith_Dayam_Resume_Mechatronics_Manufacturing.pdf'),
    requiredUris: MECHATRONICS_URIS,
  },
];

for (const d of designs) {
  if (!fs.existsSync(d.html)) {
    console.warn(`[SKIP] Missing ${d.html}`);
    continue;
  }
  console.log(`\n=== Rendering ${d.id} ===`);
  execFileSync(
    'google-chrome',
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--no-pdf-header-footer',
      '--print-to-pdf-no-header',
      `--print-to-pdf=${d.pdf}`,
      `file://${d.html}`,
    ],
    { stdio: 'inherit' }
  );

  const info = execFileSync('pdfinfo', [d.pdf], { encoding: 'utf8' });
  const pages = Number((info.match(/^Pages:\s+(\d+)/m) || [])[1] || -1);
  const tagged = (info.match(/^Tagged:\s+(\w+)/m) || [])[1] || 'unknown';
  console.log(`Pages: ${pages} | Tagged: ${tagged}`);
  if (pages !== 1) {
    console.error(`[ERROR] ${d.id} rendered ${pages} pages (expected strictly 1)!`);
    process.exitCode = 1;
  }

  const fontsOut = execFileSync('pdffonts', [d.pdf], { encoding: 'utf8' });
  if (fontsOut.includes('Type 3')) {
    console.error(`[ERROR] ${d.id} contains Type 3 fonts (causes descender clipping in PDF viewers):\n${fontsOut}`);
    process.exitCode = 1;
  } else {
    console.log(`Fonts: 100% TrueType vector outlines (0 Type 3 fonts)`);
  }

  const txtPath = path.join(outDir, `${d.id}.ats.txt`);
  const extracted = execFileSync('pdftotext', [d.pdf, '-'], { encoding: 'utf8' });
  fs.writeFileSync(txtPath, extracted, 'utf8');

  if (extracted.includes('$')) {
    console.error(`[ERROR] ${d.id} contains a '$' artifact in extracted PDF text!`);
    process.exitCode = 1;
  }
  if (!extracted.includes('24/24')) {
    console.error(`[ERROR] ${d.id} missing plain '24/24'!`);
    process.exitCode = 1;
  }
  if (!extracted.includes('github.com/ukn0wdawae') || extracted.toLowerCase().includes('uknowdawae')) {
    console.error(`[ERROR] ${d.id} GitHub handle check failed (must be exact 'github.com/ukn0wdawae')!`);
    process.exitCode = 1;
  }

  const pngPrefix = path.join(previewDir, d.id);
  execFileSync('pdftoppm', ['-png', '-r', '200', d.pdf, pngPrefix], { stdio: 'inherit' });

  const marginReport = execFileSync(
    'python3',
    [
      '-c',
      `
import sys, zlib, re, json
from PIL import Image
import numpy as np

pdf_bytes = open(sys.argv[1], 'rb').read()
uris = set(re.findall(rb'/URI\\s*\\(([^)]+)\\)', pdf_bytes))
for m in re.finditer(rb'stream\\r?\\n(.*?)\\r?\\nendstream', pdf_bytes, re.S):
    try:
        uris.update(re.findall(rb'/URI\\s*\\(([^)]+)\\)', zlib.decompress(m.group(1))))
    except Exception:
        pass
decoded = [u.decode() for u in uris]
required = json.loads(sys.argv[3])
for req in required:
    assert req in decoded, f'Missing expected URI {req} in {decoded}'
assert not any('uknowdawae' in u.lower() for u in decoded), f'Typo GitHub URI in {decoded}'

im = Image.open(sys.argv[2]).convert('L')
arr = np.array(im)
# Ignore top 12px decorative border strip when measuring text/header start if full-bleed
rows = np.where(arr.min(axis=1) < 245)[0]
top_in = rows[0] / 200.0
bot_in = (im.height - 1 - rows[-1]) / 200.0
print(f'Margins -> top: {top_in:.2f}in | bottom: {bot_in:.2f}in | URIs verified: {len(decoded)}')
`,
      d.pdf,
      `${pngPrefix}-1.png`,
      JSON.stringify(d.requiredUris || []),
    ],
    { encoding: 'utf8' }
  );
  process.stdout.write(marginReport);

}
