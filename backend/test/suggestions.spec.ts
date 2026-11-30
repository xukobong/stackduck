import { parseGitHubRepo, suggestConnectors } from '../src/projects/suggestions';

describe('connector suggestions', () => {
  it('reads a Next.js + Stripe + Sentry repo', () => {
    const s = suggestConnectors({
      repo: { rootFiles: ['package.json', 'vercel.json', '.github', 'src'], dependencies: ['next', 'stripe', '@sentry/nextjs', 'posthog-js'], hasWorkflows: true },
      liveUrl: 'https://tabmeet.app',
    });
    expect(s.map((x) => x.type)).toEqual(['vercel', 'stripe', 'sentry', 'posthog', 'github-actions', 'betterstack']);
    expect(s[0]!.reason).toBe('Your repo has a Vercel config.');
  });

  it('falls back to stack tags and the live URL without a repo', () => {
    const s = suggestConnectors({ stackTags: ['React', 'Firebase'], liveUrl: 'https://x.vercel.app' });
    expect(s.map((x) => x.type)).toEqual(['firebase', 'vercel', 'betterstack']);
  });

  it('leaves out healthy connectors the project already has', () => {
    const s = suggestConnectors({ stackTags: ['firebase', 'stripe'], connected: ['firebase'] });
    expect(s.map((x) => x.type)).toEqual(['stripe']);
  });

  it('suggests nothing when there is nothing to go on', () => {
    expect(suggestConnectors({})).toEqual([]);
  });

  it('parses GitHub repo URLs and nothing else', () => {
    expect(parseGitHubRepo('https://github.com/xukobong/stackduck')).toEqual({ owner: 'xukobong', repo: 'stackduck' });
    expect(parseGitHubRepo('github.com/a-b/c.d.git')).toEqual({ owner: 'a-b', repo: 'c.d' });
    expect(parseGitHubRepo('https://github.com/a/b/tree/main')).toBeNull();
    expect(parseGitHubRepo('https://gitlab.com/a/b')).toBeNull();
    expect(parseGitHubRepo('https://github.com.evil.com/a/b')).toBeNull();
    expect(parseGitHubRepo(null)).toBeNull();
  });
});
