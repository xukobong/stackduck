# DECISIONS.md — Stackduck Phase 1 working log

Per instructions: reasonable calls on PRD open items are logged here and we keep
moving. Full-stop questions (contradictions / expensive-to-reverse) go to the user.

## D1 — ConnectorInstance.type adds "stripe" (2026-09-20)
Data Model enum omits "stripe" but Stripe spec + PRD FR7 treat Stripe as v1.
Decision: `ConnectorType = "firebase" | "generic-webhook" | "supabase" | "stripe"`.
Cheap now, expensive later (rules + queries depend on it).

## D2 — MetricBucket doc ID includes key (2026-09-20)
Project doc says `projectId_metricType_date`; Data Model says `projectId_metricType_key_date`.
Decision: Data Model wins (`..._key_date`) — without key, one metricType with
multiple keys (signups + total_users) would collide.

## D3 — NormalizedEvent shape = Data Model (camelCase + connectorId/key) (2026-09-20)
Project doc uses snake_case without connectorId/key. Decision: Data Model wins;
it is the newer, storage-aligned shape.

## D4 — Credentials live in Secret Manager, Firestore holds only credentialsRef (2026-09-20)
PRD open item. Decision: Google Secret Manager (`projects/…/secrets/proxibay-{connectorId}/versions/latest`),
`credentialsRef` = secret resource name. Rationale: rotation + IAM without touching
Firestore; Functions config env would leak across instances. Firebase connector SA JSON
and webhook signing secrets both go here. Reversible cost: medium — ref format is
just a string, so migration path stays open.

## D5 — Webhook rate limit: 60 req/min per connectorId, 500-event batch cap (2026-09-20)
Spec leaves ceiling tbd. Decision: 60/min per connector + max 500 events per POST,
429 + `Retry-After` on exceed, signature failures logged and counted on connector
status. Tune after dogfood data.

## D6 — Retention: raw points 30 days, daily aggregates forever (2026-09-20)
Spec open item. Decision: scheduled cleanup trims `points` older than 30d;
`dailyAggregate` kept forever. Keeps dashboard reads bounded, preserves history.
Revisit if charts need longer intraday zoom.

## D7 — Poll cadence: Firebase every 30 min default (2026-09-20)
Spec range 15–60 min. Decision: 30 min default, per-connector override later.
Balances freshness vs Functions cost at ~15-project dogfood scale.

## D8 — Deletion with active connectors: soft-archive + disable ingest (2026-09-20)
PRD open item (block vs soft-archive). Decision: `deleteProject` sets
`status: "archived"`, flips connectors to error/disabled, ingest returns 410 Gone.
Hard delete only via explicit second confirm later. Rationale: push URLs may still
be live in dev backends — silent data loss is worse than a retained archived row.

## D9 — Connectors strictly 1:1 with projects in v1 (2026-09-20)
One Stripe account spanning apps is real but rare at dogfood scale.
Decision: 1:1; multi-project sharing deferred. Each instance has own secret/URL.

## D10 — "No connector" renders as neutral gray, distinct from healthy green (2026-09-20)
Home spec folds no-connector into green (deliberate but flagged confusing).
Decision: keep spec's priority chain, but render "no connector, no alert" as gray
(not green) so healthy-monitored vs not-monitored are distinguishable.
Status helper in src/types.ts preserves the chain; UI maps the final else into
green-if-any-connector / gray-if-none. Cheap to revert if dogfood disagrees.

## D11 — Tailwind v4 (@theme) + Recharts for charts (2026-09-20)
DESIGN.md ships v4 `@theme` tokens; chart lib was "Recharts / Tremor (tbd)" in
project doc. Decision: Tailwind v4 + Recharts. Fits existing tokens verbatim.

## D12 — Region europe-west1, single-owner Auth, no self-signup UI (2026-09-20)
Region: founder locale default; data residency cheap to change pre-launch.
Auth: email/password, accounts created in console; client has sign-in only.

## D13 — Single Express `api` function + emulator fallbacks (2026-09-20)
One v2 `onRequest` Express app (not one function per endpoint) to keep cold starts
at 1. Secret Manager has a Firestore (`_secrets/…`) fallback on the emulator where
Secret Manager doesn't exist; `credentialsRef` stays opaque either way. Rate limiting
is an in-memory per-instance minute counter — best-effort at dogfood scale; move to
a shared store if instances scale past 1.

