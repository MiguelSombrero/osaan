import type { CSSProperties } from 'react';
import { initials } from '@/components/layout/account';
import { cn } from '@/lib/cn';

// Home's drawings. All are decoration: the text beside each one says the same thing.
// The `grow-*` classes move them (globals.css); without motion they are drawn complete.

const level = (n: number) => `var(--rating-${n})`;

/** An animation's start, in seconds, for the drawings that grow as the page opens */
const after = (seconds: number) => ({ animationDelay: `${seconds}s` });

/** The part of an element's way into view over which it grows, in percent */
const range = (from: number, to: number) => ({ animationRange: `entry ${from}% cover ${to}%` }) as CSSProperties;

function Leaf({ x, y, size, angle, fill, className, style }: {
  x: number;
  y: number;
  size: number;
  angle: number;
  fill: string;
  className?: string;
  style?: CSSProperties;
}) {
  const r = size;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        className={className}
        style={style}
        d={`M0 0C${r * 0.4} ${-r * 0.7} ${r * 1.1} ${-r * 0.6} ${r * 1.5} 0C${r * 1.1} ${r * 0.6} ${r * 0.4} ${r * 0.7} 0 0Z`}
        fill={fill}
      />
    </g>
  );
}

const TREE_LEAVES = [
  [190, 470, -150, 1], [228, 430, -25, 2], [170, 350, -160, 3], [250, 300, -35, 4], [185, 250, -140, 5],
  [236, 190, -50, 1], [196, 150, -130, 2], [216, 95, -70, 3], [212, 90, -115, 4], [132, 330, -120, 5],
  [300, 262, -60, 1], [124, 224, -100, 2], [306, 150, -80, 3], [150, 120, -140, 4],
] as const;

const TREE_BRANCHES = [
  { d: 'M210 620C205 540 235 500 214 420C190 330 232 260 214 180C204 130 214 110 214 90', width: 9, delay: 0, seconds: 2.2 },
  { d: 'M214 420C180 370 150 380 132 330C122 290 135 250 124 224', width: 5, delay: 0.9, seconds: 1.4 },
  { d: 'M220 330C262 320 292 300 300 262C312 220 300 180 306 150', width: 5, delay: 1.3, seconds: 1.4 },
  { d: 'M214 200C190 170 160 170 150 120', width: 4, delay: 1.8, seconds: 1.2 },
];

/** The greeting's tree; it grows as the page opens, in under five seconds */
function Tree({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 620" className={className} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <g fill="none" stroke="var(--brand)" strokeLinecap="round">
        {TREE_BRANCHES.map((branch) => (
          <path
            key={branch.d}
            className="grow-draw"
            pathLength={1}
            d={branch.d}
            strokeWidth={branch.width}
            style={{ animationDelay: `${branch.delay}s`, animationDuration: `${branch.seconds}s` }}
          />
        ))}
      </g>
      {TREE_LEAVES.map(([x, y, angle, rating], i) => (
        <Leaf key={i} x={x} y={y} size={34 + (i % 3) * 8} angle={angle} fill={level(rating)} className="grow-pop" style={after(1.2 + i * 0.18)} />
      ))}
    </svg>
  );
}

/** A plant with one leaf per rating level, each in its level's colour */
function SkillPlant({ rating, className }: { rating: number; className?: string }) {
  const top = 278 - rating * 48;
  return (
    <svg viewBox="0 0 100 290" className={cn('grows', className)} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path
        className="scroll-draw"
        pathLength={1}
        d={`M50 280C42 220 58 150 50 ${top}`}
        fill="none"
        stroke="var(--brand)"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <path d="M14 282H86" stroke="var(--brand)" strokeWidth={4} strokeLinecap="round" />
      {Array.from({ length: rating }, (_, i) => (
        <Leaf key={i} x={50} y={278 - (i + 1) * 48} size={30} angle={i % 2 === 0 ? -28 : -152} fill={level(i + 1)} className="scroll-pop" />
      ))}
    </svg>
  );
}

/** A sprout in a pot, on the plum invitation */
function Seed({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 260" className={cn('grows', className)} aria-hidden="true">
      <path className="scroll-draw" pathLength={1} d="M150 200C150 160 148 140 150 100" fill="none" stroke="var(--accent)" strokeWidth={7} strokeLinecap="round" />
      <Leaf x={150} y={115} size={50} angle={-35} fill="var(--accent)" className="scroll-pop" />
      <Leaf x={150} y={145} size={44} angle={-148} fill="var(--brand-soft)" className="scroll-pop" />
      <path d="M80 200h140l-18 55H98Z" fill="none" stroke="var(--frame-text)" strokeWidth={5} strokeLinejoin="round" />
    </svg>
  );
}

