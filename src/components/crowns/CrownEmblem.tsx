import { memo, useId, useMemo } from 'react';
import { emblemLabel, emblemOf, topPeriod, type CrownPeriod, type Emblem, type Person } from '@/services/crowns';
import { useCrowns } from '@/services/leaderboard';
import { toArabicDigits } from '@/utils/arabicFormat';

/**
 * «التيجان» — three ranks you can tell apart even beside a name (owner
 * 2026-12-03: the week must read richer than the day, the month richer still):
 *   اليوم    a slim three-point circlet, plain gold, pearl tips
 *   الأسبوع  a taller five-point royal crown: facets, a jewelled band, the eight-point star
 *   الشهر    the sultan's crown: velvet cap under pearled arches, an orb and the
 *           crescent (the hilal opens the month), a broad band of gems, a slow sheen
 * Each is drawn at the same scale, so the higher crown is also the larger one.
 * Holding two crowns lights a halo behind the higher; all three («التاج الكامل»)
 * add the laurel and the turning rays. From 34 px the week wears the laurel and
 * the month its rays. A dominant lead (≥ 25% over #2) adds a twinkle.
 * Colours are tokens (gold-*, --crown-*), so every palette and mode works.
 * Drawn on a 48-unit grid; `size` px = 37 units (the week's crown ≈ `size`).
 */

const rad = (d: number) => (d * Math.PI) / 180;
const f = (n: number) => n.toFixed(2);
function star(n: number, outer: number, inner: number, cx: number, cy: number): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rad(-90 + (i * 180) / n);
    const r = i % 2 ? inner : outer;
    pts.push(`${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`);
  }
  return pts.join(' ');
}

interface Shape {
  body: string;
  band: string;
  /** The band's light top edge. */
  rim: string;
  tips: [number, number][];
  pearl: number;
  /** Content box (x y w h), tight around the crown. */
  box: readonly [number, number, number, number];
}

const DAY: Shape = {
  body: 'M14.4 32 L12.8 20.4 Q18.8 29.6 24 12.4 Q29.2 29.6 35.2 20.4 L33.6 32 Z',
  band: 'M13.8 30.8 Q24 33.4 34.2 30.8 L34.2 35.2 Q24 37.8 13.8 35.2 Z',
  rim: 'M14.6 31.8 Q24 34.2 33.4 31.8',
  tips: [[12.8, 20.4], [24, 12.4], [35.2, 20.4]],
  pearl: 1.6,
  box: [10.6, 10.2, 26.8, 28.2],
};
const ROYAL_BODY = 'M12.6 32 L11 19 Q14.3 28.4 17.5 15.6 Q20.8 27.2 24 11.4 Q27.2 27.2 30.5 15.6 Q33.7 28.4 37 19 L35.4 32 Z';
const ROYAL_TIPS: [number, number][] = [[11, 19], [17.5, 15.6], [24, 11.4], [30.5, 15.6], [37, 19]];
const WEEK: Shape = {
  body: ROYAL_BODY,
  band: 'M11.6 30.4 Q24 33.8 36.4 30.4 L36.4 36 Q24 39.4 11.6 36 Z',
  rim: 'M12.6 31.4 Q24 34.6 35.4 31.4',
  tips: ROYAL_TIPS,
  pearl: 1.75,
  box: [8.6, 4.4, 30.8, 35.6],
};
const MONTH: Shape = {
  body: ROYAL_BODY,
  band: 'M10.6 30 Q24 33.6 37.4 30 L37.4 37.6 Q24 41.2 10.6 37.6 Z',
  rim: 'M11.6 31 Q24 34.4 36.4 31',
  tips: ROYAL_TIPS,
  pearl: 1.85,
  box: [8.4, -2.6, 31.2, 44.6],
};
const SHAPE: Record<CrownPeriod, Shape> = { day: DAY, week: WEEK, month: MONTH };