## D14 — Direct-Firestore fallback in the client (2026-09-20)`src/lib/store.ts` mirrors the API's project/metric reads + project create/update/
archive with direct Firestore calls (all permitted by the rules + contract, which
already allows direct bucket reads). Pages try the Functions API first and fall back
automatically, so the app stays usable where only Auth+Firestore are deployed
(demo) or the API is down. Connector attach/healthcheck/rotate stay API-only —
they need server-side secrets and surface a clear error offline.

## D15 — Self-signup enabled, consent recorded in users/{uid} (2026-09-20)
Reverses D12's no-signup stance per request. Email signup + Google/GitHub OAuth
(popup on desktop, redirect ≤640px). Consent checkbox gates signup only, including
social (buttons disabled until checked); consent persisted as
`users/{uid} {email, consentAt}` (owner-only rules) for email signups and
first-time social signups (`isNewUser`, incl. redirect returns). /privacy + /terms
are placeholders marked for replacement.

## D16 — Consent gate is consent-state based, not signup-path based (2026-09-20)
Caught by real usage: the founder's GitHub login (via the Sign in tab) created a
user with no consent record — new social users entering outside the signup tab
bypassed the checkbox. Fix: after every login the client checks `users/{uid}`
for `consentAt`; missing record holds the user on a "One more step" interstitial
(agree + continue, or sign out) instead of entering the app. Self-healing for
pre-existing accounts too. Headless-browser GitHub popup tests proved unreliable
(popup self-closes in automation); the integration was verified by the founder's
real GitHub login instead.

## D17 — Landing page + two CSS-system fixes (2026-09-20)
Public `/` landing (nav, hero, one dark card, 3 blurbs, footer); portfolio moved
to `/portfolio`, app chrome hidden on `/`. Two real bugs found via screenshot:
(1) DESIGN.md `--spacing-<n>` tokens in Tailwind v4 `@theme` hijack the numeric
spacing scale (`h-8`→8px etc.) — tokens now live as plain `:root` vars, `@theme`
documents why; (2) unlayered component classes beat Tailwind utilities, so
overrides like `bg-paper-white` on `.badge` lost — primitives moved into
`@layer components`. Neutral badges also vanish on the ash page, so landing
labels use white badges.

## D18 — Product-site milestone: logo, legal, pages, polish system (2026-09-20)
Logo: connected-nodes mark (navy tile, 2 white + 1 coral node), Inter 600
wordmark lockup + icon-only + favicon.svg. Legal pages are real standard-form
content (Firebase Auth/Firestore, secret-manager credential handling, no
ads/selling, liability) — template, needs lawyer review before real signups.
New: About (founder note), Learn (quickstart + connectors + FAQ), Pricing
("free for now"), styled 404 + catch-all route. Polish: 150–200ms transitions
on all primitives, card lift, skeleton shimmer, modal pop/fade, focus-visible
rings, styled error+retry states, responsive display-type steps (64px desktop /
40px mobile), reduced-motion guard.

## D19 — Shared site chrome + NodeDots credit (2026-09-20)
`SiteNav`/`SiteFooter` replace per-page duplication (which had caused double
headers on About/Learn/Pricing); app chrome + wrapper stay off all marketing
paths via a shared path list (also fixes nested `<main>` landmarks). Founder
note signed NodeDots. Footer carries a "Developed by NodeDots" modal (story +
how-it-works links, no external URLs). Legal pages + 404 share the footer.

## D21 — OAuth repo/project importing (2026-09-20, scope fix amended later)
GitHub `repo` scope rides along at sign-in (proven working); Google's restricted
`cloudplatform.read-only` is requested LAZILY at import time only — requesting it
at login hard-breaks all Google sign-ins with `invalid_scope` (caught live).
A friendly verification-pending message covers rejections at import. Tokens: POST
/v1/integrations/:provider/token → Secret Manager + ref in users/{uid}.oauth;
client falls back to tab-scoped sessionStorage until the backend is deployed —
raw tokens never touch Firestore. Popup desktop / redirect ≤640px; import
reauth LINKS (never silently switches identity); picker auto-opens only for
genuinely new connections (no every-login nag); stale/revoked tokens get one
401-triggered re-auth. True webhook-driven repo sync deferred to Phase 2.

