import { CandleMeter, SeverityBadge } from '@gsk/ui';
import { motion } from 'motion/react';
import { useState } from 'react';
import { GraveDrawer } from './GraveDrawer';
import type { Grave } from './graves';

// Worse problems get taller stones.
const HEIGHT = { doom: 'min-h-60', omen: 'min-h-52', whisper: 'min-h-44' };
const EDGE = {
  doom: 'border-t-doom',
  omen: 'border-t-omen',
  whisper: 'border-t-whisper',
};

function Tombstone({
  grave,
  index,
  onSelect,
}: {
  grave: Grave;
  index: number;
  onSelect: () => void;
}) {
  return (
    <motion.li
      className="flex items-end border-b-4 border-ink/20"
      initial={{ y: 80, opacity: 0 }}
      whileInView={{ y: 0, opacity: 1 }}
      viewport={{ once: true }}
      // Stagger only the first stones, so long lists do not keep you waiting.
      transition={{ delay: Math.min(index, 8) * 0.1, type: 'spring', stiffness: 90 }}
    >
      <button
        type="button"
        aria-haspopup="dialog"
        title={grave.epitaph}
        onClick={onSelect}
        className={`flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-t-[5rem] rounded-b-md border border-t-4 border-ink/15 bg-gradient-to-b from-surface to-bg px-3 py-5 shadow-2xl transition hover:-translate-y-2 hover:from-primary/30 ${HEIGHT[grave.severity]} ${EDGE[grave.severity]}`}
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

export function Graveyard({
  graves,
  score,
  checked,
}: {
  graves: Grave[];
  score: number;
  checked: number;
}) {
  const [selected, setSelected] = useState<Grave | null>(null);

  return (
    <>
      <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_14rem]">
        <div className="lg:order-2">
          <CandleMeter score={score} label="Zombie score" />
          <p className="mt-2 text-center text-xs text-muted">
            Average risk across {checked} {checked === 1 ? 'package' : 'packages'}.
            Healthy ones count as 0. Lower is better.
          </p>
        </div>
        {graves.length > 0 ? (
          <ul className="grid grid-cols-2 items-stretch gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4">
            {graves.map((grave, i) => (
              <Tombstone
                key={grave.name}
                grave={grave}
                index={i}
                onSelect={() => setSelected(grave)}
              />
            ))}
          </ul>
        ) : (
          <p className="self-center rounded-2xl border border-alive/40 bg-surface/80 p-8 text-center">
            <span aria-hidden="true" className="block text-4xl">
              🌱
            </span>
            No bodies here.{' '}
            {checked === 0 ? 'There were no packages to check.' : 'Nothing was found.'}
          </p>
        )}
      </div>
      {selected && <GraveDrawer grave={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
