/** Server-side twin of the frontend's humanKeyLabel (src/lib/format.ts). Keep the two in step. */
const KNOWN: Record<string, string> = {
  signups: 'Signups',
  total_users: 'Total users',
  active_users: 'Active users',
  active_users_30d: 'Active users, last 30 days',
  error_count: 'Error count',
  error_rate: 'Error rate',
  transaction_volume: 'Transaction volume',
  failed_payments: 'Failed payments',
  payout_volume: 'Payouts',
  revenue_30d: 'Revenue, last 30 days',
  failed_24h: 'Failed payments, last 24h',
  events_received_24h: 'Error events, last 24 hours',
  events_24h: 'Events, last 24 hours',
  workflow_runs_24h: 'Workflow runs, last 24 hours',
  failed_workflow_runs_24h: 'Failed workflow runs, last 24 hours',
  in_progress_workflow_runs: 'Workflow runs in progress',
  availability_percent: 'Availability',
  deployments_24h: 'Deployments, last 24 hours',
  failed_deployments_24h: 'Failed deployments, last 24 hours',
  ready_deployments_24h: 'Ready deployments, last 24 hours',
  active_deployments: 'Deployments in progress',
  status: 'Status',
  latency_ms: 'Latency',
  mrr: 'Monthly revenue',
};

export function humanKeyLabel(key: string): string {
  if (KNOWN[key]) return KNOWN[key]!;
  return key.split('_').map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w)).join(' ');
}

const CONNECTOR_NAMES: Record<string, string> = {
  firebase: 'Firebase', supabase: 'Supabase', stripe: 'Stripe', 'generic-webhook': 'Webhook',
  sentry: 'Sentry', 'github-actions': 'GitHub Actions', posthog: 'PostHog', betterstack: 'Better Stack', vercel: 'Vercel',
};

export function connectorName(type: string): string {
  return CONNECTOR_NAMES[type] ?? type;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 }).format(n);
}