// The month's velvet cap and the arches over it (left half; the right is its mirror).
const ARCH = [[11.2, 30.6], [11.2, 13.4], [17.4, 8.6], [24, 8.6]] as const;
const CAP = 'M11.2 30.6 C11.2 13.4 17.4 8.6 24 8.6 C30.6 8.6 36.8 13.4 36.8 30.6 Z';
const ARCH_PEARLS = [0.66, 0.88].flatMap((t) => {
  const u = 1 - t;
  const x = u ** 3 * ARCH[0][0] + 3 * u * u * t * ARCH[1][0] + 3 * u * t * t * ARCH[2][0] + t ** 3 * ARCH[3][0];
  const y = u ** 3 * ARCH[0][1] + 3 * u * u * t * ARCH[1][1] + 3 * u * t * t * ARCH[2][1] + t ** 3 * ARCH[3][1];
  return [[x, y], [48 - x, y]];
});

// The laurel: paired leaves along an arc from the bottom knot up the left side (mirrored for the right).
const LAUREL_C = { x: 24, y: 24.5, r: 20.6 };
const onArc = (deg: number) => [LAUREL_C.x + LAUREL_C.r * Math.cos(rad(deg)), LAUREL_C.y + LAUREL_C.r * Math.sin(rad(deg))];
const STEM = (() => {
  const [x1, y1] = onArc(100);
  const [x2, y2] = onArc(212);
  return `M${f(x1)} ${f(y1)} A${LAUREL_C.r} ${LAUREL_C.r} 0 0 1 ${f(x2)} ${f(y2)}`;
})();
const LEAVES = [108, 127, 146, 165, 184, 203].flatMap((deg, i) => {
  const [x, y] = onArc(deg);
  const along = deg + 90; // the stem's direction, growing upward
  const s = 1 - i * 0.05;
  return [
    { x, y, rot: along - 38, s },
    { x, y, rot: along + 34, s: s * 0.92 },
  ];
});
const TIP_LEAF = (() => {
  const [x, y] = onArc(212);
  return { x, y, rot: 212 + 90 - 4, s: 0.95 };
})();
const LEAF = 'M0 0 Q2.7 -1.55 5.6 0 Q2.7 1.55 0 0 Z';

/** Tapered rays around the crown's heart: many fine ones large, a few bold ones inline. */
const RAY_C = { x: 24, y: 21 };
function rays(n: number, r1: number, long: number, short: number, half: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const a = -90 + (i * 360) / n;
    const r2 = i % 2 ? short : long;
    const p = (r: number, d: number) => `${f(RAY_C.x + r * Math.cos(rad(d)))},${f(RAY_C.y + r * Math.sin(rad(d)))}`;
    return `${p(r1, a - half)} ${p(r2, a)} ${p(r1, a + half)}`;
  });
}
const RAYS_FINE = rays(40, 18, 30, 25.5, 2.1);
const RAYS_BOLD = rays(16, 19, 29.5, 25.5, 5.5);
const TWINKLE = 'M0 -5.2 Q1.1 -1.1 5.2 0 Q1.1 1.1 0 5.2 Q-1.1 1.1 -5.2 0 Q-1.1 -1.1 0 -5.2 Z';

const BOX_LAUREL = [-0.5, -0.5, 49, 49] as const;
const BOX_RAYS = [-6.5, -9.5, 61, 61] as const;
/** Size (px) from which the week wears its laurel and the month its rays. */
const FRAME_FROM = 34;

/** The smallest box holding all of `boxes`. */
function union(...boxes: (readonly [number, number, number, number])[]): [number, number, number, number] {
  const x = Math.min(...boxes.map((b) => b[0]));
  const y = Math.min(...boxes.map((b) => b[1]));
  const r = Math.max(...boxes.map((b) => b[0] + b[2]));
  const b = Math.max(...boxes.map((b) => b[1] + b[3]));
  return [x, y, r - x, b - y];
}

export interface CrownEmblemProps {
  emblem: Pick<Emblem, 'periods' | 'dominant'>;
  /** Px for 37 grid units — the week's crown is about this tall; the day's smaller, the month's taller. */
  size?: number;
  /** Sheen, twinkle and the turning rays (CSS; off under reduced motion). */
  animate?: boolean;
  className?: string;
}

