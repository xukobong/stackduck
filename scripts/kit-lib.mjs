// Shared pieces for the social and brand kit exports.
// Direction: exact, calm, a little dry. The chrome stays ink and paper; the one
// moment is the morning briefing card, where colour means something.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'
import puppeteer from 'puppeteer-core'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const palette = {
  navy: '#141a2e', // brand
  ink: '#0f1322',
  paper: '#f5f7fa',
  mint: '#a8dcc4', // accent on navy
  coral: '#f0705e', // "needs a look", inside the briefing only
}

// Beak stack on a 32 grid; 16-grid hinting for tiny sizes.
const MARK_32 = '<path d="M3 3h19l7 3.5-7 3.5H3z"/><rect x="3" y="12.5" width="26" height="7"/><rect x="3" y="22" width="26" height="7"/>'
const MARK_16 = '<path d="M1 1h10l4 2-4 2H1z"/><rect x="1" y="6" width="14" height="4"/><rect x="1" y="11" width="14" height="4"/>'
export const mark = (size, color = 'currentColor') => size <= 18
  ? `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="${color}" shape-rendering="crispEdges" aria-hidden="true">${MARK_16}</svg>`
  : `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="${color}" aria-hidden="true">${MARK_32}</svg>`
export const markSvgFile = color => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="${color}">${MARK_32}</svg>\n`
export const tile = (size, bg = palette.navy, fg = '#fff') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="${bg}"/><g transform="translate(102.4 102.4) scale(9.6)" fill="${fg}">${MARK_32}</g></svg>`
export const lockup = (markSize = 32) =>
  `<div class="lockup" style="gap:${Math.round(markSize * .38)}px;font-size:${Math.round(markSize * .8)}px">${mark(markSize)}<span>Stackduck</span></div>`

export const copy = {
  headline: 'Know which of your projects needs you today',
  sub: 'Users, errors, revenue and uptime across every app you run, in one short briefing each morning',
  closing: 'Tomorrow morning, know where to look first',
  url: 'stackduck.app',
  handle: '@StackduckApp',
  credit: 'Built by @xukobong',
}

const fontFiles = {
  'inter-400.woff2': '@fontsource/inter/files/inter-latin-400-normal.woff2',
  'inter-500.woff2': '@fontsource/inter/files/inter-latin-500-normal.woff2',
  'inter-600.woff2': '@fontsource/inter/files/inter-latin-600-normal.woff2',
  'geist-mono-400.woff2': '@fontsource/geist-mono/files/geist-mono-latin-400-normal.woff2',
  'geist-mono-500.woff2': '@fontsource/geist-mono/files/geist-mono-latin-500-normal.woff2',
}
const integrations = ['sentry', 'stripe', 'posthog', 'betterstack']

export function prepareAssets(out) {
  const dir = path.join(out, 'assets')
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, src] of Object.entries(fontFiles)) fs.copyFileSync(path.join(root, 'node_modules', src), path.join(dir, name))
  for (const name of integrations) fs.copyFileSync(path.join(root, 'public/integrations', `${name}.svg`), path.join(dir, `${name}.svg`))
  fs.copyFileSync(path.join(root, 'node_modules/@fontsource/inter/LICENSE'), path.join(dir, 'inter-license.txt'))
  fs.copyFileSync(path.join(root, 'node_modules/@fontsource/geist-mono/LICENSE'), path.join(dir, 'geist-mono-license.txt'))
  fs.copyFileSync(path.join(root, 'public/integrations/LICENSE.md'), path.join(dir, 'integration-marks-CC0.md'))
}

