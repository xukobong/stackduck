import { chatRequest, validateChatTarget } from '../src/alerts/channels';

describe('chat alert channels', () => {
  it('accepts real Slack and Discord webhook URLs and normalizes them', () => {
    expect(validateChatTarget('slack', ' https://hooks.slack.com/services/T000/B000/XXXX ')).toBe('https://hooks.slack.com/services/T000/B000/XXXX');
    expect(validateChatTarget('discord', 'https://discord.com/api/webhooks/123456/abc-DEF_1')).toBe('https://discord.com/api/webhooks/123456/abc-DEF_1');
    expect(validateChatTarget('discord', 'https://discordapp.com/api/webhooks/1/x')).toBe('https://discordapp.com/api/webhooks/1/x');
  });

  it.each([
    ['slack', 'https://example.com/services/T/B/X'],
    ['slack', 'http://hooks.slack.com/services/T/B/X'],
    ['slack', 'https://hooks.slack.com.evil.com/services/T/B/X'],
    ['slack', 'https://user:pw@hooks.slack.com/services/T/B/X'],
    ['discord', 'https://discord.com/channels/1/2'],
    ['discord', 'https://discord.com:8443/api/webhooks/1/x'],
    ['discord', 'not a url'],
  ] as const)('rejects %s target %s', (channel, target) => {
    expect(() => validateChatTarget(channel, target)).toThrow();
  });

  it('accepts Telegram chat IDs and public channel names only', () => {
    expect(validateChatTarget('telegram', '123456789')).toBe('123456789');
    expect(validateChatTarget('telegram', '-1001234567890')).toBe('-1001234567890');
    expect(validateChatTarget('telegram', '@my_alerts')).toBe('@my_alerts');
    expect(() => validateChatTarget('telegram', '123:ABC-bot-token')).toThrow();
    expect(() => validateChatTarget('telegram', 'https://t.me/x')).toThrow();
  });

  it('escapes Slack control characters and blocks Discord mass mentions', () => {
    expect(chatRequest('slack', 'https://hooks.slack.com/services/a', 'a <b> & c').body).toEqual({ text: 'a &lt;b&gt; &amp; c' });
    expect(chatRequest('discord', 'https://discord.com/api/webhooks/1/x', '@everyone hi').body)
      .toEqual({ content: '@everyone hi', allowed_mentions: { parse: [] } });
  });

  it('sends Telegram through the server bot and refuses without one', () => {
    expect(chatRequest('telegram', '42', 'hi', '1:tok')).toEqual({
      url: 'https://api.telegram.org/bot1:tok/sendMessage',
      body: { chat_id: '42', text: 'hi', disable_web_page_preview: true },
    });
    expect(() => chatRequest('telegram', '42', 'hi')).toThrow('not configured');
  });

  it('clips long messages to each platform limit', () => {
    const long = 'x'.repeat(5000);
    expect((chatRequest('discord', 'https://discord.com/api/webhooks/1/x', long).body as { content: string }).content).toHaveLength(2000);
  });
});