export const CrownEmblem = memo(function CrownEmblem({ emblem, size = 16, animate = true, className = '' }: CrownEmblemProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (k: string) => `cr-${uid}-${k}`;
  const top = topPeriod(emblem.periods);
  const s = SHAPE[top];
  const full = emblem.periods.length === 3;
  const pair = emblem.periods.length === 2;
  const big = size >= FRAME_FROM;
  const laurel = full || (top === 'week' && big);
  const radiant = full || (top === 'month' && big);
  const box = union(s.box, ...(laurel ? [BOX_LAUREL] : []), ...(radiant ? [BOX_RAYS] : []), ...(pair ? [[2, -1, 44, 44] as const] : []));
  const unit = size / 37;
  const gold = `url(#${id('gold')})`;
  const week = top === 'week';
  const month = top === 'month';

  return (
    <svg
      viewBox={box.map(f).join(' ')}
      width={box[2] * unit}
      height={box[3] * unit}
      className={['shrink-0 overflow-visible', className].join(' ')}
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={id('gold')} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--color-gold-light)' }} />
          <stop offset="0.5" style={{ stopColor: 'var(--color-gold)' }} />
          <stop offset="1" style={{ stopColor: 'var(--color-gold-dark)' }} />
        </linearGradient>
        <linearGradient id={id('leaf')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--color-gold-light)' }} />
          <stop offset="1" style={{ stopColor: 'var(--color-gold-dark)' }} />
        </linearGradient>
        <radialGradient id={id('velvet')} cx="0.5" cy="0.25" r="0.85">
          <stop offset="0" style={{ stopColor: 'var(--crown-velvet)' }} />
          <stop offset="1" style={{ stopColor: 'var(--crown-velvet-deep)' }} />
        </radialGradient>
        <radialGradient id={id('halo')}>
          <stop offset="0.3" style={{ stopColor: 'var(--color-gold-light)', stopOpacity: 0.6 }} />
          <stop offset="1" style={{ stopColor: 'var(--color-gold-light)', stopOpacity: 0 }} />
        </radialGradient>
        <radialGradient id={id('ray')} gradientUnits="userSpaceOnUse" cx={RAY_C.x} cy={RAY_C.y} r="30">
          <stop offset="0.55" style={{ stopColor: 'var(--color-gold-light)', stopOpacity: 0.95 }} />
          <stop offset="1" style={{ stopColor: 'var(--color-gold)', stopOpacity: 0 }} />
        </radialGradient>
        <linearGradient id={id('sheen')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.5" stopColor="white" stopOpacity="0.85" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <clipPath id={id('clip')}>
          <path d={s.body} />
          <path d={s.band} />
        </clipPath>
        <mask id={id('moon')}>
          <circle cx="24" cy="1.2" r="3.1" fill="white" />
          <circle cx="24" cy="-0.2" r="2.6" fill="black" />
        </mask>
      </defs>

      {/* ── behind: rays (month / all three), halo (two or more crowns) ── */}
      {radiant ? (
        <g className={animate ? 'badge-spin' : undefined} fill={`url(#${id('ray')})`}>
          {(size >= 40 ? RAYS_FINE : RAYS_BOLD).map((pts, i) => (
            <polygon key={i} points={pts} />
          ))}
        </g>
      ) : null}
      {pair || full ? <circle cx="24" cy="23" r={full ? 27 : 21} fill={`url(#${id('halo')})`} className={animate ? 'badge-glow' : undefined} /> : null}

      {/* ── the laurel (the week from 34 px, all three always) ── */}
      {laurel ? (
        <g>
          {[0, 1].map((side) => (
            <g key={side} transform={side ? 'matrix(-1 0 0 1 48 0)' : undefined}>
              <path d={STEM} fill="none" stroke="var(--color-gold-dark)" strokeWidth="0.7" strokeLinecap="round" />
              {[...LEAVES, TIP_LEAF].map((l, i) => (
                <path
                  key={i}
                  d={LEAF}
                  transform={`translate(${f(l.x)} ${f(l.y)}) rotate(${l.rot.toFixed(1)}) scale(${f(l.s)})`}
                  fill={`url(#${id('leaf')})`}
                  stroke="var(--color-gold-dark)"
                  strokeWidth="0.35"
                />
              ))}
            </g>
          ))}
          <circle cx="24" cy="45.2" r="1.5" fill="var(--crown-gem-ruby)" stroke="var(--color-gold-dark)" strokeWidth="0.5" />
        </g>
      ) : null}

      <g strokeLinejoin="round" transform={laurel && month ? 'translate(24 24) scale(0.86) translate(-24 -24)' : undefined}>
        {/* ── the month: velvet cap, pearled arches, the orb and the hilal ── */}
        {month ? (
          <>
            <path d={CAP} fill={`url(#${id('velvet')})`} stroke="var(--color-gold-dark)" strokeWidth="0.6" />
            <path d={CAP.replace(' Z', '')} fill="none" stroke={gold} strokeWidth="1.5" strokeLinecap="round" />
            {ARCH_PEARLS.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="0.85" fill="var(--crown-pearl)" stroke="var(--color-gold-dark)" strokeWidth="0.3" />
            ))}
            <circle cx="24" cy="6.3" r="2.3" fill={gold} stroke="var(--color-gold-dark)" strokeWidth="0.5" />
            <path d="M21.8 6.3 H26.2" stroke="var(--color-gold-dark)" strokeWidth="0.4" />
            <rect x="19" y="-3" width="10" height="7" fill={gold} mask={`url(#${id('moon')})`} />
            <circle cx="24" cy="1.2" r="3.1" fill="none" stroke="var(--color-gold-dark)" strokeWidth="0.45" mask={`url(#${id('moon')})`} />
            <polygon points={star(5, 1.2, 0.52, 24, 0.1)} fill="var(--color-gold-light)" />
          </>
        ) : null}

        {/* ── the crown ── */}
        <path d={s.body} fill={gold} stroke="var(--color-gold-dark)" strokeWidth="0.75" />
        {/* facets: a fine light line from each inner tip down to the band */}
        {top !== 'day'
          ? s.tips.slice(1, -1).map(([x, y]) => (
              <path key={x} d={`M${x} ${y + 2.4} L${f(x + (24 - x) * 0.08)} 30.6`} stroke="var(--color-gold-light)" strokeWidth="0.5" strokeOpacity="0.6" strokeLinecap="round" />
            ))
          : null}
        <path d={s.band} fill={gold} stroke="var(--color-gold-dark)" strokeWidth="0.75" />
        <path d={s.rim} fill="none" stroke="var(--color-gold-light)" strokeWidth="0.55" strokeOpacity="0.9" />
        {s.tips.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={s.pearl}
            fill={month ? 'var(--crown-pearl)' : 'var(--color-gold-light)'}
            stroke="var(--color-gold-dark)"
            strokeWidth="0.5"
          />
        ))}

        {/* week: three gems and the eight-point star */}
        {week ? (
          <>
            <circle cx="17.3" cy="34.6" r="1.3" fill="var(--crown-gem-ruby)" stroke="var(--color-gold-dark)" strokeWidth="0.4" />
            <path d="M24 32.6 L26.2 34.9 L24 37.2 L21.8 34.9 Z" fill="var(--crown-gem-emerald)" stroke="var(--color-gold-dark)" strokeWidth="0.45" />
            <circle cx="30.7" cy="34.6" r="1.3" fill="var(--crown-gem-ruby)" stroke="var(--color-gold-dark)" strokeWidth="0.4" />
            <polygon points={star(8, 3, 1.6, 24, 7.9)} fill={gold} stroke="var(--color-gold-dark)" strokeWidth="0.4" />
          </>
        ) : null}

        {/* month: a broad band of gems between two rows of pearls */}
        {month ? (
          <>
            {[13.4, 16.9, 20.4, 27.6, 31.1, 34.6].map((x) => (
              <circle key={x} cx={x} cy={x < 15 || x > 33 ? 32.2 : 33.2} r="0.55" fill="var(--crown-pearl)" />
            ))}
            <circle cx="15.6" cy="35.4" r="1.05" fill="var(--crown-gem-emerald)" stroke="var(--color-gold-dark)" strokeWidth="0.35" />
            <circle cx="19.2" cy="36.1" r="1.5" fill="var(--crown-gem-ruby)" stroke="var(--color-gold-dark)" strokeWidth="0.4" />
            <path d="M24 33 L26.9 36.1 L24 39.2 L21.1 36.1 Z" fill="var(--crown-gem-emerald)" stroke="var(--color-gold-dark)" strokeWidth="0.45" />
            <path d="M23.1 34.6 L24 33.8 L24.7 34.7 Z" fill="white" fillOpacity="0.75" />
            <circle cx="28.8" cy="36.1" r="1.5" fill="var(--crown-gem-ruby)" stroke="var(--color-gold-dark)" strokeWidth="0.4" />
            <circle cx="32.4" cy="35.4" r="1.05" fill="var(--crown-gem-emerald)" stroke="var(--color-gold-dark)" strokeWidth="0.35" />
            {animate ? (
              <g clipPath={`url(#${id('clip')})`}>
                <polygon className="crown-sheen" points="9,6 16,6 11,42 4,42" fill={`url(#${id('sheen')})`} />
              </g>
            ) : null}
          </>
        ) : null}
      </g>

      {/* a dominant lead */}
      {emblem.dominant ? (
        <path
          d={TWINKLE}
          transform={`translate(${f(Math.min(box[0] + box[2] - 4, 41.5))} ${f(Math.max(box[1] + 4.5, 2))})`}
          fill="var(--color-gold-light)"
          stroke="var(--color-gold-dark)"
          strokeWidth="0.35"
          className={animate ? 'crown-twinkle' : undefined}
        />
      ) : null}
    </svg>
  );
});

