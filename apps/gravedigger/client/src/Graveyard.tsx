import { CandleMeter, SeverityBadge } from '@gsk/ui';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import {
  SAMPLE_GRAVES,
  SAMPLE_SCORE,
  SAMPLE_TOTAL_CHECKED,
  type Grave,
} from '../../shared/sample-graves';

// Worse problems get taller stones.
const HEIGHT = { doom: 'h-60', omen: 'h-52', whisper: 'h-44' };
const EDGE = {
  doom: 'border-t-doom',
  omen: 'border-t-omen',
  whisper: 'border-t-whisper',
};

function Tombstone({
  grave,
  index,
  selected,
  onSelect,
}: {
  grave: Grave;
  index: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <motion.li
      className="flex items-end"
      initial={{ y: 80, opacity: 0 }}
      whileInView={{ y: 0, opacity: 1 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.15, type: 'spring', stiffness: 90 }}
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-t-[5rem] rounded-b-md border border-t-4 border-ink/15 bg-gradient-to-b from-surface to-bg p-4 shadow-2xl transition hover:-translate-y-2 hover:from-primary/25 aria-pressed:-translate-y-2 aria-pressed:from-primary/35 ${HEIGHT[grave.severity]} ${EDGE[grave.severity]}`}
      >
        <span className="font-display text-2xl text-muted">R.I.P.</span>
        <span className="font-mono text-sm font-semibold break-all">{grave.name}</span>
        <span className="text-xs text-muted">
          v{grave.version} · {grave.status}
        </span>
        <SeverityBadge severity={grave.severity} />
      </button>
    </motion.li>
  );
}

function Details({ grave }: { grave: Grave }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');

  const copy = () =>
    navigator.clipboard.writeText(grave.fix).then(
      () => setCopied('done'),
      () => setCopied('failed'),
    );

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className="rounded-2xl border border-ink/15 bg-surface/90 p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-mono text-lg font-semibold">{grave.name}</h3>
        <SeverityBadge severity={grave.severity} />
        <span className="text-sm text-muted">Risk score {grave.score}/100</span>
      </div>
      <p className="mt-3">{grave.epitaph}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <code className="flex-1 overflow-x-auto rounded-lg bg-bg px-4 py-3 font-mono text-sm text-alive">
          {grave.fix}
        </code>
        <button
          type="button"
          onClick={copy}
          className="cursor-pointer rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-bg hover:brightness-110"
        >
          <span aria-live="polite">
            {copied === 'done'
              ? 'Copied'
              : copied === 'failed'
                ? 'Copy failed'
                : 'Copy fix'}
          </span>
        </button>
      </div>
    </motion.article>
  );
}

export function Graveyard() {
  const [selected, setSelected] = useState(SAMPLE_GRAVES[0]!);

  return (
    <section id="graveyard" aria-labelledby="graveyard-title" className="scroll-mt-8">
      <div className="text-center">
        <h2 id="graveyard-title" className="font-display text-4xl sm:text-5xl">
          A sample graveyard
        </h2>
        <p className="mt-2 text-muted">
          Invented packages that show what a report looks like. Pick a tombstone.
        </p>
      </div>

      <div className="mt-10 grid items-center gap-10 lg:grid-cols-[1fr_14rem]">
        <ul className="grid grid-cols-2 items-end gap-4 border-b-4 border-ink/20 sm:grid-cols-4">
          {SAMPLE_GRAVES.map((grave, i) => (
            <Tombstone
              key={grave.name}
              grave={grave}
              index={i}
              selected={grave.name === selected.name}
              onSelect={() => setSelected(grave)}
            />
          ))}
        </ul>
        <div>
          <CandleMeter score={SAMPLE_SCORE} label="Zombie score" />
          <p className="mt-2 text-center text-xs text-muted">
            Average risk across {SAMPLE_TOTAL_CHECKED} packages. Lower is healthier.
          </p>
        </div>
      </div>

      <div className="mt-8" aria-live="polite">
        <AnimatePresence mode="wait">
          <Details key={selected.name} grave={selected} />
        </AnimatePresence>
      </div>
    </section>
  );
}
