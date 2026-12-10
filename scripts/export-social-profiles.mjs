// Social profiles: an avatar and a cover for every platform, at each one's upload size.
// Rebuild with: CHROME_PATH=/path/to/chrome node scripts/export-social-profiles.mjs
import fs from 'node:fs'
import path from 'node:path'
import { root, palette, copy, mark, lockup, prepareAssets, createRenderer, contactSheet, compose } from './kit-lib.mjs'

const out = path.join(root, 'output', 'social-profiles')
fs.rmSync(out, { recursive: true, force: true })
prepareAssets(out)
const r = await createRenderer(out)
const jpeg = { jpeg: true }
const centred = html => `<div style="display:grid;place-items:center;height:100%">${html}</div>`
const at = (x, y, html, style = '') => `<div class="abs" style="left:${x}px;top:${y}px;${style}">${html}</div>`

// White mark on charcoal at 44% of the side: survives circular and rounded-square crops.
const avatar = size => centred(mark(Math.round(size * .44), '#fff'))

// Renders a layout drawn at (w x h) scaled to fit a (W x H) canvas, centred.
const fit = (W, H, w, h, html) => {
  const z = Math.min(W / w, H / h)
  return `<div class="abs" style="left:${Math.round((W - w * z) / 2)}px;top:${Math.round((H - h * z) / 2)}px;width:${w}px;height:${h}px;transform:scale(${z});transform-origin:0 0">${html}</div>`
}

const headline = (size, extra = '') => `<h1 style="font-size:${size}px;${extra}">${copy.headline}</h1>`
const url = size => `<p class="meta" style="font-size:${size}px">${copy.url}</p>`

const avatars = [
  ['x', 400, 'X profile picture'],
  ['linkedin', 400, 'LinkedIn company logo or personal photo'],
  ['youtube', 800, 'YouTube channel picture'],
  ['facebook', 720, 'Facebook page profile picture'],
  ['instagram', 1080, 'Instagram and Threads profile picture'],
  ['tiktok', 1080, 'TikTok profile picture'],
  ['github', 500, 'GitHub organization avatar'],
  ['discord', 512, 'Discord server icon'],
  ['bluesky', 1000, 'Bluesky avatar'],
  ['mastodon', 400, 'Mastodon avatar'],
  ['reddit', 256, 'Reddit community icon'],
  ['producthunt', 240, 'Product Hunt thumbnail'],
  ['telegram', 640, 'Telegram channel photo'],
]

try {
  for (const [platform, size, usage] of avatars) await r.emit(`${platform}-avatar-${size}`, size, size, '', avatar(size), `${usage}; survives a circular crop`)

  // Covers, dark. Each note says what the platform overlays or crops.
  await r.emit('x-cover-1500x500', 1500, 500, '', compose.xHeader(), 'X header; copy clear of the avatar in the lower left', jpeg)
  await r.emit('linkedin-company-cover-1128x191', 1128, 191, '',
    at(312, 0, `<div style="height:191px;display:flex;flex-direction:column;justify-content:center;gap:16px">${headline(32, 'white-space:nowrap')}${url(14)}</div>`),
    'LinkedIn company page cover; text clear of the logo in the lower left', jpeg)
  await r.emit('linkedin-personal-cover-1584x396', 1584, 396, '', compose.linkedin(), 'LinkedIn personal background; text clear of the photo', jpeg)
  await r.emit('youtube-banner-2560x1440', 2560, 1440, '', compose.youtube(), 'YouTube banner; essentials inside the centred 1546 × 423 band', jpeg)
  await r.emit('facebook-cover-1640x624', 1640, 624, '', compose.facebook(), 'Facebook page cover; check the upload preview for cropping', jpeg)
  await r.emit('github-social-preview-1280x640', 1280, 640, '', fit(1280, 640, 1200, 630, compose.preview()), 'GitHub repository social preview (Settings → Social preview)', jpeg)
  await r.emit('discord-banner-960x540', 960, 540, '', centred(lockup(72)), 'Discord server banner; shown small, so the lockup only', jpeg)
  await r.emit('bluesky-banner-3000x1000', 3000, 1000, '', fit(3000, 1000, 1500, 500, compose.xHeader()), 'Bluesky banner; copy clear of the avatar in the lower left', jpeg)
  await r.emit('mastodon-header-1500x500', 1500, 500, '', compose.xHeader(), 'Mastodon header; copy clear of the avatar in the lower left', jpeg)
  await r.emit('reddit-banner-1920x384', 1920, 384, '',
    centred(`<div style="display:flex;flex-direction:column;align-items:center;gap:24px">${lockup(32)}${headline(44, 'white-space:nowrap')}</div>`),
    'Reddit community banner; centred because mobile crops the sides', jpeg)
  await r.emit('producthunt-gallery-1270x760', 1270, 760, '', fit(1270, 760, 1600, 900, compose.landscape()), 'Product Hunt gallery image, first slide', jpeg)

  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ brand: 'Stackduck', account: copy.handle, website: `https://${copy.url}`, palette, assets: r.assets }, null, 2))
  await r.sheet(contactSheet('Social profiles', 'Avatars and covers for every platform', r.assets), 'kit-preview.png')
  fs.writeFileSync(path.join(out, 'README.md'), `# Stackduck social profiles

An avatar and a cover for each platform, exported at the size that platform asks for. PNG (covers also as JPEG) with editable HTML sources; keep \`assets/\` beside the HTML. Open \`index.html\` to browse. Rebuild with \`node scripts/export-social-profiles.mjs\`.

All pieces are evergreen: headline, mark and ${copy.url}, no launch status. For the pre-launch period, the X, LinkedIn and YouTube covers in the coming-soon kit carry "Coming soon · free during early access".

## Upload guide

| Platform | Avatar | Cover |
| --- | --- | --- |
| X | x-avatar-400 | x-cover-1500x500 |
| LinkedIn company page | linkedin-avatar-400 | linkedin-company-cover-1128x191 |
| LinkedIn personal | (your photo) | linkedin-personal-cover-1584x396 |
| YouTube | youtube-avatar-800 | youtube-banner-2560x1440 |
| Facebook page | facebook-avatar-720 | facebook-cover-1640x624 |
| Instagram, Threads | instagram-avatar-1080 | — |
| TikTok | tiktok-avatar-1080 | — |
| GitHub | github-avatar-500 | github-social-preview-1280x640 |
| Discord server | discord-avatar-512 | discord-banner-960x540 |
| Bluesky | bluesky-avatar-1000 | bluesky-banner-3000x1000 |
| Mastodon | mastodon-avatar-400 | mastodon-header-1500x500 |
| Reddit community | reddit-avatar-256 | reddit-banner-1920x384 |
| Product Hunt | producthunt-avatar-240 | producthunt-gallery-1270x760 |
| Telegram channel | telegram-avatar-640 | — |

Platforms change their sizes and crops; check each upload preview before saving.

## Files

| File | Size | Use |
| --- | --- | --- |
${r.assets.map(a => `| ${a.name} | ${a.width} × ${a.height} | ${a.usage} |`).join('\n')}
`)
} finally {
  await r.close()
}
