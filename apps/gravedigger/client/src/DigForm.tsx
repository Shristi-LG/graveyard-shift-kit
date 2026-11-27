import { useState, type FormEvent } from 'react';
import { startDig } from './api';

const EXAMPLES = ['expressjs/express', 'request/request'];

export function DigForm({ onStarted }: { onStarted: (runId: string) => void }) {
  const [repo, setRepo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dig = async (value: string) => {
    setBusy(true);
    setError('');
    try {
      onStarted(await startDig(value));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The dig could not start');
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void dig(repo);
  };

  return (
    <div className="mt-2 w-full max-w-xl">
      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submit}>
        <label htmlFor="repo" className="sr-only">
          Public GitHub repository
        </label>
        <input
          id="repo"
          required
          value={repo}
          onChange={(event) => setRepo(event.target.value)}
          placeholder="owner/repository"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby="dig-note"
          className="flex-1 rounded-xl border border-ink/25 bg-bg/80 px-4 py-3 font-mono text-sm placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={busy}
          className="cursor-pointer rounded-xl bg-primary px-8 py-3 font-semibold text-bg hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? 'Starting...' : 'Dig'}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm text-doom">
          ✕ {error}
        </p>
      )}

      <p id="dig-note" className="mt-4 text-sm text-muted">
        Public repositories with a package.json at the root. Try{' '}
        {EXAMPLES.map((example, i) => (
          <span key={example}>
            {i > 0 && ' or '}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRepo(example);
                void dig(example);
              }}
              className="cursor-pointer text-primary underline hover:text-ink"
            >
              {example}
            </button>
          </span>
        ))}
        .
      </p>
    </div>
  );
}
