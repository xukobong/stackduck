/**
 * A hand-rolled stand-in for lib/api's `api()`. Vitest 5 reports rejections
 * from a `vi.fn` implementation as test failures even when the component
 * catches them, which makes "the request failed" cases untestable — so the
 * API is stubbed with a plain function instead.
 */
type Handler = (path: string, init?: RequestInit) => Promise<unknown>

export function createApiStub() {
  const calls: Array<[string, RequestInit | undefined]> = []
  let handler: Handler = async () => ({})
  const api = (path: string, init?: RequestInit) => {
    calls.push([path, init])
    return handler(path, init)
  }
  return {
    api,
    calls,
    /** Every call resolves with `value`. */
    resolve(value: unknown) { handler = async () => value },
    /** Every call fails with `error`. */
    reject(error: unknown) { handler = () => Promise.reject(error) },
    reset() { calls.length = 0; handler = async () => ({}) },
    /** The JSON body sent with call `n`. */
    body(n = 0) { return JSON.parse(String(calls[n]?.[1]?.body ?? 'null')) },
  }
}
