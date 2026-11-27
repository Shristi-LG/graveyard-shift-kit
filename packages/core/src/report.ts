import { compareFindings } from './findings';
import type { Finding, Run, StoredFinding, Summary } from './types';

const ICON = { doom: '☠', omen: '▲', whisper: '◌' };

export function headline({ doom, omen, whisper }: Summary): string {
  if (doom + omen + whisper === 0) return 'A quiet night: nothing to report.';
  const parts = [
    doom && `${doom} ${doom === 1 ? 'doom' : 'dooms'}`,
    omen && `${omen} ${omen === 1 ? 'omen' : 'omens'}`,
    whisper && `${whisper} ${whisper === 1 ? 'whisper' : 'whispers'}`,
  ];
  return `${parts.filter(Boolean).join(', ')} found overnight.`;
}

/** Escapes text that may come from outside, so it cannot add links or markup. */
function escapeMarkdown(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#|!()]/g, '\\$&');
}

function findingMarkdown(finding: Finding & { isNew?: boolean }): string {
  const lines = [
    `## ${ICON[finding.severity]} ${finding.severity.toUpperCase()}: ${escapeMarkdown(finding.title)}${finding.isNew ? ' (new)' : ''}`,
    '',
    escapeMarkdown(finding.epitaph),
  ];
  if (finding.fix?.commands?.length) {
    // Indented code blocks cannot be closed early by the command text.
    lines.push('', ...finding.fix.commands.map((c) => `    ${c.replace(/\s+/g, ' ')}`));
  }
  if (finding.fix?.alternative) {
    lines.push(
      '',
      `Alternative (verify before switching): ${escapeMarkdown(finding.fix.alternative)}`,
    );
  }
  return lines.join('\n');
}

export function reportMarkdown(run: Run, findings: readonly StoredFinding[]): string {
  const score = run.summary.score;
  return [
    `# Morning Report: ${escapeMarkdown(run.app)}`,
    [
      headline(run.summary),
      score === undefined ? '' : `Score: ${score}/100.`,
      `Run started ${run.startedAt.toISOString()}.`,
    ]
      .filter(Boolean)
      .join(' '),
    ...[...findings].sort(compareFindings).map(findingMarkdown),
  ]
    .join('\n\n')
    .concat('\n');
}