## D22 — GCP project link lives in notes, not a new field (2026-09-20)
The v1 Project model has repoUrl (used for GitHub) but no structured slot for a
GCP project ID. Per the stop-and-ask rule on schema changes, imports write
"Imported from GCP project ‹id›." into notes — visible, searchable, trivially
migratable to a real field later. No contradiction with the spec, no migration risk.

## D25 — Open-source site: MIT, feedback inbox, no header dropdown (2026-09-20)
MIT LICENSE (Saviour Ukobong/nodedots) + README referencing it. Feedback is a
public append-only `feedback` collection (shape-validated rules, console-reviewed;
spam risk accepted at this scale over an auth wall that would kill drive-by
reports). Header keeps About/Docs/Pricing flat — Support/Feedback/Changelog/
License live in the footer, so no Resources dropdown was needed.

## D27 — Kelviq billing, sandbox-only (2026-09-22)
Pro monthly/yearly flat per account ($9.99 → $107.89 computed, not hardcoded);
per-seat billing deferred to Teams/Enterprise (footer-copy only, no code). Plan identifiers stay server-side —
client sends tier/period, server maps via env (empty = 409 not-published, so
Pricing degrades to Coming-soon). customerId is always the verified UID.
Portal auto-provisions the Kelviq customer-with-email on first 400 and never
bare-500s. Webhook dedupe is an in-memory set (single instance; Redis before
scaling). No license wiring (no license-key plans), no free-plan enrolment (no
free plan published), no enforcement gates yet — all flagged as follow-ups.
Keys live in functions/.env.local (gitignored) → Functions env at deploy.

## D26 — shadcn + Rare UI adoption, re-themed (2026-09-20)
`components.json` + `@` alias + `cn()` wired for Tailwind v4 (no tailwind.config;
theme stays in `@theme`). Installed only the three mapped components (nothing
speculative): folder-component (new `proxibay` theme: paper body, navy flap,
warm-stone strokes + `accent` flap-dot carrying the home-status color),
fluid-orb (coral, 104px, ambient beside the hero snippet), duration-picker
(re-skinned to navy/slate/paper via direct edits; fixed its React-18 ref typing
and added missing flubber types). Alert rules get a minimal save/list/mute/
delete UI on the detail page (`projects/{id}/alertRules`, owner rules) with an
honest "evaluation ships later" note — the picker needed a real form, and a

