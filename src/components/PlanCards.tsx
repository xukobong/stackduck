import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Mail, Webhook } from './icons'
import { alertsText, formatPrice, historyText, projectsText, refreshText, type PlanLimits } from '../lib/billing'
import './plan-cards.css'

export type Period = 'monthly' | 'yearly'

const Tick = () => <Check size={16} aria-hidden="true" />

/** A one-line shell command with a copy button. */
function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard?.writeText(command).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    }).catch(() => { /* clipboard blocked: the command is still selectable */ })
  }
  return (
    <div className="cmd">
      <code><span aria-hidden="true">$ </span>{command}</code>
      <button type="button" onClick={copy} aria-label={copied ? 'Copied' : `Copy ${command}`} title={copied ? 'Copied' : 'Copy'}>
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      </button>
    </div>
  )
}

interface Props {
  free: PlanLimits
  pro: PlanLimits
  prices: Record<Period, number>
  earlyAccess: boolean
  /** Show a monthly / yearly switch on the Pro card (the pricing page). */
  periodSwitch?: boolean
  /** The Pro card's button for the chosen period. Defaults to a link to /pricing. */
  proAction?: (period: Period) => ReactNode
}

/** Free, Pro and Self-hosted plan cards, shared by the landing and pricing pages. */
export default function PlanCards({ free, pro, prices, earlyAccess, periodSwitch = false, proAction }: Props) {
  const [period, setPeriod] = useState<Period>('monthly')
  const maxFree = free.maxProjects ?? 3
  return (
    <div className="pc">
      <article className="plan">
        <h3 className="nm">Free</h3>
        <p className="price">$0<small> forever</small></p>
        <p className="desc">For your first few projects. The briefing, the alerts and every connector.</p>
        <div className="viz" aria-hidden="true">
          <div className="meter"><span>Projects</span><b>2 of {maxFree}</b><i><em style={{ width: `${(2 / maxFree) * 100}%` }} /></i></div>
          <div className="meter"><span>History</span><b>{historyText(free.historyDays)}</b><i><em style={{ width: `${Math.min(100, (free.historyDays / pro.historyDays) * 100)}%` }} /></i></div>
        </div>
        <ul>
          <li><Tick />{projectsText(free.maxProjects)}, every connector</li>
          <li><Tick />Alerts by {alertsText(free.alertChannels).toLowerCase()}</li>
          <li><Tick />{free.dailyDigest ? 'Daily or weekly' : 'Weekly'} email digest</li>
          <li><Tick />Data {refreshText(free.pollMinutes)}</li>
        </ul>
        <Link className="pc-btn sec" to="/signin?mode=signup">Start free</Link>
      </article>

      <article className="plan pro">
        <div className="nm">
          <h3>Pro</h3>
          <span className="tag">{earlyAccess ? 'Free in early access' : 'Most useful'}</span>
        </div>
        <p className="price">
          {formatPrice(prices[period])}<small> / {period === 'yearly' ? 'year' : 'month'}</small>
        </p>
        {periodSwitch && (
          <div className="period" role="radiogroup" aria-label="Billing period">
            {(['monthly', 'yearly'] as const).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}>
                {p === 'monthly' ? 'Monthly' : 'Yearly'}{p === 'yearly' && <span> 2 months free</span>}
              </button>
            ))}
          </div>
        )}
        <p className="desc">For people running many apps. Faster data, a year of history, alerts wherever you work.</p>
        <div className="viz" aria-hidden="true">
          <div className="chans">
            <span className="ch"><img src="/landing/slack.svg" alt="" /></span>
            <span className="ch brand" style={{ background: '#5865f2' }}><img src="/landing/discord.svg" alt="" /></span>
            <span className="ch brand" style={{ background: '#26a5e4' }}><img src="/landing/telegram.svg" alt="" /></span>
            <span className="ch"><Mail size={16} /></span>
            <span className="ch"><Webhook size={16} /></span>
          </div>
          <div className="live"><span className="dot" />Refreshed {pro.pollMinutes} min ago</div>
        </div>
        <ul>
          <li><Tick />{projectsText(pro.maxProjects)}</li>
          <li><Tick />Alerts and digest in Slack, Discord, Telegram or webhook</li>
          <li><Tick />Data {refreshText(pro.pollMinutes)}, {historyText(pro.historyDays)} of history</li>
          <li><Tick />Public metrics on your status page, no badge</li>
        </ul>
        {proAction ? proAction(period) : <Link className="pc-btn pri" to="/pricing">{earlyAccess ? 'See Pro' : 'Upgrade to Pro'}</Link>}
      </article>

      <article className="plan self">
        <h3 className="nm">Self-hosted</h3>
        <p className="price">$0<small> on your server</small></p>
        <p className="desc">Every Pro feature on a machine you control. Your tokens never leave your network.</p>
        <div className="viz"><CopyCommand command="docker compose up -d" /></div>
        <ul>
          <li><Tick />Everything in Pro, no limits</li>
          <li><Tick />Postgres, API and web in one compose file</li>
          <li><Tick />MIT licensed, audit every line</li>
        </ul>
        <Link className="pc-btn sec" to="/docs#quickstart">Read the self-host guide</Link>
      </article>
    </div>
  )
}
