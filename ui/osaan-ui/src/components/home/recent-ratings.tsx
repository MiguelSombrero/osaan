'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { RatingBar } from '@/components/ui/rating-bar';
import { ratedDay } from '@/lib/rated-day';
import type { RecentRating } from '@/types/api';
import { SkillPlant } from './art';
import { HomeSection, LoadFailed } from './section';

function RatingRow({ rating, now }: { rating: RecentRating; now: Date }) {
  const { t, i18n } = useTranslation();
  const name = `${rating.firstName} ${rating.lastName}`;

  return (
    <li className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-4 border-b-2 border-line py-6 md:grid-cols-[6rem_1fr] md:gap-10">
      <SkillPlant rating={rating.rating} className="h-24 w-full md:h-36" />
      <div className="min-w-0 wrap-anywhere">
        <p className="font-display text-xl font-medium text-brand md:text-3xl">
          <Link href={`/profile/${rating.employeeId}`} className="text-action underline underline-offset-4">
            {name}
          </Link>{' '}
          {t('updatedSkill')} {rating.skillName}
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <RatingBar rating={rating.rating} />
          <span aria-hidden="true">{t(`rating${rating.rating}`)}</span>
          <time dateTime={rating.ratedAt}>{ratedDay(new Date(rating.ratedAt), now, i18n.language, t)}</time>
        </p>
      </div>
    </li>
  );
}

interface RecentRatingsProps {
  ratings: RecentRating[];
  error?: string;
  onRetry: () => void;
  isManager: boolean;
}

/** Who among the colleagues has rated a skill lately */
function RecentRatings({ ratings, error, onRetry, isManager }: RecentRatingsProps) {
  const { t } = useTranslation();
  const now = new Date();

  return (
    <HomeSection title={t('recentRatings')} link={isManager ? { href: '/manager', label: t('findTalent') } : undefined}>
      {error && <LoadFailed message={error} onRetry={onRetry} />}
      {!error && ratings.length === 0 && <p className="text-muted">{t('noRecentRatings')}</p>}
      <ul className="mx-auto max-w-4xl">
        {ratings.map((rating) => (
          <RatingRow key={`${rating.employeeId}-${rating.skillId}`} rating={rating} now={now} />
        ))}
      </ul>
    </HomeSection>
  );
}

export { RecentRatings };