// Ink ramp. Spacing on a 4px grid; weights 400/500, 600 for the wordmark only.
export const css = `
@font-face{font-family:Inter;src:url('assets/inter-400.woff2');font-weight:400}
@font-face{font-family:Inter;src:url('assets/inter-500.woff2');font-weight:500}
@font-face{font-family:Inter;src:url('assets/inter-600.woff2');font-weight:600}
@font-face{font-family:'Geist Mono';src:url('assets/geist-mono-400.woff2');font-weight:400}
@font-face{font-family:'Geist Mono';src:url('assets/geist-mono-500.woff2');font-weight:500}
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}
body{font-family:Inter,sans-serif;-webkit-font-smoothing:antialiased;font-feature-settings:'cv11','ss01'}
h1,h2,p{margin:0}
.canvas{position:relative;width:100vw;height:100vh;overflow:hidden;--fg:#eef0f5;--fg2:#a3a9b8;--fg3:#7a8296;--line:rgba(238,240,245,.1);--accent:${palette.mint};background:${palette.navy};color:var(--fg)}
.canvas.paper{--fg:#0f1322;--fg2:#4b5565;--fg3:#6b7487;--line:rgba(15,19,34,.08);--accent:#178a62;background:${palette.paper}}
.canvas.clear{background:transparent}
.abs{position:absolute}
.lockup{display:flex;align-items:center;font-weight:600;letter-spacing:-.02em;line-height:1;color:var(--fg)}
.lockup svg{flex-shrink:0;display:block}
h1{font-weight:500;line-height:1.04;letter-spacing:-.03em;text-wrap:balance}
h2{font-weight:500;line-height:1.1;letter-spacing:-.02em}
.sub{color:var(--fg2);line-height:1.45;text-wrap:pretty}
.mono{font-family:'Geist Mono',monospace;font-variant-numeric:tabular-nums;letter-spacing:0}
.meta{font-family:'Geist Mono',monospace;color:var(--fg3);line-height:1}
.status{display:inline-flex;align-items:center;gap:12px;font-family:'Geist Mono',monospace;color:var(--fg2);line-height:1}
.status:before{content:'';width:.5em;height:.5em;border-radius:50%;background:var(--accent)}
.rule{height:1px;background:var(--line)}
.row{display:flex;align-items:center;justify-content:space-between}

/* The moment: the morning briefing. Designed at 560 wide, scaled with zoom. */
.brief{width:560px;background:#fff;color:#0f1322;border-radius:16px;overflow:hidden;font-size:14px;line-height:20px;
  box-shadow:0 0 0 1px rgba(15,19,34,.08),0 8px 24px rgba(15,19,34,.08),0 32px 64px rgba(15,19,34,.12)}
.navy .brief{box-shadow:0 0 0 1px rgba(255,255,255,.06),0 32px 80px rgba(5,7,14,.5)}
.brief-head{display:flex;align-items:center;gap:8px;padding:16px 20px;border-bottom:1px solid #eceef2;font-weight:500}
.brief-head svg{color:${palette.navy}}
.brief-head .t{margin-left:auto;font-family:'Geist Mono',monospace;font-size:12px;color:#6b7487;font-weight:400}
.brief-lede{padding:20px 20px 4px;font-size:20px;line-height:28px;font-weight:500;letter-spacing:-.01em}
.brief-lede span{color:#4b5565;font-weight:400}
.brief-chart{margin:16px 20px 4px;padding:16px;border-radius:12px;background:#f5f7fa}
.brief-chart .row{font-size:12px;line-height:16px}
.brief-chart .l{font-family:'Geist Mono',monospace;color:#6b7487}
.brief-chart .v{font-family:'Geist Mono',monospace;color:#c23a28}
.brief-chart svg{display:block;margin-top:12px}
.brief-rows{padding:8px 0 4px}
.brief-row{display:grid;grid-template-columns:32px 1fr auto;align-items:center;gap:12px;padding:12px 20px}
.brief-row+.brief-row{border-top:1px solid #f0f1f4}
.src{width:32px;height:32px;border-radius:8px;border:1px solid #eceef2;display:grid;place-items:center}
.src img{width:16px;height:16px;display:block}
.brief-row .n{font-weight:500}
.brief-row .d{font-size:13px;color:#6b7487}
.brief-row .f{text-align:right;font-family:'Geist Mono',monospace;font-variant-numeric:tabular-nums}
.brief-row .c{font-size:12px;color:#6b7487;text-align:right;font-family:'Geist Mono',monospace}
.brief-row .c.bad{color:#c23a28}.brief-row .c.good{color:#178a62}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:8px;vertical-align:2px;background:#c23a28}
.brief-foot{padding:12px 20px 16px;font-family:'Geist Mono',monospace;font-size:12px;color:#8a91a3}
`

