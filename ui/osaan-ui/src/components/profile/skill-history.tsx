'use client';

import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Leaf } from '@/components/home/art';
import { cn } from '@/lib/cn';
import type { RatingEntry } from '@/types/api';

// A day is a day in Finland, as competence-profile-service keeps the history
const TIME_ZONE = 'Europe/Helsinki';

type Change = 'up' | 'down' | 'same';

/** A change's direction, and whether the one before it went the same way */
function lastChange(entries: RatingEntry[]): { change: Change; several: boolean } {
  const [first, second, third] = entries.slice(-3).reverse().map((entry) => entry.rating);
  if (second === undefined) return { change: 'same', several: false };
  const change = first > second ? 'up' : 'down';
  return { change, several: third !== undefined && (change === 'up' ? second > third : second < third) };
}

// Straight for several changes one way, slanted for one, flat for none
const ARROWS = {
  up: 'M4 16 16 4M7 4h9v9',
  down: 'M4 4 16 16M16 7v9H7',
  upSeveral: 'M10 17V3M4 9l6-6 6 6',
  downSeveral: 'M10 3v14M4 11l6 6 6-6',
  same: 'M3 10h14',
};

/** A row's short sign of the last change */
function ChangeSign({ entries }: { entries: RatingEntry[] }) {
  const { t, i18n } = useTranslation();
  const { change, several } = lastChange(entries);
  const [previous, latest] = entries.length > 1 ? entries.slice(-2) : [undefined, entries[0]];
  const month = previous && latest.ratedAt ? new Date(latest.ratedAt) : null;
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: TIME_ZONE }).format(month!);

  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-brand" aria-hidden="true">
        <path
          d={ARROWS[several && change !== 'same' ? (`${change}Several` as const) : change]}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-sm">
        <span className="block font-medium">
          {previous
            ? t(change === 'up' ? 'history.rose' : 'history.fell', { from: previous.rating, to: latest.rating })
            : t('history.unchanged')}
          {several && <span className="sr-only">{t(change === 'up' ? 'history.severalRises' : 'history.severalFalls')}</span>}
        </span>
        {month && (
          <span className="block text-muted">
            {t('history.inMonth', { month: part({ month: 'long' }), year: part({ year: 'numeric' }) })}
          </span>
        )}
      </span>
    </span>
  );
}

const VINE_WIDTH = 132;
// The stem leans further right the higher the level
const stemX = (rating: number) => 14 + (rating - 1) * 22;
const LEAF_ANGLES = [-150, -30, 150, 30, -90];

/** One entry's piece of the vine: the stem to its neighbours, and a leaf for each level */
function VinePiece({ entry, newer, older }: { entry: RatingEntry; newer?: RatingEntry; older?: RatingEntry }) {
  const x = stemX(entry.rating);
  const midway = (other: RatingEntry) => stemX((entry.rating + other.rating) / 2);

  return (
    <span className="relative w-[132px] shrink-0 self-stretch" aria-hidden="true">
      {/* Stretches with a text that wraps, so the stem stays whole */}
      <svg viewBox={`0 0 ${VINE_WIDTH} 72`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <g fill="none" stroke="var(--brand)" strokeWidth={3.5} strokeLinecap="round">
          {newer && <path d={`M${x} 36C${x} 16 ${midway(newer)} 16 ${midway(newer)} 0`} />}
          {older ? (
            <path d={`M${x} 36C${x} 56 ${midway(older)} 56 ${midway(older)} 72`} />
          ) : (
            <path d={`M${x} 36V64M${x - 10} 66H${x + 10}`} />
          )}
        </g>
      </svg>
      <svg viewBox={`0 0 ${VINE_WIDTH} 72`} className="absolute top-1/2 h-[72px] w-full -translate-y-1/2 overflow-visible">
        {LEAF_ANGLES.slice(0, entry.rating).map((angle) => (
          <Leaf key={angle} x={x} y={36} size={13} angle={angle} fill={`var(--rating-${entry.rating})`} />
        ))}
        <circle cx={x} cy={36} r={5} fill="var(--brand)" />
      </svg>
    </span>
  );
}

/** The whole history as a vine that grows upwards: the newest is on top, each beside its text */
function HistoryVine({ entries, label }: { entries: RatingEntry[]; label: string }) {
  const { t, i18n } = useTranslation();
  const day = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: TIME_ZONE });
  const newestFirst = [...entries].reverse();

  return (
    <ol aria-label={label}>
      {newestFirst.map((entry, index) => {
        const older = newestFirst[index + 1];
        const step = !older ? t('history.start') : t(entry.rating > older.rating ? 'history.up' : 'history.down');
        return (
          <li key={entry.ratedAt ?? 'before'} className="flex min-h-18 items-center gap-2 md:gap-6">
            <VinePiece entry={entry} newer={newestFirst[index - 1]} older={older} />
            <span className="min-w-0 py-1 text-sm">
              <span className="block font-medium">
                {t('history.entry', { step, rating: entry.rating, level: t(`rating${entry.rating}`) })}
              </span>
              <span className="block text-muted">
                {entry.ratedAt ? day.format(new Date(entry.ratedAt)) : t('history.before')}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const ROW = 'grid w-full grid-cols-[minmax(0,1fr)_minmax(0,max-content)] items-center gap-x-4 gap-y-1 py-2 text-left @2xl:grid-cols-[minmax(0,10rem)_12rem_1fr_auto]';
const HOVER = '-mx-2 w-[calc(100%+1rem)] rounded-field px-2 hover:bg-tint';

/**
 * A skill's row where the history can be seen. Its sign has a place kept while the history is
 * read, so nothing moves when it arrives.
 */
function HistoryRow({ name, rating, entries }: { name: string; rating: ReactNode; entries?: RatingEntry[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const cells = (
    <>
      <span className="min-w-0 wrap-anywhere">{name}</span>
      {rating}
      {/* A line of its own on a phone, so the rating's width does not squeeze the sign */}
      <span className="col-span-2 flex flex-wrap items-center justify-between gap-x-4 @2xl:contents">
        <span className="flex min-h-10 items-center @2xl:col-start-3 @2xl:row-start-1">
          {entries && <ChangeSign entries={entries} />}
        </span>
        <span className="ml-auto text-sm font-medium text-action underline underline-offset-4 @2xl:col-start-4 @2xl:row-start-1 @2xl:w-28 @2xl:text-right">
          {entries && t(open ? 'history.hide' : 'history.show')}
        </span>
      </span>
    </>
  );

  if (!entries) return <div className={cn(ROW, HOVER)}>{cells}</div>;

  return (
    <>
      <button type="button" className={cn(ROW, HOVER)} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        {cells}
      </button>
      <div id={panelId} hidden={!open} className="pt-1 pb-4">
        <HistoryVine entries={entries} label={t('history.list', { skill: name })} />
      </div>
    </>
  );
}

export { HistoryRow };
