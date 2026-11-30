export type MetricType = 'user_metrics' | 'error_metrics' | 'revenue_metrics' | 'uptime_metrics' | 'custom'

export interface StackduckOptions {
  /** Ingest URL from the project's Generic Webhook source. */
  url?: string
  /** Signing secret from the same screen. */
  secret?: string
  /** Batch window in ms (default 2000). 0 sends every event immediately. */
  flushIntervalMs?: number
  /** Events per request (default 100, max 500). */
  maxBatch?: number
  /** Called when a send fails. Defaults to console.warn. */
  onError?: (err: Error) => void
  /** Make every call a no-op (tests, local dev). */
  disabled?: boolean
}

export interface TrackOptions {
  type?: MetricType
  /** 'sum' adds values up per day; 'last' keeps the latest reading. */
  aggregation?: 'sum' | 'last'
  timestamp?: Date | string
  metadata?: Record<string, string | number | boolean>
}

export declare function sign(secret: string, timestamp: string, body: string): Promise<string>

export declare class Stackduck {
  constructor(options?: StackduckOptions)
  track(key: string, value?: number, opts?: TrackOptions): void
  signup(count?: number): void
  gauge(key: string, value: number, type?: MetricType): void
  revenue(amount: number, currency?: string, key?: string): void
  error(key?: string, count?: number): void
  /** Sends everything queued. Await before a serverless handler returns. */
  flush(): Promise<void>
}

export default Stackduck
