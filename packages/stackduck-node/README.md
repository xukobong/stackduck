# @stackduck/track

Send metrics to [Stackduck](https://github.com/xukobong/stackduck) from any backend in one line.

- **One file, zero dependencies.** Uses `fetch` and Web Crypto, so it runs on Node 18+, Bun, Deno, Vercel Functions, and Cloudflare Workers.
- **Batched and signed.** Events are grouped (default: every 2 seconds or 100 events) and signed with HMAC-SHA256 over `${timestamp}.${body}`, exactly as the ingest endpoint verifies.
- **Never throws into your app.** Bad input and failed sends go to `onError` (default: `console.warn`). A 429 or 5xx is retried twice with backoff.

## Setup

In Stackduck, open your project → **Data sources → Generic Webhook**. Copy the ingest URL and the signing secret into your environment:

```sh
STACKDUCK_INGEST_URL=https://api.example.com/v1/ingest/conn_…
STACKDUCK_SIGNING_SECRET=…
```

Until the package is on npm, copy [`index.mjs`](index.mjs) (and [`index.d.ts`](index.d.ts) for types) into your project.

## Use

```js
import { Stackduck } from './stackduck.mjs'

const stackduck = new Stackduck({
  url: process.env.STACKDUCK_INGEST_URL,
  secret: process.env.STACKDUCK_SIGNING_SECRET,
})

stackduck.signup()                   // user_metrics / signups +1
stackduck.revenue(49.99, 'usd')      // revenue_metrics / transaction_volume, with currency
stackduck.error('checkout_failed')   // error_metrics / checkout_failed +1
stackduck.gauge('queue_depth', 12)   // a reading: the latest value wins
stackduck.track('orders', 3)         // custom / orders +3

// Serverless: the function may freeze after it returns, so flush first.
await stackduck.flush()
```

`track(key, value, { type, aggregation, timestamp, metadata })` is the low-level call the helpers use. `type` is one of `user_metrics`, `error_metrics`, `revenue_metrics`, `uptime_metrics`, `custom`. Use `aggregation: 'last'` for snapshots (total users, MRR) so daily charts show the latest reading instead of a sum.

## Options

| Option | Default | |
| --- | --- | --- |
| `url`, `secret` | — | Without both, tracking is disabled and `onError` is told once. |
| `flushIntervalMs` | `2000` | `0` sends each event immediately. |
| `maxBatch` | `100` | Max 500 (the ingest limit). |
| `onError` | `console.warn` | Receives every failure. |
| `disabled` | `false` | Turns every call into a no-op (tests, local dev). |

## Develop

```sh
npm test   # node --test, no install needed
```
