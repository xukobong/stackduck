# Stackduck

![Stackduck](public/logo-wordmark.svg#gh-light-mode-only)
![Stackduck](public/logo-wordmark-dark.svg#gh-dark-mode-only)

**Stop building dashboards. Plug your projects in.**

Stackduck is an open-source monitoring portfolio for developers who run more than one project. Register each project once, connect its data sources, and see health, users, errors, and revenue together instead of maintaining another dashboard for every app.

## What you can do

- **Know which project needs you today.** A daily or weekly “what changed” digest — by email, and on Pro in Slack, Discord, or Telegram — ranks firing alerts, failing sources, unusual drops or spikes, and big week-over-week moves. The same summary sits at the top of the portfolio.
- **Spot trouble without picking thresholds.** Each metric is compared with its own recent history; a collapse in signups or a spike in errors is flagged automatically, and a source that goes quiet is called out.
- **Read the portfolio at a glance.** Every card shows sparklines and week-over-week changes, and projects that need attention sort first.
- **Get alerts where you read them.** Threshold rules deliver to email, Slack, Discord, Telegram, or a webhook, with a test button and a history of what fired, whether it arrived, and when it cleared.
- **Connect sources quickly.** Firebase, Supabase (read-only via a small SQL function), Stripe, Sentry, GitHub Actions, PostHog, Better Stack, and Vercel — suggested from your repo — or send your own metrics with the one-file [`@stackduck/track`](packages/stackduck-node) helper.
- **Share a public status page** for any project, with a 30-day uptime strip and (on Pro) metrics you choose to show.

Connector availability depends on the integration; see the app's connector catalog for current status.

## Stack

- **Frontend:** React, TypeScript, Vite, and Tailwind CSS v4
- **Backend/API:** NestJS with TypeScript — [`backend/`](backend/)
- **Data:** PostgreSQL with the TimescaleDB extension. Metric points are written to a hypertable and rollups use `time_bucket()`
- **Authentication:** NestJS passport strategies (email/password, Google, GitHub) issuing short-lived JWT access tokens plus rotating refresh tokens
- **Connector credentials:** encrypted at the application layer (AES-256-GCM) in Postgres columns
- **Hosting:** Railway, using their TimescaleDB template — Railway's plain Postgres templates ship no extensions
- **Email:** Resend, for alert delivery

Firebase remains in this project only as a **connector** — an integration that lets users monitor *their own* Firebase projects. Stackduck itself is served entirely by the NestJS API; there is no Firebase SDK, config, or Cloud Functions dependency anywhere in the app.

## Self-host in one command

Requirements: Docker with Compose.

```sh
docker compose up -d
```

Open http://localhost:8080 and create an account. This starts TimescaleDB, the API, and the web app; secrets are generated on first start and kept in the `api-data` volume (back it up — losing the encryption key means reconnecting every data source). Email, Telegram, and Google/GitHub sign-in are optional: copy [`deploy/selfhost.env.example`](deploy/selfhost.env.example) to `.env` and fill in what you need. Self-hosted copies have no plan limits.

## Run locally for development

Requirements: Node.js 24.9 or newer (the backend test runner needs it), npm.

```sh
npm ci
```

Copy `.env.example` to `.env` (it points at the API), then start the frontend:

```sh
npm run dev
```

The UI can be explored without the API, but authentication and project data need the NestJS backend running — see below.

### Backend

The NestJS + Postgres/TimescaleDB API lives in `backend/`. It needs a Postgres instance with the TimescaleDB extension:

```sh
docker compose -f backend/docker-compose.yml up -d   # local TimescaleDB (Docker must be running)
cd backend
npm ci
cp .env.example .env                                  # then set CREDENTIALS_ENCRYPTION_KEY + JWT secrets
npm run start:dev                                     # API on http://localhost:3001, see /v1/health
```

`CREDENTIALS_ENCRYPTION_KEY` must be 32 random bytes, base64-encoded:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Without TimescaleDB the API still boots — rollups fall back to `date_trunc()` — but set `REQUIRE_TIMESCALE=true` anywhere real so a plain-Postgres database can't quietly pass as healthy. Full details, including the deploy checklist, are in [backend/README.md](backend/README.md) and [backend/RAILWAY.md](backend/RAILWAY.md).

Run the checks that don't need a database:

```sh
cd backend
npm test               # regression tests; API integration tests need TEST_DATABASE_URL
npm run smoke:unit     # production signature + credential-encryption tests
```

With the database and API running, these exercise the real flows end to end:

```sh
npm run smoke:local    # register → project → webhook connector → signed ingest → metric read-back
npm run smoke:alerts   # alert rule → evaluation → webhook delivery → cooldown blocks a re-fire
npm run smoke:email    # real Resend send (needs RESEND_API_KEY and ALERT_TO)
```

## Build and deploy

From the repository root, verify the frontend with:

```sh
npm run lint
npm test          # component and logic tests (Vitest + Testing Library)
npm run build
npm --prefix backend run build
```

### Deploying the API

The steps for standing up the NestJS API are in [backend/RAILWAY.md](backend/RAILWAY.md): provision the **TimescaleDB** template (not plain Postgres), set the environment variables on the API service, and point a domain at it. Point the frontend at that API with `VITE_API_BASE`.

## Project documentation

- [Step-by-step deployment walkthrough](docs/deployment-walkthrough.md): from an existing Railway TimescaleDB service to a working Vercel frontend, API, OAuth, email, and monitoring
- [Backend API](backend/README.md): the NestJS + PostgreSQL/TimescaleDB service — setup, endpoints, smoke tests
- [Railway deployment](backend/RAILWAY.md): TimescaleDB template, environment variables, OAuth callback setup
- [API contract](docs/archive/API_CONTRACT.md): Cloud Functions endpoints and payloads (historical — predates the pivot)
- [Connector reference](docs/CONNECTORS.md): supported integrations, permissions, and reported metrics
- [Project detail specification](docs/PROJECT_DETAIL_SPEC.md): active project experience
- [Decision log](docs/DECISIONS.md): product and implementation decisions, including the backend pivot
- [Design specifications](docs/): PRD, data model, alerting model, and connector specs
- [Security plan](docs/stackduck-security-plan.md): what has to be owned deliberately now that managed Firebase services are gone
- [Dark mode notes](docs/DARK_MODE.md): theme behavior
- [License](LICENSE)

## Contributing

Stackduck is open source, and contributions are welcome. Read the [contribution guide](CONTRIBUTING.md), [report a bug](https://github.com/xukobong/stackduck/issues/new?template=bug_report.yml), or [request a feature](https://github.com/xukobong/stackduck/issues/new?template=feature_request.yml). Pull requests use the repository checklist. Please do not post credentials or security-sensitive vulnerability details in public issues.

## UI verification

Project details open on Overview, with connector setup, alert rules, and project metadata in separate tabs. Portfolio freshness uses metric sample timestamps. Revenue values use the currency reported by the source; missing currency is identified rather than assumed, and charts do not combine different currencies.

For the browser regression, run the frontend and API against a **disposable test database** first. The script creates a temporary account and projects, ingests signed metrics, and checks desktop/mobile layouts, light/dark themes, keyboard controls, source setup, saved edits, and chart recovery.

```powershell
$env:UI_DISPOSABLE_API = 'true'
$env:UI_BASE = 'http://127.0.0.1:5173'
$env:UI_API_BASE = 'http://127.0.0.1:3001'
$env:UI_SHOTS = 'shots/product-ui'
node scripts/verify-product-ui.mjs
```

The frontend API base must point to that same API. Chrome defaults to its Windows installation path; set `CHROME_PATH` for another installation. Screenshots contain test fixtures, not production data.