// 24 hourly error counts for Relay API: quiet, then a spike from 02:00.
const errors = [3, 2, 4, 3, 2, 3, 5, 3, 2, 4, 3, 3, 2, 3, 4, 2, 3, 3, 9, 14, 11, 12, 10, 11]
function chart(width = 488, height = 72) {
  const max = 16
  const x = i => +(i * width / (errors.length - 1)).toFixed(1)
  const y = v => +(height - v / max * height).toFixed(1)
  const pts = errors.map((v, i) => [x(i), y(v)])
  const line = pts => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a} ${b}`).join('')
  const split = 17
  const band = `<rect x="0" y="${y(5)}" width="${width}" height="${y(1.5) - y(5)}" fill="#e6e9ef" rx="2"/>`
  const grid = [0.25, 0.5, 0.75].map(f => `<line x1="0" x2="${width}" y1="${height * f}" y2="${height * f}" stroke="#e6e9ef" stroke-dasharray="2 4"/>`).join('')
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none">${grid}${band}<path d="${line(pts.slice(0, split + 1))}" stroke="#8a91a3" stroke-width="1.5" stroke-linejoin="round"/><path d="${line(pts.slice(split))}" stroke="#c23a28" stroke-width="2" stroke-linejoin="round"/><circle cx="${pts.at(-1)[0] - 1}" cy="${pts.at(-1)[1]}" r="3" fill="#c23a28"/></svg>`
}

const rows = [
  ['sentry', 'Relay API', 'Errors · Sentry', '41 today', '3.4× usual', 'bad', true],
  ['stripe', 'Launchpad', 'Revenue · Stripe', '$2,480', '+12% vs last week', 'good'],
  ['posthog', 'Northstar', 'Users · PostHog', '1,204', 'normal', ''],
  ['betterstack', 'Docs site', 'Uptime · Better Stack', '99.98%', 'normal', ''],
]

export function briefing({ zoom = 1, chart: withChart = true, rows: rowCount = 4, style = '' } = {}) {
  return `<div class="brief" style="zoom:${zoom};${style}">
<div class="brief-head">${mark(16)}<span>Morning briefing</span><span class="t">Tue 07:00</span></div>
<p class="brief-lede">Relay API needs a look. <span>Your other three projects are normal.</span></p>
${withChart ? `<div class="brief-chart"><div class="row"><span class="l">Relay API · errors per hour</span><span class="v">since 02:10</span></div>${chart()}</div>` : ''}
<div class="brief-rows">${rows.slice(0, rowCount).map(([icon, name, detail, figure, change, tone, flag]) => `<div class="brief-row"><span class="src"><img src="assets/${icon}.svg" alt=""></span><div><p class="n">${flag ? '<i class="dot"></i>' : ''}${name}</p><p class="d">${detail}</p></div><div><p class="f">${figure}</p><p class="c ${tone}">${change}</p></div></div>`).join('')}</div>
<p class="brief-foot">Example data</p>
</div>`
}

