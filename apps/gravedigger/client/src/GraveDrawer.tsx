import { SeverityBadge } from '@gsk/ui';
import { useEffect, useRef, useState } from 'react';
import type { Grave } from './graves';

function Command({ text }: { text: string }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setCopied('done'),
      () => setCopied('failed'),
    );

  return (
    <div className="mt-2 flex items-stretch gap-2">
      <code className="flex-1 overflow-x-auto rounded-lg bg-bg px-3 py-3 font-mono text-sm text-alive">
        {text}
      </code>
      <button
        type="button"
        onClick={copy}
        className="cursor-pointer rounded-lg bg-primary px-4 text-sm font-semibold text-bg hover:brightness-110"
      >
        <span aria-live="polite">
          {copied === 'done' ? 'Copied' : copied === 'failed' ? 'Failed' : 'Copy'}
        </span>
      </button>
    </div>
  );
}

/** A side panel with the evidence for one package. */
export function GraveDrawer({ grave, onClose }: { grave: Grave; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  // A modal dialog keeps focus inside and closes with Escape.
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A click on the dialog itself is a click on the dimmed backdrop.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      aria-labelledby="grave-name"
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-md border-l border-ink/20 bg-surface text-ink shadow-2xl backdrop:bg-bg/75"
    >
      <div className="flex min-h-full flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <h3 id="grave-name" className="font-mono text-xl font-semibold break-all">
            {grave.name}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-ink/25 px-3 py-1 text-sm hover:bg-bg"
          >
            Close
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
          <SeverityBadge severity={grave.severity} />
          <span>{grave.status}</span>
          <span>Risk score {grave.score}/100</span>
        </div>
        <p className="text-sm text-muted">
          Installed {grave.version}
          {grave.exact ? '' : ' (lowest version the range allows)'} · latest{' '}
          {grave.latest}
          {grave.dev && ' · development only'}
        </p>
        <p>{grave.epitaph}</p>

        <h4 className="font-semibold">Evidence</h4>
        <ul className="flex flex-col gap-3">
          {grave.signals.map((signal) => (
            <li key={signal.kind} className="rounded-lg bg-bg/70 p-3 text-sm">
              <p className="break-words">{signal.detail}</p>
              {/* Only secure web links are ever opened. */}
              {signal.url.startsWith('https://') && (
                <a
                  href={signal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block text-primary underline hover:text-ink"
                >
                  Check the source
                </a>
              )}
            </li>
          ))}
        </ul>

        <h4 className="font-semibold">Fix</h4>
        {grave.commands.length > 0 ? (
          <div>
            {grave.commands.map((command) => (
              <Command key={command} text={command} />
            ))}
            <p className="mt-2 text-xs text-muted">
              Read the release notes and run your tests after upgrading.
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Upgrading will not solve this. Look for a maintained replacement, and verify
            it before switching.
          </p>
        )}
      </div>
    </dialog>
  );
}
