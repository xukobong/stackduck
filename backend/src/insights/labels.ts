import labels from './metric-labels.json';

/** Display names shared with the web app (src/lib/metric-labels.json; a test keeps them identical). */
const METRICS = labels.metrics as Record<string, string>;
const CONNECTORS = labels.connectors as Record<string, string>;

export function humanKeyLabel(key: string): string {
  if (METRICS[key]) return METRICS[key]!;
  return key.split('_').map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w)).join(' ');
}

export function connectorName(type: string): string {
  return CONNECTORS[type] ?? type;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 }).format(n);
}
