import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import { Stackduck, sign } from './index.mjs'

const SECRET = 'whsec_test'

async function receiver(status = 202) {
  const requests = []
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      requests.push({ headers: req.headers, body })
      const s = typeof status === 'function' ? status(requests.length) : status
      res.writeHead(s, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(s < 300 ? { accepted: 1 } : { error: { message: 'nope' } }))
    })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/v1/ingest/conn`, requests, close: () => server.close() }
}

test('signature matches the server-side HMAC exactly', async () => {
  const expected = createHmac('sha256', SECRET).update('1700000000.[1]').digest('hex')
  assert.equal(await sign(SECRET, '1700000000', '[1]'), expected)
})

test('batches events into one signed request', async () => {
  const r = await receiver()
  const sd = new Stackduck({ url: r.url, secret: SECRET, flushIntervalMs: 50 })
  sd.signup()
  sd.revenue(49.99, 'USD')
  sd.error()
  sd.gauge('queue_depth', 12)
  await sd.flush()
  r.close()
  assert.equal(r.requests.length, 1)
  const { headers, body } = r.requests[0]
  const expected = createHmac('sha256', SECRET).update(`${headers['x-stackduck-timestamp']}.${body}`).digest('hex')
  assert.equal(headers['x-stackduck-signature'], expected)
  assert.deepEqual(JSON.parse(body), [
    { metricType: 'user_metrics', key: 'signups', value: 1 },
    { metricType: 'revenue_metrics', key: 'transaction_volume', value: 49.99, metadata: { currency: 'usd' } },
    { metricType: 'error_metrics', key: 'error_count', value: 1 },
    { metricType: 'custom', key: 'queue_depth', value: 12, aggregation: 'last' },
  ])
})

test('splits large batches and retries a 503 once', async () => {
  const r = await receiver((n) => (n === 1 ? 503 : 202))
  const sd = new Stackduck({ url: r.url, secret: SECRET, maxBatch: 2, flushIntervalMs: 10_000 })
  for (let i = 0; i < 3; i++) sd.track('orders')
  await sd.flush()
  r.close()
  // Two batches go out concurrently; whichever reaches the receiver first gets the 503.
  const batches = r.requests.map((q) => q.body)
  assert.equal(batches.length, 3)
  assert.equal(batches.slice(1).filter((b) => b === batches[0]).length, 1, 'the rejected batch is sent again, once')
  const delivered = batches.slice(1).reduce((n, b) => n + JSON.parse(b).length, 0)
  assert.equal(delivered, 3, 'every event is accepted exactly once')
})

test('never throws into the app; reports errors instead', async () => {
  const errors = []
  const r = await receiver(401)
  const sd = new Stackduck({ url: r.url, secret: SECRET, onError: (e) => errors.push(e.message) })
  sd.track('', 1)
  sd.track('ok', Number.NaN)
  sd.track('ok', 1, { type: 'bogus' })
  sd.track('ok', 1)
  await sd.flush()
  r.close()
  assert.equal(errors.length, 4)
  assert.match(errors[3], /401 nope/)
})

test('is a quiet no-op when disabled or unconfigured', async () => {
  const errors = []
  const off = new Stackduck({ disabled: true, onError: (e) => errors.push(e) })
  off.signup()
  await off.flush()
  assert.equal(errors.length, 0)
  const unconfigured = new Stackduck({ onError: (e) => errors.push(e.message) })
  unconfigured.signup()
  assert.match(errors[0], /Missing url or secret/)
})
