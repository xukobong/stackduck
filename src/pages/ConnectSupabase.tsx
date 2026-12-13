import { Link } from 'react-router-dom'
import { ArrowRight } from '../components/icons'
import { GuideShell, Step, Path, Trouble } from '../components/ConnectDocs'

/** Supabase: read-only counts via a SQL function (recommended), or the service_role key. */
export default function ConnectSupabase() {
  return (
    <GuideShell
      badge="Connection guide · Supabase"
      title={<>Supabase: <span>read-only counts.</span></>}
      intro="Stackduck tracks total users, new signups, and 30-day active users from Supabase Auth. The recommended setup gives Stackduck no database key at all: you add one small SQL function that returns three numbers, and Stackduck calls it with your public anon key."
    >
      <div className="mt-8 flex flex-col gap-8">
        <Step n="1" title="Run the setup SQL">
          <Path>Stackduck → your project → Data sources → Supabase → Read-only counts</Path>
          <p>
            The connect screen shows a SQL snippet made for this connection. Paste it into{' '}
            <strong>Supabase → SQL Editor</strong> and run it. It creates{' '}
            <code>stackduck_user_stats()</code>, a function that counts rows in{' '}
            <code>auth.users</code> and returns only the totals — no emails, no IDs, no write access.
            It answers only to a random token whose hash is written into the function, so even the
            public anon key can’t call it without that token.
          </p>
        </Step>
        <Step n="2" title="Paste the project URL and anon key">
          <Path>supabase.com/dashboard → your project → Project Settings → API</Path>
          <p>
            Copy the <strong>Project URL</strong> (https://xyzcompany.supabase.co) and the{' '}
            <strong>anon / publishable key</strong> — the one already in your frontend. Stackduck
            runs a health check straight away and tells you if the function is missing or the token
            doesn’t match.
          </p>
        </Step>
        <Step n="3" title="Prefer the service_role key? You can, with care">
          <p>
            The connect screen still offers the <strong>service_role</strong> secret. It’s quicker but
            bypasses every row-level policy and isn’t read-only, so treat it like a password. If it was
            ever exposed, roll it under the same API settings page and reconnect.
          </p>
        </Step>
      </div>
      <h2 className="mt-12 font-inter text-heading-sm font-semibold">If something fails</h2>
      <div className="mt-4 flex flex-col gap-3">
        <Trouble title="“stackduck_user_stats() wasn’t found”">
          The SQL hasn’t run in this project yet, or it ran in a different project. Run it in the SQL
          editor of the project whose URL you pasted.
        </Trouble>
        <Trouble title="“The function rejected the token”">
          Each snippet matches the token on the screen that generated it. If you reloaded the page,
          copy the new snippet and run it again — it safely replaces the old function.
        </Trouble>
        <Trouble title="Connected, but no data yet">
          Data refreshes hourly on Free and every 5 minutes on Pro — give it one full cycle. Active users count sign-ins
          from the last 30 days, so brand-new projects legitimately show zero.
        </Trouble>
      </div>
      <p className="mt-8 text-body-sm text-ink-muted">
        Connecting something else? <Link to="/docs/connect" className="text-link-emphasis text-link">All connection guides <ArrowRight size={14} className="ml-1 inline" aria-hidden="true" /></Link>
      </p>
    </GuideShell>
  )
}