export const doc = (title, theme, content) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title} · Stackduck</title><style>${css}</style></head><body><main class="canvas ${theme}">${content}</main></body></html>`

export async function createRenderer(out) {
  const executablePath = process.env.CHROME_PATH ?? (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome')
  const browser = await puppeteer.launch({ executablePath, headless: true, args: process.getuid?.() === 0 ? ['--no-sandbox'] : [] })
  const page = await browser.newPage()
  page.on('pageerror', error => { throw error })
  const assets = []
  async function emit(name, width, height, theme, content, usage, { jpeg = false, transparent = false } = {}) {
    const file = path.join(out, `${name}.html`)
    fs.writeFileSync(file, doc(name, theme, content))
    await page.setViewport({ width, height, deviceScaleFactor: 1 })
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    assert(await page.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth > 0)), `${name}: images load`)
    assert(await page.evaluate(() => document.fonts.check('500 16px Inter')), `${name}: Inter loaded`)
    assert(await page.evaluate(() => [...document.querySelectorAll('h1,h2,.lockup,.status,.meta,.sub')].every(e => {
      const b = e.getBoundingClientRect()
      return b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1
    })), `${name}: text stays inside the canvas`)
    const png = path.join(out, `${name}.png`)
    await page.screenshot({ path: png, omitBackground: transparent })
    const buffer = fs.readFileSync(png)
    assert.equal(buffer.readUInt32BE(16), width)
    assert.equal(buffer.readUInt32BE(20), height)
    if (jpeg) await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 92 })
    assets.push({ name, width, height, theme: theme || 'navy', usage, transparent, jpeg, bytes: buffer.length })
    console.log(`${name}: ${width} x ${height}`)
  }
  async function sheet(html, file, width = 1600) {
    const target = path.join(out, 'index.html')
    fs.writeFileSync(target, html)
    await page.setViewport({ width, height: 1000, deviceScaleFactor: 1 })
    await page.goto(pathToFileURL(target).href, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: path.join(out, file), fullPage: true })
  }
  return { emit, sheet, assets, close: () => browser.close() }
}

// Contact sheet for a kit folder.
export function contactSheet(title, intro, assets) {
  const card = a => `<article><a href="${a.name}.png"><img src="${a.name}.png" alt="${a.name}" style="${a.transparent ? `background:${a.name.includes('dark') ? palette.navy : '#fff'}` : ''}"></a><div class="row"><strong>${a.name}</strong><span class="meta">${a.width} × ${a.height}</span></div><p>${a.usage}</p></article>`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}
html,body{overflow:auto;height:auto}body{background:${palette.paper};color:#0f1322;padding:64px}
header{display:flex;align-items:center;justify-content:space-between;margin-bottom:48px}
header h1{font-size:40px;margin-top:24px}header p{color:#4b5565;font-size:16px;margin-top:12px}
section{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
article{background:#fff;border-radius:16px;padding:12px;box-shadow:0 0 0 1px rgba(15,19,34,.08)}
article img{display:block;width:100%;height:240px;object-fit:contain;border-radius:8px;background:#eceff4}
article .row{padding:16px 8px 4px;font-size:15px}article .meta{font-size:12px}
article p{padding:4px 8px 8px;color:#6b7487;font-size:13px;line-height:20px}
a{color:inherit;text-decoration:none}</style></head><body>
<header><div><div class="lockup" style="gap:12px;font-size:24px;color:${palette.navy}">${mark(28)}<span>Stackduck</span></div><h1>${title}</h1><p>${intro}</p></div><span class="meta" style="font-size:14px">PNG · editable HTML</span></header>
<section>${assets.map(card).join('')}</section></body></html>`
}

// ---- Compositions. Every offset sits on the 4px grid. ----
// A text column: lockup, headline, subhead, then a quiet status/url line.
function column({ x, y, width, lock = 28, h, hs, sub, ss, gap = 40, foot = '', center = false, h1 = copy.headline }) {
  const pos = center ? `left:${x}px;top:0;bottom:0;justify-content:center` : `left:${x}px;top:${y}px`
  return `<div class="abs" style="${pos};width:${width}px;display:flex;flex-direction:column">
${lock ? lockup(lock) : ''}
<h1 style="font-size:${hs}px;${lock ? `margin-top:${gap}px` : ''}">${h ?? h1}</h1>
${sub ? `<p class="sub" style="font-size:${ss}px;margin-top:${Math.round(ss * 1)}px;max-width:${Math.round(width * .92)}px">${sub}</p>` : ''}
${foot}</div>`
}
const statusLine = (status, size, top) => status ? `<p class="status" style="font-size:${size}px;margin-top:${top}px">${status}</p>` : ''
const urlLine = (size, top, extra = '') => `<p class="meta" style="font-size:${size}px;margin-top:${top}px">${copy.url}${extra}</p>`
const at = (x, y, html, style = '') => `<div class="abs" style="left:${x}px;top:${y}px;${style}">${html}</div>`

