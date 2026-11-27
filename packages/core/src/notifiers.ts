import { compareFindings } from './findings';
import { headline } from './report';
import type { MorningReport, Notifier } from './types';

const DISCORD_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
]);

/** Only real Discord webhooks, so a saved "webhook" cannot target other servers. */
export function isDiscordWebhook(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      DISCORD_HOSTS.has(url.hostname) &&
      !url.port &&
      !url.username &&
      /^\/api\/webhooks\/\d+\/[\w-]+$/.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export function formatReport(report: MorningReport, maxFindings = 8): string {
  const sorted = [...report.newFindings].sort(compareFindings);
  const lines = [
    `🕯️ **Morning Report: ${report.shiftName}**`,
    headline(report.summary),
    ...sorted
      .slice(0, maxFindings)
      .map((f) => `• **${f.severity}** ${f.title}: ${f.epitaph}`),
  ];
  if (sorted.length > maxFindings) {
    lines.push(`…and ${sorted.length - maxFindings} more.`);
  }
  // Discord rejects messages over 2000 characters; keep the link intact.
  const link = `\n${report.url}`;
  return lines.join('\n').slice(0, 2000 - link.length) + link;
}

export function consoleNotifier(write: (text: string) => void = console.info): Notifier {
  return {
    async send(report) {
      write(formatReport(report));
    },
  };
}

export function discordNotifier(
  webhookUrl: string,
  fetchImpl: typeof fetch = fetch,
): Notifier {
  if (!isDiscordWebhook(webhookUrl)) throw new Error('Not a Discord webhook address');
  return {
    async send(report) {
      const response = await fetchImpl(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          content: formatReport(report),
          // Text from outside must never ping anyone.
          allowed_mentions: { parse: [] },
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      // The webhook address is a secret, so it is not included in errors.
      if (!response.ok) throw new Error(`Discord returned HTTP ${response.status}`);
    },
  };
}
