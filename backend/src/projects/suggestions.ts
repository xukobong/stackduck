import type { ConnectorType } from '../common/types';

/**
 * Suggests connectors from what a project already tells us: files at the repo
 * root, package.json dependencies, CI workflows, stack tags, and the live URL.
 * Pure — the GitHub fetch lives in SuggestionsService.
 */

export interface RepoSignals {
  /** File and directory names at the repository root. */
  rootFiles: string[];
  /** dependencies + devDependencies names from a root package.json. */
  dependencies: string[];
  hasWorkflows: boolean;
}

export interface Suggestion {
  type: ConnectorType;
  reason: string;
}

const has = (list: string[], ...names: string[]) => names.some((n) => list.includes(n));
const hasPrefix = (list: string[], prefix: string) => list.some((d) => d.startsWith(prefix));

export function suggestConnectors(input: {
  repo?: RepoSignals | null;
  stackTags?: string[];
  liveUrl?: string | null;
  connected?: string[];
}): Suggestion[] {
  const out = new Map<ConnectorType, string>();
  const add = (type: ConnectorType, reason: string) => { if (!out.has(type)) out.set(type, reason); };
  const files = input.repo?.rootFiles ?? [];
  const deps = input.repo?.dependencies ?? [];
  const tags = (input.stackTags ?? []).map((t) => t.toLowerCase().trim());

  if (has(files, 'vercel.json', 'vercel.ts', '.vercel')) add('vercel', 'Your repo has a Vercel config.');
  if (has(files, 'firebase.json', '.firebaserc')) add('firebase', 'Your repo has a Firebase config.');
  if (has(deps, 'firebase', 'firebase-admin')) add('firebase', 'Your app depends on Firebase.');
  if (has(files, 'supabase') || has(deps, '@supabase/supabase-js', '@supabase/ssr')) add('supabase', 'Your app uses Supabase.');
  if (has(deps, 'stripe', '@stripe/stripe-js', '@stripe/react-stripe-js')) add('stripe', 'Your app takes payments with Stripe.');
  if (hasPrefix(deps, '@sentry/') || has(files, '.sentryclirc', 'sentry.properties')) add('sentry', 'Your app reports errors to Sentry.');
  if (has(deps, 'posthog-js', 'posthog-node')) add('posthog', 'Your app sends analytics to PostHog.');
  if (input.repo?.hasWorkflows) add('github-actions', 'Your repo runs GitHub Actions workflows.');

  for (const tag of tags) {
    if (tag === 'vercel' || tag === 'next' || tag === 'nextjs' || tag === 'next.js') add('vercel', `Tagged “${tag}”.`);
    if (tag === 'firebase') add('firebase', 'Tagged “firebase”.');
    if (tag === 'supabase') add('supabase', 'Tagged “supabase”.');
    if (tag === 'stripe') add('stripe', 'Tagged “stripe”.');
    if (tag === 'sentry') add('sentry', 'Tagged “sentry”.');
    if (tag === 'posthog') add('posthog', 'Tagged “posthog”.');
  }
  if (input.liveUrl && /^https?:\/\/[^/]+\.vercel\.app(\/|$)/i.test(input.liveUrl)) add('vercel', 'Your live site is on vercel.app.');
  // Any live site benefits from an uptime check.
  if (input.liveUrl) add('betterstack', 'Your project has a live URL worth an uptime check.');

  const connected = new Set(input.connected ?? []);
  return [...out.entries()].filter(([type]) => !connected.has(type)).map(([type, reason]) => ({ type, reason }));
}

/** owner/repo from a GitHub URL, or null. Rejects anything that isn't github.com. */
export function parseGitHubRepo(url: string | null | undefined): { owner: string; repo: string } | null {
  if (!url) return null;
  const m = url.trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?(?:[?#].*)?$/);
  return m ? { owner: m[1]!, repo: m[2]! } : null;
}
