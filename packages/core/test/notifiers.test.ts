import {
  discordNotifier,
  formatReport,
  isDiscordWebhook,
  reportMarkdown,
  type MorningReport,
  type Run,
} from '@gsk/core';
import { describe, expect, it, vi } from 'vitest';

const WEBHOOK = 'https://discord.com/api/webhooks/123/abc-DEF_1';
const report: MorningReport = {
  app: 'test',
  shiftName: 'Nightly',
  runId: 'r1',
  summary: { doom: 1, omen: 0, whisper: 0 },
  newFindings: [
    {
      key: 'a',
      severity: 'doom',
      kinds: [],
      title: '@everyone',
      epitaph: 'x'.repeat(5000),
      evidence: {},
    },
  ],
  url: 'https://example.com/?run=r1',
};

describe('isDiscordWebhook', () => {
  it('accepts a real webhook address', () => {
    expect(isDiscordWebhook(WEBHOOK)).toBe(true);
  });

  it.each([
    'http://discord.com/api/webhooks/123/abc',
    'https://discord.com.evil.test/api/webhooks/123/abc',
    'https://evil.test/api/webhooks/123/abc',
    'https://discord.com:8443/api/webhooks/123/abc',
    'https://user@discord.com/api/webhooks/123/abc',
    'https://discord.com/api/users/@me',
    'nonsense',
  ])('rejects %s', (url) => {
    expect(isDiscordWebhook(url)).toBe(false);
  });
});

describe('Discord notifier', () => {
  it('fits the size limit, keeps the link and disables pings', async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 204 }),
    );
    await discordNotifier(WEBHOOK, fetchImpl).send(report);
    const body = JSON.parse(String(fetchImpl.mock.calls[0]![1]!.body));
    expect(body.content.length).toBeLessThanOrEqual(2000);
    expect(body.content.endsWith(report.url)).toBe(true);
    expect(body.allowed_mentions).toEqual({ parse: [] });
  });

  it('does not reveal the webhook in errors', async () => {
    const fetchImpl = async () => new Response(null, { status: 404 });
    await expect(discordNotifier(WEBHOOK, fetchImpl).send(report)).rejects.toThrow(
      /^Discord returned HTTP 404$/,
    );
  });

  it('shows a headline', () => {
    expect(formatReport(report)).toContain('1 doom found overnight.');
  });
});

describe('reportMarkdown', () => {
  it('escapes outside text so it cannot add links or HTML', () => {
    const run: Run = {
      id: 'r1',
      app: 'test',
      trigger: 'manual',
      target: {},
      status: 'done',
      summary: { doom: 1, omen: 0, whisper: 0 },
      log: [],
      startedAt: new Date('2026-01-01T00:00:00Z'),
    };
    const markdown = reportMarkdown(run, [
      {
        ...report.newFindings[0]!,
        runId: 'r1',
        isNew: true,
        title: '[click](http://evil.test) <img>',
        epitaph: 'fine',
      },
    ]);
    expect(markdown).not.toContain('[click](');
    expect(markdown).not.toContain(' <img>');
    expect(markdown).toContain('(new)');
  });
});
