import { Injectable, Logger } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { parseGitHubRepo, type RepoSignals } from './suggestions';

const TTL_MS = 60 * 60 * 1000;
const MAX_CACHE = 500;

/**
 * Reads repo signals from the GitHub REST API. Uses the user's stored GitHub
 * import token when present (private repos, higher rate limit), otherwise an
 * anonymous request that works for public repos. Failures are silent: a
 * suggestion is a convenience, never a reason for an error state.
 */
@Injectable()
export class SuggestionsService {
  private readonly logger = new Logger(SuggestionsService.name);
  private readonly cache = new Map<string, { at: number; signals: RepoSignals | null }>();

  constructor(private readonly auth: AuthService) {}

  private async gh(path: string, token: string | null): Promise<unknown | null> {
    const res = await fetch(`https://api.github.com${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'stackduck',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!res.ok) return null;
    return res.json();
  }

  async repoSignals(userId: string, repoUrl: string | null | undefined): Promise<RepoSignals | null> {
    const parsed = parseGitHubRepo(repoUrl);
    if (!parsed) return null;
    const cacheKey = `${userId}:${parsed.owner}/${parsed.repo}`.toLowerCase();
    const hit = this.cache.get(cacheKey);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.signals;

    let signals: RepoSignals | null = null;
    try {
      const token = await this.auth.readIntegrationToken(userId, 'github').catch(() => null);
      const base = `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
      const root = await this.gh(`${base}/contents/`, token);
      if (Array.isArray(root)) {
        const rootFiles = root.map((e) => String((e as { name?: unknown }).name ?? '')).filter(Boolean);
        let dependencies: string[] = [];
        if (rootFiles.includes('package.json')) {
          const pkg = await this.gh(`${base}/contents/package.json`, token) as { content?: string; encoding?: string } | null;
          if (pkg?.content && pkg.encoding === 'base64') {
            try {
              const json = JSON.parse(Buffer.from(pkg.content, 'base64').toString('utf8')) as Record<string, unknown>;
              dependencies = ['dependencies', 'devDependencies']
                .flatMap((k) => Object.keys((json[k] as Record<string, unknown> | undefined) ?? {}));
            } catch { /* a broken package.json just means no dependency hints */ }
          }
        }
        let hasWorkflows = false;
        if (rootFiles.includes('.github')) {
          const wf = await this.gh(`${base}/contents/.github/workflows`, token);
          hasWorkflows = Array.isArray(wf) && wf.length > 0;
        }
        signals = { rootFiles, dependencies, hasWorkflows };
      }
    } catch (e) {
      this.logger.debug(`repo signals unavailable: ${(e as Error).message}`);
    }
    if (this.cache.size >= MAX_CACHE) this.cache.delete(this.cache.keys().next().value as string);
    this.cache.set(cacheKey, { at: Date.now(), signals });
    return signals;
  }
}
