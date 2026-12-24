'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { initials } from '@/components/layout/account';
import { RatingBar } from '@/components/ui/rating-bar';
import { useRecentRatings } from '@/hooks/use-competences';
import { apiErrorMessage } from '@/lib/api-error-message';
import { ratedDay } from '@/lib/rated-day';
import { isRecentRating, type RecentRating } from '@/types/api';
import type { Rating } from '@/types/rating';
import { HomeCard, LoadFailed } from './home-card';

function RatingRow({ rating, now }: { rating: RecentRating; now: Date }) {
  const { t, i18n } = useTranslation();
  const name = `${rating.firstName} ${rating.lastName}`;
  const ratedAt = new Date(rating.ratedAt);

  return (
    <li className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[auto_1fr_auto]">
      <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-accent text-xs font-medium text-accent-text">
        {initials(name)}
      </span>
      <div className="min-w-0 break-words">
        <p>
          <Link href={`/profile/${rating.employeeId}`} className="font-medium text-action underline underline-offset-4">
            {name}
          </Link>{' '}
          {t('updatedSkill')}{' '}
          <span className="font-medium">{rating.skillName}</span>
        </p>
        <time dateTime={rating.ratedAt} className="block text-sm text-muted">
          {ratedDay(ratedAt, now, i18n.language, t)}
        </time>
      </div>
      <span className="col-start-2 flex items-center gap-2 text-sm text-muted sm:col-start-3">
        <RatingBar rating={rating.rating as Rating} />
        {/* The bar's own name already says the level */}
        <span aria-hidden="true" className="min-w-22">
          {t(`rating${rating.rating}`)}
        </span>
      </span>
    </li>
  );
}

/** Who among the colleagues has rated a skill lately */
function RecentRatings({ isManager }: { isManager: boolean }) {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useRecentRatings();
  const ratings = (data ?? []).filter(isRecentRating);
  const now = new Date();

  return (
    <HomeCard title={t('recentRatings')} link={isManager ? { href: '/manager', label: t('findTalent') } : undefined}>
      {/* There before its text, so that the text is announced */}
      <p role="status" className="text-sm text-muted">
        {isPending ? t('loading') : !error && ratings.length === 0 ? t('noRecentRatings') : ''}
      </p>
      {error && <LoadFailed message={apiErrorMessage(error, t)} onRetry={() => void refetch()} />}
      <ul className="divide-y divide-line">
        {ratings.map((rating) => (
          <RatingRow key={`${rating.employeeId}-${rating.skillId}`} rating={rating} now={now} />
        ))}
      </ul>
    </HomeCard>
  );
}

export { RecentRatings };