export const compose = {
  // X header 1500 x 500. Text starts at 360 so the avatar (lower left) covers nothing.
  xHeader: (status) => column({ x: 360, width: 560, hs: 48, center: true, foot: statusLine(status, 16, 32) || urlLine(16, 32) })
    + at(1000, 64, briefing({ zoom: .72 })),
  // LinkedIn personal background 1584 x 396.
  linkedin: (status) => column({ x: 400, width: 600, hs: 40, lock: 24, gap: 28, center: true, foot: statusLine(status, 15, 24) || urlLine(15, 24) })
    + at(1084, 48, briefing({ zoom: .64 })),
  // Facebook cover 1640 x 624.
  facebook: () => column({ x: 320, width: 640, hs: 56, center: true, sub: copy.sub, ss: 20, foot: urlLine(16, 32) })
    + at(1100, 72, briefing({ zoom: .8 })),
  // YouTube 2560 x 1440. Everything essential inside the centred 1546 x 423 band.
  youtube: (status) => `<div class="abs" style="left:507px;top:508px;width:1546px;height:423px;display:flex;align-items:center;justify-content:space-between">
${column({ x: 0, width: 760, hs: 64, lock: 36, center: true, foot: statusLine(status, 22, 36) || urlLine(22, 36) })}
<div style="margin-left:auto">${briefing({ zoom: .8, chart: false })}</div></div>`,
  // 1200 x 630 link preview.
  preview: (status) => at(64, 56, lockup(28))
    + column({ x: 64, width: 520, hs: 52, lock: 0, center: true, sub: status ? null : copy.sub, ss: 18 })
    + at(64, 550, `<p class="${status ? 'status' : 'meta'}" style="font-size:16px">${status ?? copy.url}</p>`)
    + at(632, 64, briefing({ zoom: .9 })),
  // 1600 x 900 landscape announcement.
  landscape: (status, credit = false) => at(96, 88, lockup(36))
    + column({ x: 96, width: 680, hs: 72, lock: 0, center: true, sub: copy.sub, ss: 22 })
    + at(96, 776, `<div class="row" style="gap:32px">${status ? `<p class="status" style="font-size:18px">${status}</p>` : ''}<p class="meta" style="font-size:18px">${copy.url}${credit ? ` · ${copy.credit}` : ''}</p></div>`)
    + at(880, 96, briefing({ zoom: 1.12 })),
  // 1080 x 1080 square: text on top, briefing rising from the bottom edge.
  square: (status) => at(80, 80, lockup(32))
    + at(80, 88, `<p class="${status ? 'status' : 'meta'}" style="font-size:18px">${status ?? copy.url}</p>`, 'left:auto;right:80px')
    + column({ x: 80, y: 192, width: 880, hs: 64, lock: 0, sub: copy.sub, ss: 24 })
    + at(80, 496, briefing({ zoom: 1.64 })),
  // 1080 x 1350 portrait.
  portrait: (status) => at(80, 88, lockup(36))
    + at(80, 96, `<p class="${status ? 'status' : 'meta'}" style="font-size:20px">${status ?? copy.url}</p>`, 'left:auto;right:80px')
    + column({ x: 80, y: 224, width: 900, hs: 76, lock: 0, sub: copy.sub, ss: 26 })
    + at(80, 600, briefing({ zoom: 1.64 })),
  // 1080 x 1920 story. Keeps type clear of the top 240 and bottom 340 overlays.
  story: (status) => at(88, 256, lockup(40))
    + column({ x: 88, y: 384, width: 900, hs: 84, lock: 0, sub: copy.sub, ss: 28, foot: `<div class="row" style="margin-top:40px;justify-content:flex-start;gap:32px">${status ? `<p class="status" style="font-size:22px">${status}</p>` : ''}<p class="meta" style="font-size:22px">${copy.url}</p></div>` })
    + at(88, 900, briefing({ zoom: 1.6 })),
}
