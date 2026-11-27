import { CryptLoader, NightSky } from '@gsk/ui';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Graveyard } from './Graveyard';
import { Rehearsal } from './Rehearsal';
import { StatusPill } from './StatusPill';
import { useHealth } from './use-health';

const SIGNS = [
  {
    icon: '☠',
    title: 'Dead',
    text: 'Deprecated on npm, or the source repository is archived.',
  },
  {
    icon: '🔮',
    title: 'Cursed',
    text: 'The installed version has a known vulnerability.',
  },
  { icon: '🧟', title: 'Zombie', text: 'No new release in more than 24 months.' },
  { icon: '👻', title: 'Ghost', text: 'One or more major versions behind the latest.' },
];

export default function App() {
  const { health, retry } = useHealth();
  const [slow, setSlow] = useState(false);
  const [skipped, setSkipped] = useState(false);

  // Only show the loader if the server is slow, to avoid a flash on fast loads.
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  const showLoader = slow && !skipped && health.status === 'loading';

  return (
    <>
      <NightSky />
      {showLoader && <CryptLoader onSkip={() => setSkipped(true)} />}

      <div
        className="mx-auto flex min-h-screen max-w-5xl flex-col px-5"
        inert={showLoader}
      >
        <header className="flex flex-wrap items-center justify-between gap-3 py-5">
          <p className="font-display text-2xl tracking-wide">Graveyard Shift</p>
          <StatusPill health={health} retry={retry} />
        </header>

        <main className="flex flex-col gap-24 pb-20">
          <motion.section
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="flex flex-col items-center gap-6 pt-20 text-center sm:pt-28"
          >
            <h1 className="font-display text-6xl text-primary drop-shadow-[0_0_25px_var(--primary)] sm:text-8xl">
              Gravedigger
            </h1>
            <p className="text-xl sm:text-2xl">
              Your night watch. Wake up to what died overnight.
            </p>
            <p className="max-w-xl text-muted">
              Find the dependencies in your project that are dead, dangerous or forgotten,
              and learn how to fix them.
            </p>

            <form
              className="mt-2 flex w-full max-w-xl flex-col gap-3 sm:flex-row"
              onSubmit={(event) => event.preventDefault()}
            >
              <label htmlFor="repo" className="sr-only">
                GitHub repository
              </label>
              <input
                id="repo"
                disabled
                placeholder="owner/repository"
                aria-describedby="dig-note"
                className="flex-1 rounded-xl border border-ink/20 bg-bg/80 px-4 py-3 font-mono text-sm placeholder:text-muted disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled
                aria-describedby="dig-note"
                className="rounded-xl bg-primary px-8 py-3 font-semibold text-bg disabled:cursor-not-allowed disabled:opacity-60"
              >
                Dig
              </button>
            </form>
            <p id="dig-note" className="text-sm text-muted">
              Live digging is still being built.{' '}
              <a href="#graveyard" className="text-primary underline hover:text-ink">
                See a sample graveyard
              </a>{' '}
              or{' '}
              <a href="#rehearsal" className="text-primary underline hover:text-ink">
                rehearse a dig
              </a>
            </p>
          </motion.section>

          <section aria-labelledby="signs-title">
            <h2
              id="signs-title"
              className="text-center font-display text-4xl sm:text-5xl"
            >
              Four ways to die
            </h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SIGNS.map((sign, i) => (
                <motion.li
                  key={sign.title}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className="rounded-2xl border border-ink/15 bg-surface/80 p-5 backdrop-blur"
                >
                  <span aria-hidden="true" className="text-3xl">
                    {sign.icon}
                  </span>
                  <h3 className="mt-3 text-lg font-semibold">{sign.title}</h3>
                  <p className="mt-1 text-sm text-muted">{sign.text}</p>
                </motion.li>
              ))}
            </ul>
          </section>

          <Graveyard />

          <Rehearsal />
        </main>

        <footer className="mt-auto border-t border-ink/15 py-6 text-center text-sm text-muted">
          Graveyard Shift Kit · open source under the MIT licence
        </footer>
      </div>
    </>
  );
}
