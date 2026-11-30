import { postWebhook } from './webhook-target';

/**
 * Chat delivery for alerts and digests: Slack and Discord incoming webhooks,
 * and Telegram through the deployment's own bot (TELEGRAM_BOT_TOKEN) so users
 * only ever hand us a chat ID — never a bot token.
 *
 * All three are posted through postWebhook, which re-checks the destination
 * resolves to public addresses and pins the IP (no SSRF via DNS rebinding).
 */

export type ChatChannel = 'slack' | 'discord' | 'telegram';
export const CHAT_CHANNELS: ChatChannel[] = ['slack', 'discord', 'telegram'];

const DISCORD_HOSTS = new Set(['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com']);

/** Returns the normalized target, or throws a user-facing message. */
export function validateChatTarget(channel: ChatChannel, raw: string): string {
  const target = raw.trim();
  if (channel === 'telegram') {
    if (/^-?\d{5,20}$/.test(target) || /^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(target)) return target;
    throw new Error('Enter a Telegram chat ID (a number like 123456789, or -100… for groups) or a public @channel name.');
  }
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    throw new Error(`Paste the full ${channel === 'slack' ? 'Slack' : 'Discord'} webhook URL.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new Error('Webhook URLs must be plain HTTPS links.');
  }
  if (channel === 'slack') {
    if (url.hostname === 'hooks.slack.com' && /^\/(services|triggers)\/[A-Za-z0-9/_-]+$/.test(url.pathname)) return url.toString();
    throw new Error('That isn’t a Slack incoming-webhook URL (it should start with https://hooks.slack.com/services/).');
  }
  if (DISCORD_HOSTS.has(url.hostname) && /^\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return url.toString();
  throw new Error('That isn’t a Discord webhook URL (it should look like https://discord.com/api/webhooks/…).');
}

/** Slack mrkdwn treats &, <, > as control characters. */
function slackEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

export function chatRequest(channel: ChatChannel, target: string, text: string, telegramToken?: string): { url: string; body: unknown } {
  if (channel === 'slack') return { url: target, body: { text: clip(slackEscape(text), 3500) } };
  if (channel === 'discord') {
    // Never let alert text ping @everyone or roles.
    return { url: target, body: { content: clip(text, 2000), allowed_mentions: { parse: [] } } };
  }
  if (!telegramToken) throw new Error('Telegram delivery is not configured on this Stackduck server.');
  return {
    url: `https://api.telegram.org/bot${telegramToken}/sendMessage`,
    body: { chat_id: target, text: clip(text, 4000), disable_web_page_preview: true },
  };
}

export async function sendChat(channel: ChatChannel, target: string, text: string, telegramToken?: string): Promise<void> {
  const { url, body } = chatRequest(channel, target, text, telegramToken);
  try {
    await postWebhook(url, body);
  } catch (e) {
    // The Telegram URL embeds the bot token; make sure it can't reach logs.
    const msg = (e as Error).message.replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot***');
    throw new Error(`${channel[0]!.toUpperCase()}${channel.slice(1)} delivery failed: ${msg}`);
  }
}
