// Brand kit: logo exports, lockups, platform covers and launch artwork.
// Rebuild with: CHROME_PATH=/path/to/chrome node scripts/export-brand-kit.mjs
import fs from 'node:fs'
import path from 'node:path'
import { root, palette, copy, tile, mark, markSvgFile, lockup, prepareAssets, createRenderer, contactSheet, compose } from './kit-lib.mjs'

const out = path.join(root, 'output', 'brand-kit')
fs.rmSync(out, { recursive: true, force: true })
prepareAssets(out)
const r = await createRenderer(out)
const centred = html => `<div style="display:grid;place-items:center;height:100%">${html}</div>`

try {
  for (const size of [256, 512, 1024, 2048]) await r.emit(`logo-${size}`, size, size, 'clear', tile(size), 'App icon: charcoal tile, white mark, transparent corners', { transparent: true })
  for (const dark of [false, true]) await r.emit(`wordmark-on-${dark ? 'dark' : 'light'}`, 1600, 400, `clear ${dark ? '' : 'paper'}`, centred(lockup(160)), `Transparent lockup for ${dark ? 'dark' : 'light'} backgrounds`, { transparent: true })
  for (const size of [400, 1024]) await r.emit(`profile-${size}`, size, size, '', centred(mark(Math.round(size * .44), '#fff')), 'Profile avatar; survives a circular crop')

  for (const dark of [true, false]) await r.emit(`x-cover-${dark ? 'dark' : 'light'}`, 1500, 500, dark ? '' : 'paper', compose.xHeader(), 'X header; copy stays clear of the avatar in the lower left')
  await r.emit('linkedin-cover', 1584, 396, 'paper', compose.linkedin(), 'LinkedIn personal background (company pages crop differently)')
  await r.emit('facebook-cover', 1640, 624, 'paper', compose.facebook(), 'Facebook cover; check the upload preview for cropping')
  await r.emit('youtube-cover', 2560, 1440, '', compose.youtube(), 'YouTube banner; essentials inside the centred 1546 × 423 band')
  await r.emit('social-preview', 1200, 630, 'paper', compose.preview(), 'Link preview / Open Graph')
  await r.emit('launch-landscape', 1600, 900, '', compose.landscape(), 'Launch post, 16:9')
  await r.emit('press-cover', 1600, 900, 'paper', compose.landscape(null, true), 'Press and directory cover, 16:9')
  await r.emit('launch-square', 1080, 1080, 'paper', compose.square(), 'Square feed post')
  await r.emit('launch-portrait', 1080, 1350, '', compose.portrait(), 'Portrait 4:5 feed post')
  await r.emit('launch-story', 1080, 1920, 'paper', compose.story(), '9:16 story; type clear of top and bottom overlays')

  fs.writeFileSync(path.join(out, 'logo.svg'), fs.readFileSync(path.join(root, 'public/logo.svg')))
  fs.writeFileSync(path.join(out, 'mark-charcoal.svg'), markSvgFile(palette.charcoal))
  fs.writeFileSync(path.join(out, 'mark-white.svg'), markSvgFile('#ffffff'))
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ brand: 'Stackduck', palette, type: ['Geist', 'Geist Mono'], assets: r.assets }, null, 2))
  await r.sheet(contactSheet('Brand kit', 'Logo exports, platform covers and launch artwork', r.assets), 'kit-preview.png')
  fs.writeFileSync(path.join(out, 'README.md'), `# Stackduck brand kit

Open \`index.html\` to browse. Every PNG has an editable HTML source; keep the \`assets\` folder beside it. Rebuild with \`node scripts/export-brand-kit.mjs\` (set \`CHROME_PATH\` if Chrome is not in the default place).

## Mark

The Beak stack: three slabs, the top one ending in a beak. Use \`logo-*.png\` or \`logo.svg\` (charcoal tile) for app icons, \`mark-charcoal.svg\` / \`mark-white.svg\` on their own, and the wordmark PNGs for lockups. Leave at least half the mark's height clear around it. Don't add gradients, shadows or outlines to it.

## Colour

| Role | Hex |
| --- | --- |
| Charcoal (brand, dark canvases) | ${palette.charcoal} |
| Ink (text on light) | ${palette.ink} |
| Paper (light canvases) | ${palette.paper} |
| Mint (accent on charcoal, used once per piece) | ${palette.mint} |
| Coral (“needs a look”, only inside the briefing) | ${palette.coral} |

## Type

Geist 400/500 for text, 600 for headlines and the wordmark. Geist Mono for figures, times and meta. Both are SIL OFL; licences are in \`assets/\`.

## Rules these pieces follow

- One moment per piece: the morning briefing card. The rest is charcoal or paper, type and the mark.
- Sentence case, no trailing periods on headlines, no exclamation marks, no uppercase tracked labels.
- Figures in Geist Mono with tabular numbers; every change says what it compares to.
- All briefing values are labelled example data.

## Copy

Headline: ${copy.headline}

Subhead: ${copy.sub}

Bio: ${copy.sub}. ${copy.credit}.

Launch post: Stackduck watches users, errors, revenue and uptime across every app you run, and sends one short briefing each morning. No dashboards to build. No thresholds to tune. https://${copy.url}

## Assets

| File | Size | Use |
| --- | --- | --- |
${r.assets.map(a => `| ${a.name}.png | ${a.width} × ${a.height} | ${a.usage} |`).join('\n')}
`)
} finally {
  await r.close()
}