/** An allocation as a vine with ten leaf places, one for each ten per cent */
function AllocationVine({ allocation, className }: { allocation: number; className?: string }) {
  return (
    <svg viewBox="0 0 620 100" className={cn('grows', className)} aria-hidden="true">
      <path className="scroll-draw" pathLength={1} d="M4 50C110 40 200 62 320 50S520 40 612 50" fill="none" stroke="var(--brand)" strokeWidth={4} strokeLinecap="round" />
      {Array.from({ length: 10 }, (_, i) => {
        const filled = i < allocation / 10;
        return (
          <g key={i} transform={`translate(${20 + i * 58} 50) rotate(${i % 2 === 0 ? -42 : 42})`}>
            <path
              className={filled ? 'scroll-pop' : undefined}
              style={filled ? range(i * 3, 10 + i * 1.5) : undefined}
              d="M0 0C14 -24 38 -22 52 0C38 22 14 24 0 0Z"
              fill={filled ? 'var(--brand)' : 'none'}
              stroke={filled ? 'var(--brand)' : 'var(--border-control)'}
              strokeWidth={2}
              strokeDasharray={filled ? undefined : '5 5'}
            />
          </g>
        );
      })}
    </svg>
  );
}

const PETALS = [0, 60, 120, 180, 240, 300];

/** A matching person as a flower in the colour of their level; `order` staggers the sprouting */
function PersonFlower({ name, rating, order, className }: { name: string; rating: number; order: number; className?: string }) {
  const height = 110 + ((order * 47) % 3) * 30;
  const at = (share: number) => height * share + 30;
  return (
    <svg
      viewBox={`0 0 100 ${height + 60}`}
      className={`grow-sprout ${className ?? ''}`}
      style={range(order * 3, 16 + order * 2)}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <path d={`M50 ${height + 60}C${36 + order * 7} ${height * 0.8} 62 ${height * 0.6} 50 50`} fill="none" stroke="var(--brand)" strokeWidth={5} />
      <path d={`M50 ${at(0.85)}C68 ${at(0.6)} 88 ${at(0.62)} 90 ${at(0.66)}C80 ${at(0.86)} 62 ${at(0.9)} 50 ${at(0.85)}Z`} fill="var(--brand)" />
      {PETALS.map((angle) => (
        <ellipse key={angle} cx={50} cy={22} rx={12} ry={22} fill={level(rating)} transform={`rotate(${angle} 50 44)`} />
      ))}
      <circle cx={50} cy={44} r={21} fill="var(--accent)" stroke="var(--brand)" strokeWidth={3} />
      <text x={50} y={50} textAnchor="middle" fontSize={17} fontWeight={500} fill="var(--accent-text)">
        {initials(name)}
      </text>
    </svg>
  );
}

/** A dashed plant standing for the matches that have no flower of their own */
function MorePlant({ count, className }: { count: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 200" className={`grow-sprout ${className ?? ''}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <g fill="none" stroke="var(--brand)" strokeWidth={4} strokeDasharray="7 9" strokeLinecap="round">
        <path d="M50 200C36 170 62 140 50 96" />
        <path d="M50 165C68 139 88 141 90 147C80 167 62 171 50 165Z" />
        {PETALS.map((angle) => (
          <ellipse key={angle} cx={50} cy={32} rx={14} ry={26} transform={`rotate(${angle} 50 58)`} />
        ))}
      </g>
      <circle cx={50} cy={58} r={30} fill="var(--brand)" />
      <text x={50} y={66} textAnchor="middle" fontSize={24} fontWeight={600} fill="var(--brand-text)">
        +{count}
      </text>
    </svg>
  );
}

/** Roots from each flower down to the skills that called them */
function Roots({ count, className }: { count: number; className?: string }) {
  const roots = Math.max(count, 1);
  return (
    <svg viewBox="0 0 600 80" className={cn('grows', className)} preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: roots }, (_, i) => {
        const x = ((i + 0.5) / roots) * 600;
        return (
          <path
            key={i}
            className="scroll-draw"
            pathLength={1}
            d={`M${x} 0C${x} 40 300 30 300 80`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2.5}
            strokeOpacity={count === 0 ? 0.4 : 1}
          />
        );
      })}
    </svg>
  );
}

export { AllocationVine, Leaf, MorePlant, PersonFlower, Roots, Seed, SkillPlant, Tree };
