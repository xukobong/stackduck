import LegalNav from '../components/LegalNav'
import PageShell, { DocSection as Section } from '../components/PageShell'

/**
 * Plain-language security posture: what protects your data, the one honest
 * option (Supabase service_role), and how to report a vulnerability.
 */
export default function Security() {
  return (
    <PageShell active="security"
      width="prose"
      eyebrow="How your data is protected"
      title="Security"
      below={<LegalNav active="security" />}
    >
      <article className="pg-doc">

        <Section title="Sign-in and sessions">
          <p>
            Passwords are hashed with bcrypt (cost 12) and never stored in readable
            form. Sign-in sessions use short-lived access tokens plus refresh tokens
            that are stored hashed and replaced on every use — stealing a database
            row does not give an attacker a usable session. Google and GitHub
            sign-in are protected against cross-site request forgery during the
            OAuth handshake.
          </p>
        </Section>

        <Section title="Your connector credentials">
          <p>
            API keys and service-account credentials you connect are encrypted with
            AES-256-GCM before they reach the database, and they are never returned
            by the API or written to logs. Webhook endpoints verify a signed
            signature on every delivery and reject replays older than five minutes.
          </p>
        </Section>

        <Section title="Supabase: read-only by default">
          <p>
            The recommended Supabase setup gives us <strong>no database key</strong>. You add a
            function that returns three counts and checks a random token whose SHA-256 is baked
            into it; we store the token and your public anon key. A leak of our database would
            expose those three numbers and nothing else. The connect screen still offers the{' '}
            <strong>service_role</strong> key, which bypasses Row Level Security and is not
            structurally read-only — if you choose it, treat it as a sensitive credential and
            rotate it in your Supabase dashboard if it is ever exposed.
          </p>
        </Section>

        <Section title="Transport and infrastructure">
          <p>
            All traffic is served over HTTPS with HSTS, and the API sends strict
            security headers on every response. Dependencies are updated via
            Dependabot and checked by automated audit on every change.
          </p>
        </Section>

        <Section title="Report a vulnerability">
          <p>
            Found a security problem? Please report it privately through{' '}
            <a
              href="https://github.com/xukobong/stackduck/security/advisories/new"
              target="_blank"
              rel="noreferrer"
              className="text-link"
            >
              GitHub Security Advisories
            </a>{' '}
            — not a public issue. Stackduck is maintained by a single developer, so
            expect a first response within about a week; urgent, actively-exploited
            issues jump the queue. The full policy lives in{' '}
            <a
              href="https://github.com/xukobong/stackduck/blob/main/SECURITY.md"
              target="_blank"
              rel="noreferrer"
              className="text-link"
            >
              SECURITY.md
            </a>
            .
          </p>
        </Section>
        <p className="pg-doc-foot">Last updated September 2026</p>
      </article>
    </PageShell>
  )
}
