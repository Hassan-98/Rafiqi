import type { ReactNode } from 'react';
import { journeyOf } from '@/services/streakJourney';

/** Most beads drawn; a longer stretch scales (each bead a few days). */
const MAX_RING = 30;
const MAX_BAR = 14;

/** Bead states along a stretch: strung, today's (awaited), still ahead. */
function beads(current: number, pendingToday: boolean, max: number) {
  const j = journeyOf(current);
  // Past the last stage the ring is simply full.
  const n = j.next ? Math.min(j.total, max) : max;
  const filled = j.next ? Math.round((j.done / j.total) * n) : n;
  return { j, n, filled, awaiting: pendingToday && !!j.next && filled < n ? filled : -1 };
}

const STAR =
  'M12 1.5l2.6 4.2 4.8-1.1-1.1 4.8 4.2 2.6-4.2 2.6 1.1 4.8-4.8-1.1L12 22.5l-2.6-4.2-4.8 1.1 1.1-4.8L1.5 12l4.2-2.6-1.1-4.8 4.8 1.1z';

/**
 * «سبحة الأيام»: the chain as a ring of beads toward its next stage — a bead
 * for each day strung since the last stage, today's bead glowing while it is
 * still awaited, and an eight-point star where the next stage waits. The
 * number (or anything) sits in the middle.
 */
export function ChainRing({
  current,
  pendingToday = false,
  size = 64,
  children,
  onDark = false,
}: {
  current: number;
  /** Today's day is not in yet: its bead glows, waiting. */
  pendingToday?: boolean;
  size?: number;
  children?: ReactNode;
  onDark?: boolean;
}) {
  const { n, filled, awaiting, j } = beads(current, pendingToday, MAX_RING);
  const r = 42;
  const bead = Math.max(2.4, Math.min(5.2, (Math.PI * 2 * r) / n / 2.6));
  const at = (i: number) => {
    // Clockwise from the top; the last slot is the next stage's star.
    const a = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
    return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) };
  };
  const empty = onDark ? 'text-white/20' : 'text-black/[0.12] dark:text-white/[0.16]';
  return (
    <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="1" className={onDark ? 'stroke-white/15' : 'stroke-gold/25'} />
        {Array.from({ length: n }, (_, i) => {
          const { x, y } = at(i);
          const last = i === n - 1 && !!j.next;
          if (last) {
            const s = bead * 2.4;
            return (
              <path
                key={i}
                d={STAR}
                transform={`translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})`}
                className={i < filled ? 'text-gold' : onDark ? 'text-gold-light/70' : 'text-gold/70'}
                fill="currentColor"
              />
            );
          }
          if (i === awaiting) {
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={bead}
                fill="none"
                strokeWidth="1.6"
                className="stroke-gold motion-safe:animate-pulse"
              />
            );
          }
          return <circle key={i} cx={x} cy={y} r={i < filled ? bead : bead * 0.72} fill="currentColor" className={i < filled ? 'text-gold' : empty} />;
        })}
      </svg>
      <span className="relative flex flex-col items-center justify-center leading-none">{children}</span>
    </span>
  );
}

/** The same chain as a row of beads, for lists: strung, today's, ahead, then the star. */
export function ChainBar({ current, pendingToday = false, className = '' }: { current: number; pendingToday?: boolean; className?: string }) {
  const { n, filled, awaiting, j } = beads(current, pendingToday, MAX_BAR);
  return (
    <span className={['inline-flex items-center gap-[3px]', className].join(' ')} aria-hidden>
      {Array.from({ length: n }, (_, i) =>
        i === n - 1 && j.next ? (
          <svg key={i} viewBox="0 0 24 24" className={['w-3 h-3 shrink-0', i < filled ? 'text-gold' : 'text-gold/45'].join(' ')}>
            <path d={STAR} fill="currentColor" />
          </svg>
        ) : (
          <span
            key={i}
            className={[
              'w-[7px] h-[7px] rounded-full shrink-0',
              i < filled
                ? 'bg-gold'
                : i === awaiting
                  ? 'ring-[1.5px] ring-gold motion-safe:animate-pulse'
                  : 'bg-black/[0.1] dark:bg-white/[0.14]',
            ].join(' ')}
          />
        ),
      )}
    </span>
  );
}
