/**
 * Stackduck tracking client — send metrics from your backend in one line.
 *
 *   import { Stackduck } from '@stackduck/track'
 *   const stackduck = new Stackduck({ url: process.env.STACKDUCK_INGEST_URL, secret: process.env.STACKDUCK_SECRET })
 *   stackduck.signup()                       // a new user
 *   stackduck.revenue(49, 'usd')             // money in
 *   stackduck.error('checkout_failed')       // something broke
 *   stackduck.gauge('queue_depth', 12)       // a reading, not a count
 *   await stackduck.flush()                  // in serverless handlers, before returning
 *
 * Zero dependencies. Uses fetch + Web Crypto, so it runs on Node 18+, Bun,
 * Deno, Vercel Functions, and Cloudflare Workers. Events are batched and
 * signed (HMAC-SHA256 over `${timestamp}.${body}`), and tracking calls never
 * throw — monitoring must not take your app down.
 */

const METRIC_TYPES = new Set(['user_metrics', 'error_metrics', 'revenue_metrics', 'uptime_metrics', 'custom'])
const MAX_BATCH = 500
const encoder = new TextEncoder()

function toHex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Signs `${timestamp}.${body}` exactly like the Stackduck ingest guard verifies it. */
export async function sign(secret, timestamp, body) {
  const key = await globalThis.crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toHex(await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${body}`)))
}

export class Stackduck {
  /**
   * @param {object} options
   * @param {string} options.url      Ingest URL from the Generic Webhook connector.
   * @param {string} options.secret   Signing secret from the same screen.
   * @param {number} [options.flushIntervalMs=2000] Batch window. 0 sends every event immediately.
   * @param {number} [options.maxBatch=100]
   * @param {(err: Error) => void} [options.onError] Called when a send fails. Defaults to console.warn.
   * @param {boolean} [options.disabled] Turn tracking into a no-op (e.g. in tests).
   */
  constructor(options = {}) {
    this.url = options.url ?? ''
    this.secret = options.secret ?? ''
    this.flushIntervalMs = options.flushIntervalMs ?? 2000
    this.maxBatch = Math.min(options.maxBatch ?? 100, MAX_BATCH)
    this.onError = options.onError ?? ((err) => console.warn(`[stackduck] ${err.message}`))
    this.disabled = Boolean(options.disabled) || !this.url || !this.secret
    this.queue = []
    this.timer = null
    this.inflight = new Set()
    if (!options.disabled && (!this.url || !this.secret)) {
      this.onError(new Error('Missing url or secret — tracking is disabled. Copy both from your project’s Generic Webhook source.'))
    }
  }

  /**
   * Low-level: record any metric.
   * @param {string} key  e.g. 'signups', 'orders', 'queue_depth'
   * @param {number} [value=1]
   * @param {{ type?: string, aggregation?: 'sum'|'last', timestamp?: Date|string, metadata?: Record<string, string|number|boolean> }} [opts]
   */
  track(key, value = 1, opts = {}) {
    if (this.disabled) return
    try {
      if (typeof key !== 'string' || !key) throw new Error('track() needs a non-empty key')
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`track('${key}') needs a finite number`)
      const metricType = opts.type ?? 'custom'
      if (!METRIC_TYPES.has(metricType)) throw new Error(`Unknown metric type "${metricType}"`)
      const event = { metricType, key, value }
      if (opts.aggregation) event.aggregation = opts.aggregation
      if (opts.timestamp) event.timestamp = new Date(opts.timestamp).toISOString()
      if (opts.metadata) event.metadata = opts.metadata
      this.queue.push(event)
      if (this.queue.length >= this.maxBatch || this.flushIntervalMs === 0) void this.flush()
      else this.schedule()
    } catch (err) {
      this.onError(err)
    }
  }

  /** A new user signed up. */
  signup(count = 1) { this.track('signups', count, { type: 'user_metrics' }) }

  /** A point-in-time reading (total users, queue depth, MRR). Latest value wins. */
  gauge(key, value, type = 'custom') { this.track(key, value, { type, aggregation: 'last' }) }

  /** Money in, in major units (49.99), with an ISO currency code. */
  revenue(amount, currency = 'usd', key = 'transaction_volume') {
    this.track(key, amount, { type: 'revenue_metrics', metadata: { currency: String(currency).toLowerCase() } })
  }

  /** Something went wrong. */
  error(key = 'error_count', count = 1) { this.track(key, count, { type: 'error_metrics' }) }

  schedule() {
    if (this.timer) return
    this.timer = setTimeout(() => { this.timer = null; void this.flush() }, this.flushIntervalMs)
    // Don't keep a script alive just to flush metrics.
    if (typeof this.timer === 'object' && typeof this.timer.unref === 'function') this.timer.unref()
  }

  /** Sends everything queued. Await this before a serverless handler returns. */
  async flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null }
    const sends = []
    while (this.queue.length) sends.push(this.send(this.queue.splice(0, this.maxBatch)))
    for (const p of sends) {
      this.inflight.add(p)
      void p.finally(() => this.inflight.delete(p))
    }
    // Also waits for sends started by size-triggered flushes.
    await Promise.all([...this.inflight])
  }

  async send(batch, attempt = 0) {
    try {
      const body = JSON.stringify(batch)
      const timestamp = String(Math.floor(Date.now() / 1000))
      const signature = await sign(this.secret, timestamp, body)
      const res = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Stackduck-Timestamp': timestamp, 'X-Stackduck-Signature': signature },
        body,
      })
      if ((res.status === 429 || res.status >= 500) && attempt < 2) {
        const wait = Number(res.headers.get('retry-after')) * 1000 || 500 * 2 ** attempt
        await new Promise((r) => setTimeout(r, Math.min(wait, 5000)))
        return this.send(batch, attempt + 1)
      }
      if (!res.ok) {
        const detail = await res.json().catch(() => null)
        throw new Error(`Ingest rejected ${batch.length} event(s): ${res.status} ${detail?.error?.message ?? ''}`.trim())
      }
    } catch (err) {
      this.onError(err)
    }
  }
}

export default Stackduck