## D21 — Theme switcher: Light/Dark/System, dark tokens derived from the feature card (2026-09-22)
Dark theme derived from the one deliberately-dark component DESIGN.md already
had (the Inkwell Navy feature card): page drops to Midnight Navy #0d1122,
cards take Inkwell Navy #151b31, modals/menus a Raised Navy #222b4b, and the
feature card bumps to Raised Navy so it stays distinct from the now-darker
page. Text is Paper White at 100/70/55% (the card's existing opacity pattern);
coral/mint/butter unchanged (5.5–13:1 on navy); slate idle-status dot
brightened; primary buttons invert (paper fill, navy text) because a navy
button would vanish on navy cards. Full token table + contrast checks in
DARK_MODE.md. Mechanism: fixed palette tokens stay put; a semantic tier
(`--color-canvas/surface/elevated/inset/feature/ink*/line*/primary/ring/…`)
flips under `html[data-theme="dark"]`; `@custom-variant dark` is
attribute-driven so `dark:` never fires from the OS alone. Choice persists in
localStorage `proxibay-theme` (UI pref, not app data); default is Light —
never System — with an inline index.html script applying it pre-paint;
`system` follows a live prefers-color-scheme listener. Every page/component
swept from palette utilities to semantic ones; butter/mint/coral surfaces keep
navy text in both themes by pinning `text-inkwell-navy` there explicitly.

dead-end demo widget would have been worse. CREDITS.md + Docs acknowledgment
per the MIT attribution ask. `/license` route
collides with the root LICENSE file only under vite-dev on case-insensitive
filesystems; production builds don't ship it, verified via preview.

## D23 — Stripe: amounts in major units, no mrr key, refunds deferred (2026-09-20)
Per-event values stored in major currency units (2500¢ → 25) with currency +
charge/payout id in metadata. Nightly job emits `revenue_30d` + `failed_24h`
gauges instead of the spec's approximate `mrr` — real MRR needs subscription
logic; a mislabeled number is worse than a missing one. Push owns per-event keys
so the two streams never double-count. Refunds/disputes acknowledged-ignored
until handling is designed. Webhook secret optional at connect (poll-only mode).

## D24 — Supabase: user_metrics only, active window 30d, anon rejected inline (2026-09-20)
Error logs need a Supabase management token the service_role key can't mint, so
the connector claims only `user_metrics` (spec's "don't assume" rule honored by
construction). `active_users` uses a stable 30d `last_sign_in_at` window rather
than the poll interval, so the gauge means the same thing every poll. The anon
key fails the admin lookup by design — the health check names that mistake
explicitly instead of a generic 401. Push upgrade (DB webhooks) deferred.

## D20 — Connection guide page + credential links in situ (2026-09-20)
New public `/learn/connect`: Firebase service-account key walkthrough (console
path, read-only lockdown to Firebase Authentication Admin + Logs Viewer, key
hygiene), webhook signing walkthrough (generate, Node + curl snippets, pending
→connected, limits), troubleshooting cards. Linked everywhere credentials are
asked: Add-flow step 1 + step 2 + both setup sheets, detail Live-data header +
both attach sheets, Learn connector cards (anchored #firebase/#webhook).

## D21 — Guided UX pass: layout v2, plain language, onboarding, toasts
Detail page rebuilt to PROJECT_DETAIL_SPEC.md v2 (inline-editable name, "..."
menu with typed-confirm hard delete, connector cards, hero stats, 24h/7d/30d,
sentence-form alert rules + empty feed shell, human Recent). Hard delete is
owner-scoped client-side batched deletes (rules updated + deployed); orphaned
Secret Manager credentials accepted as a v1 caveat. All user-facing enums go
through src/lib/format.ts; error codes map to sentences (code in parens).
First-run checklist shows until project+connector+metric or dismissal (per-uid
localStorage). Connect toasts fire on attach + on arrival from the Add flow via
session flag. "Dashboard" now means Portfolio only; user-facing "alert", code
"rule". No model changes. String audit saved as PLAIN_LANGUAGE_AUDIT.md.

## D22 — Mobile pass: header cluster fix + touch hit areas
Authed header action cluster overflowed 375px viewports by 41px; fixed with
tighter mobile padding and hiding the GitHub icon below sm (still in footer +
desktop header). Inline text links (nav/footer) gained vertical padding for
touch. Pricing table scrolls inside its card by design; everything else fits
with zero page-level overflow, verified by measurement on all primary views.

---

**Numbering note (2026-09-25):** D21 and D22 were each reused for two unrelated
entries (theme switcher / guided UX pass, and mobile pass / GCP notes), and
D20/D23/D24/D25/D26/D27 appear out of order. The duplicates are left as-is rather
than renumbered — renumbering would invalidate cross-references already scattered
through the docs — so new entries continue from **D28**, and old labels should be
read as "the D21 about X" rather than a unique key.

## D28 — Backend pivot: NestJS + PostgreSQL/TimescaleDB, frontend unchanged (2026-09-25)

Firestore + Firebase Auth + Cloud Functions are replaced by a self-managed NestJS
API (`backend/`) over PostgreSQL with the TimescaleDB extension. The React
frontend is untouched apart from its data-fetching layer, which moves from
Firebase SDK calls to REST (Phase 3). Built and typechecked as Phase 1; nothing is
cut over yet — Firebase stays live so behaviour can be compared before the old
project is retired. Rationale: Firebase's managed auth, rules, and bucketing
economics were paid for in lock-in (no SQL, no time-series functions, per-document
write amplification), and the queries this product wants are analytical, not
document-shaped. Reversible cost: high at the data layer, low at the UI layer —
which is exactly why the frontend boundary was chosen as the cutover seam.
Supersedes D13 (single Express function) and D14 (client-side direct-Firestore
fallback) **at cutover**, not before.

## D29 — Connector credentials: encrypted Postgres columns, not Secret Manager (2026-09-25)

Supersedes D4. Connector secrets (service-account JSON, API keys, OAuth tokens,
webhook signing secrets) live in a `credentials_enc` column on `connectors`,
encrypted with AES-256-GCM at the application layer
(`v1:<iv>:<tag>:<ciphertext>`, 32-byte key from `CREDENTIALS_ENCRYPTION_KEY`).
Rationale: the point of the pivot was dropping a GCP dependency, so keeping Secret
Manager standalone would have preserved the tie-in the pivot was meant to remove,
and `pgcrypto` keeps the key inside the database it protects. Trade-off accepted:
key rotation becomes ours to implement (no versioned secrets), and a lost key
means every connector must be reconnected — documented rather than discovered.
Controllers strip `credentialsEnc`/`previousCredentialsEnc` from every response, so
secrets cannot leak through the API surface.

## D30 — MetricPoint hypertable replaces hand-bucketed daily documents (2026-09-25)

Supersedes D2 and the trim half of D6. Individual data points
(`project_id, connector_id, metric_type, key, value, timestamp, metadata`) are
written to a TimescaleDB hypertable, and rollups are computed on read with
`time_bucket()`. This deletes three Firestore-era workarounds outright: the
`projectId_metricType_key_date` document-ID scheme (D2), the 5,000-point
per-bucket cap, and the read-append-recompute-write transaction per incoming
point. Retention becomes `add_retention_policy` (30 days of raw points) instead of
a scheduled cleanup job. Deliberately a strict improvement, not a port: the manual
bucketing existed only because Firestore has no time-series functions. Fallback:
without TimescaleDB the API still boots — `time_bucket` becomes `date_trunc` and
the hypertable stays a plain indexed table. `REQUIRE_TIMESCALE=true` turns that
degradation into a hard failure and is set in staging/production so a wrong
database cannot silently look healthy.

## D31 — Auth: passport-local + Google/GitHub OAuth + JWT access/refresh (2026-09-25)

Replaces Firebase Auth. Email/password is bcrypt (cost 12). Google requests
`profile`/`email`; GitHub requests `repo` plus `read:user`/`user:email` for repo
import. Sessions are a 15-minute JWT access token plus a 30-day opaque refresh
token stored **hashed** (SHA-256) and rotated on every use, so a database dump
yields no usable tokens. The existing signup/consent-checkbox flow is preserved —
consent is required on register and on first-time OAuth, and recorded as
`consentAcceptedAt` — amending D15/D16's mechanism while keeping their intent.
`ownerId` is derived from the JWT subject and never trusted from a request body,
the same rule as the Firebase-token era.

## D32 — Hosting: Railway, TimescaleDB marketplace template (2026-09-25)

Railway's own documentation states their Postgres templates do not ship extensions
and points at the template marketplace for Timescale — so the **TimescaleDB
template** is required, and plain Postgres is not an acceptable substitute because
D30 depends on the extension. All configuration lives in Railway environment
variables (database URL, JWT signing secrets, `CREDENTIALS_ENCRYPTION_KEY`, Resend
key, OAuth client secrets); nothing is committed — `backend/.env` is gitignored
while `backend/.env.example` stays tracked as the schema of record. Setup steps,
the `.env` key list, and the `pg_available_extensions` verification query are in
`backend/RAILWAY.md`; `backend/railway.json` holds the build/start commands and
`/v1/health` healthcheck.

## D33 — Alert email delivery via Resend (2026-09-25)

The log-only email placeholder is replaced with real delivery through Resend
(`RESEND_API_KEY` + `ALERT_FROM_EMAIL`, per Alerting Model §5). Delivery failures
throw, so a rule is never recorded as fired when nothing was sent. With no key
configured the service logs `EMAIL (unsent — no RESEND_API_KEY)` rather than
silently pretending to notify — local development must not be indistinguishable
from a delivered alert. Webhook delivery is unchanged. Email stays the channel with
the least operational overhead at solo-maintainer scale; native Slack/Discord
integrations remain deferred.

## D34 — Migration: secrets cannot transfer, so reconnecting is an explicit step (2026-09-25)

The Phase 2 Firestore → Postgres script migrates projects, connectors, alert rules,
and metric buckets, but **cannot** migrate credentials: the D4-era ciphertext lives
in Secret Manager and cannot be decrypted or re-encrypted without the original IAM.
Rather than let users discover silently broken connectors, migrated rows land in
`error` carrying a `Migrated from Firestore …` marker, and the UI shows a one-time
"Reconnect your project" prompt — neutral styling, per-connector guidance, and a
Reconnect action that opens that connector's original setup form. The copy reads as
an expected migration step rather than a fault. Owner identity is re-linked through
a `firestore_owner_uid` note, and metric buckets are flattened back into individual
points (D30) instead of being carried across as documents. Secrets are never
fabricated to fill the gap.

## D35 — Portfolio Home: per-card removal behind typed confirmation (2026-09-25)

Amends the Portfolio Home spec §5 ("no inline actions on the card itself").
Removal lives on the card because deleting an imported project previously required
opening it first, which is a poor fit for cleaning up a bulk import; every other
action stays on the detail page. Confirmation requires typing the exact project
name (the same deliberate step as the detail page's delete), the dialog offers
Archive as the reversible alternative, and the copy states plainly that connectors,
metrics history, and alert rules go with it. Deletion logic was extracted to
`deleteProjectData()` in `src/lib/store.ts` so the card and the detail page cannot
drift apart. The card was restructured (link moved onto the project name with a
stretched overlay) because the previous whole-card anchor would have nested a
button inside a link. Open item: the data model has no `imported` flag — GitHub
imports set `repoUrl` and GCP imports write to `notes`, but ordinary projects can
too, so removal is offered on **every** card rather than gated on a fragile
heuristic. Scoping it to imports only would need a real marker.

## D36 — Manual job triggers, gated by JOBS_TRIGGER_SECRET (2026-09-25)

`POST /v1/internal/jobs/{evaluate-alerts,poll-providers,reconcile-stripe}` run the
scheduled work on demand. Rationale: "the alert fires" and "cooldown blocks the
re-fire" cannot be asserted honestly by waiting on two 5-minute crons, and those
are exactly the behaviours worth proving before cutover. The routes 404 when
`JOBS_TRIGGER_SECRET` is unset (constant-time comparison on the request header), so
production is unaffected by their existence and no separate environment is needed
to keep them off the public surface.





## D37 — "What changed" digest + trends computed from the metric's own history (2026-11-30)

The product's habit loop is a digest that answers "which project needs me
today?", not another dashboard to remember to open. `backend/src/insights/`
holds pure functions (`trends.ts`, `digest.ts`, `schedule.ts`) plus thin
services, so the card sparklines, the in-app "What changed" panel, and the
email all read the same numbers. Choices:
- **One value per UTC day.** Counters use the day's sum, snapshots (total
  users, availability) the day's last reading — summing snapshots is meaningless.
- **Unusual changes need no thresholds.** The last complete day (counters) or
  latest reading (snapshots) is compared with the median of up to 21 prior
  days using a MAD-based robust z-score (≥3.5), and must also move ≥30% and
  ≥3 in absolute terms, and differ from the last three readings — so noise,
  tiny numbers, and a level shift that already happened don't keep alerting.
  A counter that reported ≥80% of days then went quiet for two days is "silent".
- **Polarity is inferred** (errors/failures up = bad; users/revenue down = bad).
- **Delivery:** hourly sweep sends at each user's local `digestHour` in their
  `timeZone`; weekly on Mondays. Default stays weekly (it replaces the existing
  "Weekly digest" toggle, whose opt-out is honoured as `off`). A 20h/6d guard
  makes the sweep idempotent across DST. Unsent email is a failure, never
  recorded as sent (D33 rule, now in a shared `MailerService`).

## D38 — Alert history + Slack/Discord/Telegram delivery (2026-11-30)

Supersedes the PRD non-goal "no native Slack/Discord alerts": for indie
developers chat is where alerts actually get read, and making them stand up a
relay behind the generic webhook was the user's problem, not ours.
- **Slack and Discord** use incoming-webhook URLs, validated by host and path
  shape and still posted through `postWebhook` (public-IP check + IP pinning).
  Discord sends with `allowed_mentions: { parse: [] }` so alert text can never
  ping @everyone. URLs are masked in the rule list.
- **Telegram** goes through the deployment's own bot (`TELEGRAM_BOT_TOKEN`,
  `TELEGRAM_BOT_USERNAME`); users give only a chat ID, so no user ever stores a
  bot token with us. Without a token the channel is hidden and refused.
- **`alert_firings`** records every notification attempt: value, channel,
  delivered or the error, and `resolved_at` when the breach clears. Repeated
  failures for one open breach update a single row (`attempts`), so a dead
  hook doesn't add a row every five minutes. History writes are best-effort —
  they can never stop an alert from being evaluated or sent.
- **Send a test** before saving, so a mistyped destination is found now rather
  than during an incident. Server validation messages now reach the form.

## D39 — Faster first data: tracking helper, suggested sources, read-only Supabase (2026-11-30)

- **`packages/stackduck-node` (`@stackduck/track`)**: one zero-dependency file
  (fetch + Web Crypto) that batches, signs, retries 429/5xx twice, and never
  throws into the host app. Not yet published to npm; docs say to copy the
  file until it is. The in-app snippet now uses it.
- **Fixed the documented curl recipe.** `openssl dgst` prints
  `SHA2-256(stdin)= <hex>`, so the old command always sent a bad signature.
- **Fixed: one bad request disabled a webhook connector for good.** The
  guard flipped status to `error` on any signature mismatch and then refused
  everything with `connector_disabled`; nothing ever reset it. The ingest URL
  is not secret, so anyone who saw it could switch a project's monitoring off.
  Now a bad signature is rejected, audited, and noted in `last_error`; only an
  archived project disables ingest (D8), and a verified event marks the
  connector healthy again.
- **Suggested sources** come from repo root files, package.json dependencies,
  workflows (GitHub API, user token when present, cached 1h), stack tags, and
  the live URL. Suggestions are a convenience: any failure yields none.
- **Supabase least privilege (recommended)**: the user runs a SECURITY DEFINER
  `stackduck_user_stats(token, since)` that returns three counts and checks the
  SHA-256 of a browser-generated token baked into its body. We store only the
  public anon key and that token. Also removes the 50k-user paging cap of the
  admin-API path. The service_role mode remains as an explicit choice.

## D40 — Pro that's worth paying for; public status pages as the growth loop (2026-11-30)

Free and Pro were identical apart from "priority support". `PLAN_LIMITS`
(backend/src/billing/plan.service.ts) is now the single source the API, jobs,
and pricing page read:

| | Free | Pro |
| --- | --- | --- |
| Poll cadence | 30 min | 5 min |
| History | 90 days | 1 year |
| Digest in Slack/Discord/Telegram | — | ✓ |
| Public page metrics, hide badge | — | ✓ |

- **Nothing is taken away yet.** Pro applies to everyone until
  `BILLING_ENFORCED=true` with billing configured; self-hosted copies never
  have limits. (Billing moved from Kelviq to Bachs in D43.)
- **History beyond raw retention.** Raw points still expire at 30 days (D30);
  an hourly job folds them into `metric_daily` (sum/last/min/max/count per
  UTC day), which charts read past 30 days. Previously the 90-day option asked
  for data that retention had already dropped.
- **Polling** runs every 5 minutes and polls each connector once its owner's
  cadence has elapsed. The stored 30-minute default became null ("follow the
  plan"); an explicit per-connector value can only slow polling down.
- **Public status pages are free** (`/s/:slug`, random suffix, rotates when
  turned off and on). They show state, a 30-day uptime strip, and — on Pro —
  owner-chosen metrics (counters as 7-day totals). No connector, alert, or owner
  details. The "Made with Stackduck" badge is on by default for everyone; hiding
  it is a Pro opt-in, so the growth loop works during early access too.

## D41 — One-command self-hosting; repository cleanup (2026-11-30)

- **`docker compose up -d`** at the repo root runs TimescaleDB, the API, and an
  nginx-served web build. The API entrypoint generates `JWT_ACCESS_SECRET` and
  `CREDENTIALS_ENCRYPTION_KEY` on first start (kept in the `api-data` volume,
  values set in the environment always win), runs migrations, then starts.
  Verified end to end on TimescaleDB: hypertable conversion, all migrations,
  signed ingest, digest, and the browser app.
- **Fixed: blank OAuth settings crashed the API.** Strategies used
  `config.get(...) ?? 'unset'`, which doesn't catch the empty strings that
  `backend/.env.example` ships, so following the README crashed on boot with
  "OAuth2Strategy requires a clientID option"; a blank `JWT_OAUTH_STATE_SECRET`
  also disabled OAuth sign-in. Fallbacks now use `||`.
- **Removed six committed Chrome profiles** (`shots/cprofile1`–`4`, `shots/profile1`, `shots/profiles/`
  — cookies, saved logins, history) and ignored them going forward. They remain
  in git history; rewriting history is the owner's call, and any real session
  used in those browsers should be signed out/rotated regardless.
- Archived the Firebase-era `API_CONTRACT.md` under `docs/archive/`, removed
  `pipeline.done`, renamed Proxibay → Stackduck in the specs, and corrected the
  documented Node requirement (24.9+, as both package.json files already say).

## D42 — A smaller Free tier, gated on project count (2026-12-09)

Free gave away the thing Stackduck sells: unlimited projects, every alert
channel, and daily digests. Someone running eight side projects had no reason
to pay, and every free project was polled forever. `PLAN_LIMITS` now reads:

| | Free | Pro |
| --- | --- | --- |
| Projects (active or paused) | 3 | Unlimited |
| Alerts | Email | Email, Slack, Discord, Telegram, webhook |
| Poll cadence | Hourly | 5 min |
| History | 30 days | 1 year |
| Digest | Weekly email | Daily or weekly, email or chat |

Unchanged on Free: every connector, unusual-change detection, and the public
status page with its badge.

- **Enforced where it costs or matters**: creating or un-archiving a project
  past the count is a 403 `plan_limit`; alert rules and test sends refuse
  channels outside the plan; the poller only polls the owner's oldest three
  projects; a daily digest preference is sent weekly.
- **Downgrades lose nothing.** Extra projects stay visible (marked "Not
  refreshing on Free") and resume on upgrade. A saved Slack/Discord/Telegram/
  webhook rule keeps firing, but to the owner's account email, so a downgrade
  never silences an alert.
- Still inert until `BILLING_ENFORCED=true`; self-hosted copies stay unlimited.

## D43 — Bachs for payments, access from webhooks (2026-12-23)

Kelviq is replaced by Bachs (`@bachs/sdk`). Checkout, the customer portal and
webhooks all go through Bachs; the Kelviq SDK and its variables are gone.

- **Products, not plans.** One recurring Bachs product per cadence:
  `BACHS_PRO_MONTHLY` and `BACHS_PRO_YEARLY`. A cadence whose product id is
  unset is not offered. Product ids never reach the public catalog.
- **Access comes from webhooks only.** Bachs has no entitlement lookup, so
  `customer.subscription.*` events are saved to `billing_subscriptions`, and
  Pro is on while a subscription is `trialing`, `active` or `past_due`. The
  `success_url` redirect grants nothing; the success page waits for the plan
  to change.
- **Webhooks are idempotent and ordered.** The event id goes into
  `billing_events` in the same transaction as the subscription row, so a
  failure rolls back both and Bachs retries. A row only changes for an event
  newer than the one it was last saved from. Bad signatures get 400, anything
  else that fails a 5xx.
- **Who paid.** Checkout puts our user id in `metadata.user_id`; the webhook
  matches on that, then on the saved `users.bachs_customer_id`, then on the
  customer's email. Unmatched events are recorded, logged and answered 200.
- **One subscription at a time.** Checkout answers 409 when the user already
  has Pro; changes and cancelling happen in the Bachs portal.
- Still inert until `BILLING_ENFORCED=true`; self-hosted copies stay unlimited.
