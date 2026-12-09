// Renders the beak-stack mark into every app icon in public/:
// favicons (PNG + ICO), the Apple touch icon, logo tiles, README wordmarks and
// the social preview card. favicon.svg and logo*.svg are hand-written vectors.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pub = path.join(root, 'public')
const NAVY = '#141a2e'

const m32 = c => `<g fill="${c}"><path d="M3 3h19l7 3.5-7 3.5H3z"/><rect x="3" y="12.5" width="26" height="7"/><rect x="3" y="22" width="26" height="7"/></g>`
const m16 = c => `<g fill="${c}"><path d="M1 1h10l4 2-4 2H1z"/><rect x="1" y="6" width="14" height="4"/><rect x="1" y="11" width="14" height="4"/></g>`
const fonts = '<link href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">'
const doc = (w, h, body, bg) =>
  `<!doctype html><html><head>${fonts}<style>html,body{margin:0;width:${w}px;height:${h}px;background:${bg ?? 'transparent'};overflow:hidden;-webkit-font-smoothing:antialiased}</style></head><body>${body}</body></html>`
const tile = (s, bg, fg, radius) =>
  `<div style="width:${s}px;height:${s}px;background:${bg};border-radius:${radius}px;display:flex;align-items:center;justify-content:center"><svg width="${Math.round(s * 0.6)}" height="${Math.round(s * 0.6)}" viewBox="0 0 32 32">${m32(fg)}</svg></div>`
const word = fg =>
  `<div style="display:flex;align-items:center;gap:32px;height:160px;padding:0 4px;font:600 98px Inter;letter-spacing:-.02em;color:${fg}"><svg width="112" height="112" viewBox="0 0 32 32">${m32(fg)}</svg>Stackduck</div>`
const og = `<div style="width:1200px;height:630px;box-sizing:border-box;background:${NAVY};color:#fff;padding:80px 88px;display:flex;flex-direction:column;justify-content:space-between;font-family:Inter;position:relative;overflow:hidden">
<div style="position:absolute;inset:0;background-image:linear-gradient(rgb(255 255 255/.05) 1px,transparent 1px),linear-gradient(90deg,rgb(255 255 255/.05) 1px,transparent 1px);background-size:64px 64px"></div>
<div style="position:relative;display:flex;align-items:center;gap:14px;font-weight:600;font-size:34px;letter-spacing:-.02em"><svg width="40" height="40" viewBox="0 0 32 32">${m32('#fff')}</svg>Stackduck</div>
<div style="position:relative;font-weight:600;font-size:76px;line-height:1.02;letter-spacing:-.05em;max-width:13ch">Know which of your projects needs you today</div>
<div style="position:relative;display:flex;gap:28px;font:500 22px 'Geist Mono';color:#9aa3bd"><span>Open source · MIT</span><span>Self-host in one command</span></div>
<svg style="position:absolute;right:96px;top:50%;transform:translateY(-50%)" width="280" height="280" viewBox="0 0 32 32">${m32('#fff')}</svg></div>`

// [file, width, height, html, opaque background]
const jobs = [
  ...[16, 32, 48].map(s => [`favicon-${s}.png`, s, s, `<svg width="${s}" height="${s}" viewBox="0 0 16 16" shape-rendering="crispEdges">${m16(NAVY)}</svg>`]),
  ['favicon.png', 32, 32, `<svg width="32" height="32" viewBox="0 0 16 16" shape-rendering="crispEdges">${m16(NAVY)}</svg>`],
  ['apple-touch-icon.png', 180, 180, tile(180, NAVY, '#fff', 0), NAVY],
  ['logo-512.png', 512, 512, tile(512, NAVY, '#fff', 0), NAVY],
  ['logo.png', 512, 512, tile(512, NAVY, '#fff', 112)],
  ['logo-dark.png', 512, 512, tile(512, '#fff', NAVY, 112)],
  ['logo-wordmark.png', 816, 160, word(NAVY)],
  ['logo-wordmark-dark.png', 816, 160, word('#f1f2f5')],
  ['og-image.png', 1200, 630, og, NAVY],
]

/** ICO whose entries are PNGs (supported by every current browser). */
function ico(pngs) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)
  let offset = 6 + 16 * pngs.length
  const entries = pngs.map(({ size, data }) => {
    const e = Buffer.alloc(16)
    e.writeUInt8(size % 256, 0)
    e.writeUInt8(size % 256, 1)
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(data.length, 8)
    e.writeUInt32LE(offset, 12)
    offset += data.length
    return e
  })
  return Buffer.concat([header, ...entries, ...pngs.map(p => p.data)])
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  // Chrome refuses to start as root (containers, CI) without this flag.
  args: [
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
  ],
})
try {
  const page = await browser.newPage()
  for (const [file, w, h, body, bg] of jobs) {
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 })
    await page.setContent(doc(w, h, body, bg), { waitUntil: 'networkidle0' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: path.join(pub, file), omitBackground: !bg })
    console.log('wrote', file)
  }
  const sizes = [16, 32, 48]
  fs.writeFileSync(path.join(pub, 'favicon.ico'), ico(sizes.map(size => ({ size, data: fs.readFileSync(path.join(pub, `favicon-${size}.png`)) }))))
  for (const name of ['logo-wordmark', 'logo-wordmark-dark']) {
    const b64 = fs.readFileSync(path.join(pub, `${name}.png`)).toString('base64')
    fs.writeFileSync(path.join(pub, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 204 40"><image width="204" height="40" href="data:image/png;base64,${b64}"/></svg>\n`)
  }
  console.log('wrote favicon.ico and wordmark SVGs')
} finally {
  await browser.close()
}
