// Coming-soon social kit for @StackduckApp.
// Rebuild with: CHROME_PATH=/path/to/chrome node scripts/export-coming-soon-kit.mjs
import fs from 'node:fs'
import path from 'node:path'
import { root, palette, copy, mark, lockup, prepareAssets, createRenderer, contactSheet, compose } from './kit-lib.mjs'

const out = path.join(root, 'output', 'social-kit-coming-soon')
fs.rmSync(out, { recursive: true, force: true })
prepareAssets(out)
const r = await createRenderer(out)
const soon = 'Coming soon · free during early access'
// Plans after early access. Mirrors PLAN_LIMITS (backend/src/billing/plan.service.ts) and the pricing page.
const plans = [
  { name: 'Free', price: '$0', items: ['Up to 3 projects, every connector', 'Unusual-change detection', 'Alerts by email', 'Weekly email digest', 'Data hourly, 30 days of history'] },
  { name: 'Pro', price: '$8', per: '/ month', items: ['Unlimited projects', 'Alerts in Slack, Discord, Telegram or webhook', 'Daily or weekly digest, email or chat', 'Data every 5 minutes, 1 year of history', 'Public metrics on your status page'] },
]
const planCard = (p, pro) => `<div style="border:1px solid ${pro ? 'var(--fg)' : 'var(--line)'};border-radius:24px;padding:48px;display:flex;flex-direction:column;gap:28px">
<div class="row" style="justify-content:space-between"><h2 style="font-size:36px">${p.name}</h2></div>
<p style="font-size:72px;font-weight:600;letter-spacing:-.04em;line-height:1">${p.price}${p.per ? `<span class="meta" style="font-size:24px;letter-spacing:0;margin-left:12px">${p.per}</span>` : ''}</p>
<div>${p.items.map(i => `<p class="sub" style="font-size:24px;line-height:1.35;padding:12px 0;border-top:1px solid var(--line)">${i}</p>`).join('')}</div></div>`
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

  await r.emit('13-pricing-early-access', 1080, 1350, 'paper',
    at(80, 88, lockup(36)) + at(80, 96, `<p class="meta" style="font-size:20px">${copy.url}</p>`, 'left:auto;right:80px')
    + at(80, 208, '<h1 style="font-size:76px;width:900px">Free during early access</h1><p class="sub" style="font-size:28px;margin-top:24px;width:880px">Every account gets everything in Pro until billing opens. Then it’s Free or Pro</p>')
    + at(80, 472, `<div style="width:920px;display:grid;grid-template-columns:1fr 1fr;gap:24px">${plans.map((p, i) => planCard(p, i === 1)).join('')}</div>`),
    'Pricing post: free during early access, plans after', jpeg)

  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ brand: 'Stackduck', campaign: soon, account: copy.handle, website: `https://${copy.url}`, palette, assets: r.assets }, null, 2))
  await r.sheet(contactSheet('Coming soon', `Launch kit for ${copy.handle}`, r.assets), 'kit-preview.png')
  fs.writeFileSync(path.join(out, 'README.md'), `# Stackduck coming-soon social kit

PNG and JPEG exports with editable HTML sources; keep \`assets/\` beside the HTML. Open \`index.html\` to browse. Rebuild with \`node scripts/export-coming-soon-kit.mjs\`.

## Start here

1. Profile picture: \`01-profile-dark-400.png\`
2. X header: \`03-x-header-dark.png\`
3. Pinned post: \`04-pinned-post-dark.png\` with the copy in \`SOCIAL-COPY.md\`
4. Carousel: \`06-feed-portrait\`, \`11-carousel-02-workflow\`, \`12-carousel-03-follow\`

The paper versions are for follow-up posts or a lighter profile. No launch date or performance claims appear anywhere, and the briefing values are labelled example data. The only pricing is the early-access offer and the plans that follow it (\`13-pricing-early-access\`), which match the pricing page; update both together if the limits change. Nothing has been posted.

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

No dashboards to build. No thresholds to tune. Coming soon, and free during early access.

https://${copy.url}

## The problem (05-feed-square-paper)

Checking five admin panels every morning to find out nothing changed is a slow way to start the day.

Stackduck reads them for you and tells you which project needs a look.

## How it works (carousel 06 → 11 → 12)

Add a project. Connect what it runs on. Read one briefing a day.

Stackduck learns what normal looks like for each project and only speaks up when something changes.

Follow ${copy.handle} for the launch.

## Teaser (12-carousel-03-follow or 07-story-coming-soon)

${copy.closing}. Coming soon from ${copy.handle}, free during early access.

## Pricing (13-pricing-early-access)

Stackduck is free during early access. Every account gets everything in Pro until billing opens.

After that:
Free: up to 3 projects, every connector, unusual-change detection, email alerts, a weekly digest.
Pro, $8 a month or $80 a year: unlimited projects, alerts and digests in Slack, Discord, Telegram or webhook, data every 5 minutes, a year of history.

https://${copy.url}/pricing
`)
} finally {
  await r.close()
}
