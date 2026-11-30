import type { AlertChannel } from '../types'

export interface ChannelMeta {
  label: string
  targetLabel: string
  placeholder: string
  inputType: 'email' | 'url' | 'text'
  /** One-line setup hint shown under the field. */
  hint: string
}

export const CHANNEL_META: Record<AlertChannel, ChannelMeta> = {
  email: { label: 'Email', targetLabel: 'Email address', placeholder: 'you@example.com', inputType: 'email', hint: 'Sent from Stackduck’s alert address.' },
  slack: { label: 'Slack', targetLabel: 'Slack webhook URL', placeholder: 'https://hooks.slack.com/services/…', inputType: 'url', hint: 'In Slack: Apps → Incoming Webhooks → Add to channel, then paste the URL.' },
  discord: { label: 'Discord', targetLabel: 'Discord webhook URL', placeholder: 'https://discord.com/api/webhooks/…', inputType: 'url', hint: 'In Discord: Channel settings → Integrations → Webhooks → New webhook → Copy URL.' },
  telegram: { label: 'Telegram', targetLabel: 'Telegram chat ID', placeholder: '123456789', inputType: 'text', hint: 'Message the Stackduck bot, then paste your chat ID (or a group/channel ID).' },
  webhook: { label: 'Webhook (JSON)', targetLabel: 'Webhook URL', placeholder: 'https://…', inputType: 'url', hint: 'We POST a JSON payload to this HTTPS URL.' },
}

export const CHANNEL_ORDER: AlertChannel[] = ['email', 'slack', 'discord', 'telegram', 'webhook']

/** Hides the secret part of webhook URLs in lists; chat IDs and emails stay readable. */
export function displayTarget(channel: AlertChannel, target: string): string {
  if (channel === 'slack' || channel === 'discord') {
    try {
      const u = new URL(target)
      return `${u.hostname}/…${target.slice(-4)}`
    } catch {
      return target
    }
  }
  return target
}