/**
 * The emblem beside a name, with its «×٣» run and a tooltip / accessible name
 * («تاج الأسبوع · ٣ أسابيع متتالية»). `onAccent` for the teal hero cards.
 */
export function CrownMark({
  emblem,
  size = 16,
  onAccent = false,
  counter = true,
  className = '',
}: {
  emblem: Emblem;
  size?: number;
  onAccent?: boolean;
  /** false where the run is already spelled out beside it (the standing chip). */
  counter?: boolean;
  className?: string;
}) {
  const label = emblemLabel(emblem);
  return (
    <span role="img" aria-label={label} title={label} className={['inline-flex items-center gap-0.5 shrink-0 align-middle', className].join(' ')}>
      <CrownEmblem emblem={emblem} size={size} />
      {counter && emblem.streak ? (
        <span
          aria-hidden
          className={[
            // A quiet annotation beside the name, not a second headline (owner 2026-11-18).
            'font-counter font-semibold leading-none tabular-nums opacity-90',
            size >= 22 ? 'text-[10.5px]' : 'text-[9.5px]',
            onAccent ? 'text-gold-light' : 'text-gold-dark dark:text-gold-light',
          ].join(' ')}
        >
          ×{toArabicDigits(emblem.streak.n)}
        </span>
      ) : null}
    </span>
  );
}

/** A person's crowns right now (from the global board), or nothing. */
export function PersonCrown({ who, size, onAccent, className }: { who: Person; size?: number; onAccent?: boolean; className?: string }) {
  const crowns = useCrowns();
  const { name, tag, isMe } = who;
  const emblem = useMemo(() => emblemOf(crowns, { name, tag, isMe }), [crowns, name, tag, isMe]);
  return emblem ? <CrownMark emblem={emblem} size={size} onAccent={onAccent} className={className} /> : null;
}

/** My own crowns (Home greeting, «أنا»). */
export function useMyEmblem(): Emblem | null {
  const crowns = useCrowns();
  return useMemo(() => emblemOf(crowns, { name: null, tag: -1, isMe: true }), [crowns]);
}
