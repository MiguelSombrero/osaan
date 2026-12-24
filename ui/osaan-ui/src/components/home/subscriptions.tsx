'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { RatingBar } from '@/components/ui/rating-bar';
import { useSubscriptionMatches } from '@/hooks/use-subscriptions';
import { toEmployeeSearchResults, type EmployeeSearchResult, type Subscription } from '@/types/api';
import { MorePlant, PersonFlower, Roots } from './art';
import { HomeSection, LoadFailed } from './section';

/** How many matches get a flower; the dashed plant stands for the rest */
const SHOWN = 5;

const PLANT = 'h-24 w-20 md:h-44 md:w-28';

function Person({ person, subscription, order }: { person: EmployeeSearchResult; subscription: Subscription; order: number }) {
  const name = `${person.firstName} ${person.lastName}`;
  const [condition] = subscription.conditions;
  const rating = person.skills.find((skill) => skill.skillId === condition.skillId)?.rating ?? condition.minRating;

  return (
    <li className="flex w-24 flex-col items-center text-center md:w-28">
      <PersonFlower name={name} rating={rating} order={order} className={PLANT} />
      {/* The first name fits under the flower; the link's name is the whole one */}
      <Link
        href={`/profile/${person.id}`}
        aria-label={name}
        className="max-w-full truncate py-1 text-sm font-medium text-action underline underline-offset-4"
      >
        {person.firstName}
      </Link>
    </li>
  );
}

/** One subscription: its skills in the soil, and those who match it growing above */
function SubscriptionBed({ subscription }: { subscription: Subscription }) {
  const { t } = useTranslation();
  const { data, isError, isPending } = useSubscriptionMatches(subscription);
  const matches = toEmployeeSearchResults(data);
  const rest = matches.length - Math.min(matches.length, SHOWN);
  const href = `/manager?subscription=${subscription.id}`;
  const conditions = subscription.conditions
    .map((condition) => `${condition.skillName} ${t('atLeastLevel', { level: condition.minRating })}`)
    .join(', ');

  // A count that could not be read is not a count of nobody
  const open = isError
    ? t('openSearchUnknown')
    : isPending
      ? t('openSearch')
      : t('openSearchCount', { count: matches.length });

  return (
    <li>
      {/* The height is there before the matches are, so that nothing moves as they arrive */}
      <div className="flex h-72 flex-col justify-end md:h-56">
        {!isPending && !isError && matches.length === 0 && (
          <p className="pb-6 text-center italic text-muted">{t('noMatchesYet')}</p>
        )}
        <ul className="flex flex-wrap items-end justify-center gap-x-2 md:gap-x-10">
          {matches.slice(0, SHOWN).map((person, order) => (
            <Person key={person.id} person={person} subscription={subscription} order={order} />
          ))}
          {rest > 0 && (
            <li className="flex w-24 flex-col items-center md:w-28">
              <Link href={href} aria-label={t('moreMatches', { count: rest })} className="block rounded-md pb-7">
                <MorePlant count={rest} className={PLANT} />
              </Link>
            </li>
          )}
        </ul>
      </div>
      <div className="on-frame wrap-anywhere rounded-b-[3rem] border-t-8 border-action bg-frame px-4 pb-8 text-center text-frame-text">
        <Roots count={Math.min(matches.length, SHOWN)} className="h-20 w-full" />
        <ul className="flex flex-wrap justify-center gap-4">
          {subscription.conditions.map((condition) => (
            <li key={condition.skillId} className="flex max-w-full flex-wrap items-center justify-center gap-3 rounded-full bg-background px-5 py-2.5 font-display text-lg font-semibold text-foreground">
              <span className="break-words">{condition.skillName}</span>
              <RatingBar rating={condition.minRating} />
            </li>
          ))}
        </ul>
        <Link href={href} className="mt-4 inline-block py-1 font-medium text-accent underline underline-offset-4">
          {open}
          <span className="sr-only">, {conditions}</span>
        </Link>
      </div>
    </li>
  );
}

/** The manager's subscriptions, each with the people who match it now */
function Subscriptions({ subscriptions, error, onRetry }: { subscriptions: Subscription[]; error?: string; onRetry: () => void }) {
  const { t } = useTranslation();

  return (
    <HomeSection title={t('yourSubscriptions')} link={{ href: '/manager', label: t('manageSubscriptions') }}>
      {error && <LoadFailed message={error} onRetry={onRetry} />}
      {!error && subscriptions.length === 0 && <p className="text-muted">{t('noSubscriptionsYet')}</p>}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-24">
        {subscriptions.map((subscription) => (
          <SubscriptionBed key={subscription.id} subscription={subscription} />
        ))}
      </ul>
    </HomeSection>
  );
}

export { Subscriptions };
