// Coming-soon social kit for @StackduckApp.
// Rebuild with: CHROME_PATH=/path/to/chrome node scripts/export-coming-soon-kit.mjs
import fs from 'node:fs'
import path from 'node:path'
import { root, palette, copy, mark, lockup, prepareAssets, createRenderer, contactSheet, compose } from './kit-lib.mjs'

const out = path.join(root, 'output', 'social-kit-coming-soon')
fs.rmSync(out, { recursive: true, force: true })
prepareAssets(out)
const r = await createRenderer(out)
const soon = 'Coming soon'
const jpeg = { jpeg: true }
const centred = html => `<div style="display:grid;place-items:center;height:100%">${html}</div>`
const at = (x, y, html, style = '') => `<div class="abs" style="left:${x}px;top:${y}px;${style}">${html}</div>`

const steps = [
  ['01', 'Add a project', 'One for every app you run, from side project to the one that pays the rent'],
  ['02', 'Connect what it runs on', 'Sentry, Stripe, PostHog, Better Stack and more, with read-only keys'],
  ['03', 'Read one briefing a day', 'Stackduck learns what normal looks like and only speaks up when something changes'],
]

try {
  for (const size of [400, 1024]) await r.emit(`01-profile-dark-${size}`, size, size, '', centred(mark(Math.round(size * .44), '#fff')), 'Primary profile picture; survives a circular crop')
  await r.emit('02-profile-paper-400', 400, 400, 'paper', centred(mark(176, palette.charcoal)), 'Light profile alternative')

  for (const theme of ['dark', 'paper']) {
    const t = theme === 'paper' ? 'paper' : ''
    await r.emit(`03-x-header-${theme}`, 1500, 500, t, compose.xHeader(soon), 'X header; copy stays clear of the avatar', jpeg)
    await r.emit(`04-pinned-post-${theme}`, 1600, 900, t, compose.landscape(soon), 'Pinned post / launch announcement', jpeg)
    await r.emit(`05-feed-square-${theme}`, 1080, 1080, t, compose.square(soon), 'Square feed post', jpeg)
  }
  await r.emit('06-feed-portrait', 1080, 1350, '', compose.portrait(soon), 'Portrait post; carousel slide 1', jpeg)
  await r.emit('07-story-coming-soon', 1080, 1920, '', compose.story(soon), '9:16 story; type clear of top and bottom overlays', jpeg)
  await r.emit('08-link-preview', 1200, 630, '', compose.preview(soon), '1200 × 630 link or press preview', jpeg)
  await r.emit('09-linkedin-personal-header', 1584, 396, 'paper', compose.linkedin(soon), 'LinkedIn personal background, not a company page', jpeg)
  await r.emit('10-youtube-banner', 2560, 1440, '', compose.youtube(soon), 'YouTube banner; essentials inside the centred 1546 × 423 band', jpeg)

  await r.emit('11-carousel-02-workflow', 1080, 1350, 'paper',
    at(80, 88, lockup(36)) + at(80, 96, '<p class="meta" style="font-size:20px">2 / 3</p>', 'left:auto;right:80px')
    + at(80, 224, '<h1 style="font-size:76px;width:880px">Set it up once, then read one briefing a day</h1>')
    + at(80, 584, `<div style="width:920px">${steps.map(([n, title, body]) => `<div class="rule"></div><div style="display:grid;grid-template-columns:96px 1fr;padding:40px 0"><p class="meta" style="font-size:22px;line-height:44px">${n}</p><div><h2 style="font-size:44px">${title}</h2><p class="sub" style="font-size:24px;margin-top:16px;max-width:720px">${body}</p></div></div>`).join('')}<div class="rule"></div></div>`),
    'Carousel slide 2: how it works', jpeg)

  await r.emit('12-carousel-03-follow', 1080, 1350, '',
    at(80, 88, lockup(36)) + at(80, 96, '<p class="meta" style="font-size:20px">3 / 3</p>', 'left:auto;right:80px')
    + at(80, 400, mark(160, '#fff'))
    + at(80, 640, `<h1 style="font-size:84px;width:900px">${copy.closing}</h1>`)
    + at(80, 1064, `<p class="status" style="font-size:24px">${soon}</p><p class="sub" style="font-size:32px;margin-top:32px;color:var(--fg)">Follow ${copy.handle} for the launch</p><p class="meta" style="font-size:24px;margin-top:24px">${copy.url}</p>`),
    'Carousel slide 3 and standalone teaser', jpeg)

  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ brand: 'Stackduck', campaign: soon, account: copy.handle, website: `https://${copy.url}`, palette, assets: r.assets }, null, 2))
  await r.sheet(contactSheet('Coming soon', `Launch kit for ${copy.handle}`, r.assets), 'kit-preview.png')
  fs.writeFileSync(path.join(out, 'README.md'), `# Stackduck coming-soon social kit

PNG and JPEG exports with editable HTML sources; keep \`assets/\` beside the HTML. Open \`index.html\` to browse. Rebuild with \`node scripts/export-coming-soon-kit.mjs\`.

## Start here

1. Profile picture: \`01-profile-dark-400.png\`
2. X header: \`03-x-header-dark.png\`
3. Pinned post: \`04-pinned-post-dark.png\` with the copy in \`SOCIAL-COPY.md\`
4. Carousel: \`06-feed-portrait\`, \`11-carousel-02-workflow\`, \`12-carousel-03-follow\`

The paper versions are for follow-up posts or a lighter profile. No launch date, pricing or performance claims appear anywhere; the briefing values are labelled example data. Nothing has been posted.

## Files

| File | Size | Use |
| --- | --- | --- |
${r.assets.map(a => `| ${a.name} | ${a.width} × ${a.height} | ${a.usage} |`).join('\n')}
`)
  fs.writeFileSync(path.join(out, 'SOCIAL-COPY.md'), `# Social copy

## Profile

Name: Stackduck · Handle: ${copy.handle} · Site: https://${copy.url}

Bio: One short morning briefing for every app you run: users, errors, revenue and uptime. ${copy.credit}.

## Pinned post (04-pinned-post-dark)

Stackduck watches users, errors, revenue and uptime across every app you run, and sends one short briefing each morning.

No dashboards to build. No thresholds to tune. Coming soon.

https://${copy.url}

## The problem (05-feed-square-paper)

Checking five admin panels every morning to find out nothing changed is a slow way to start the day.

Stackduck reads them for you and tells you which project needs a look.

## How it works (carousel 06 → 11 → 12)

Add a project. Connect what it runs on. Read one briefing a day.

Stackduck learns what normal looks like for each project and only speaks up when something changes.

Follow ${copy.handle} for the launch.

## Teaser (12-carousel-03-follow or 07-story-coming-soon)

${copy.closing}. Coming soon from ${copy.handle}.
`)
} finally {
  await r.close()
}
