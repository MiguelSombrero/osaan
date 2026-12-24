import type { SkillDto } from '@/api/generated/skills/skills.schemas';
import type {
  ColleagueProfile as GeneratedColleagueProfile,
  CompetenceDetail,
  EmployeeSearchResult as GeneratedEmployeeSearchResult,
  RecentRating as GeneratedRecentRating,
  RatedSkill as GeneratedRatedSkill,
  RatingHistory as GeneratedRatingHistory,
} from '@/api/generated/competences/competences.schemas';
import type { ConditionDto, SubscriptionDto } from '@/api/generated/subscriptions/subscriptions.schemas';

// The services' specs leave every response field optional, although the services always send
// the ones the screens show. These types are the generated ones with those fields required, and
// the guards pass on only the items that have them, so a component never renders a half item.

type Complete<T, K extends keyof T> = T & { [P in K]-?: NonNullable<T[P]> };

export type Skill = Complete<SkillDto, 'id'>;
export type Competence = Complete<CompetenceDetail, 'id' | 'skillName' | 'rating'>;
export type ColleagueProfile = Omit<
  Complete<GeneratedColleagueProfile, 'firstName' | 'lastName' | 'email'>,
  'competences'
> & { competences: Competence[] };
export type RecentRating = Complete<
  GeneratedRecentRating,
  'employeeId' | 'firstName' | 'lastName' | 'skillId' | 'skillName' | 'rating' | 'ratedAt'
>;
export type SubscriptionCondition = Complete<ConditionDto, 'skillId' | 'skillName' | 'minRating'>;
export type Subscription = Omit<Complete<SubscriptionDto, 'id' | 'createdAt'>, 'conditions'> & {
  conditions: SubscriptionCondition[];
};
type RatedSkill = Complete<GeneratedRatedSkill, 'skillId' | 'skillName' | 'rating'>;
export type EmployeeSearchResult = Omit<
  Complete<GeneratedEmployeeSearchResult, 'id' | 'firstName' | 'lastName'>,
  'skills'
> & { skills: RatedSkill[] };

const has = <T extends object, K extends keyof T>(item: T, ...keys: K[]) =>
  keys.every((key) => item[key] !== undefined && item[key] !== null);

export const isSkill = (skill: SkillDto): skill is Skill => has(skill, 'id');

export const isCompetence = <T extends CompetenceDetail>(competence: T): competence is T & Competence =>
  has(competence, 'id', 'skillName', 'rating');

export interface RatingEntry {
  rating: number;
  /** Null for a rating set before times were kept */
  ratedAt: string | null;
}

/** Each competence's history, oldest first, keyed by the competence's id */
export function toRatingHistories(histories: GeneratedRatingHistory[] | undefined): Map<string, RatingEntry[]> {
  return new Map(
    (histories ?? []).flatMap(({ competenceId, ratings }) => {
      const entries = (ratings ?? []).flatMap(({ rating, ratedAt }) =>
        rating === undefined ? [] : [{ rating, ratedAt: ratedAt ?? null }]
      );
      return competenceId && entries.length > 0 ? [[competenceId, entries] as const] : [];
    })
  );
}

/** The colleague's profile with its complete competences, or none without a name and an email */
export function toColleagueProfile(profile: GeneratedColleagueProfile | undefined): ColleagueProfile | undefined {
  if (!profile || !has(profile, 'firstName', 'lastName', 'email')) return undefined;
  return {
    ...profile,
    firstName: profile.firstName!,
    lastName: profile.lastName!,
    email: profile.email!,
    competences: (profile.competences ?? []).filter(isCompetence),
  };
}

export const isRecentRating = (rating: GeneratedRecentRating): rating is RecentRating =>
  has(rating, 'employeeId', 'firstName', 'lastName', 'skillId', 'skillName', 'rating', 'ratedAt');

const isCondition = (condition: ConditionDto): condition is SubscriptionCondition =>
  has(condition, 'skillId', 'skillName', 'minRating');

export const isSubscription = (subscription: SubscriptionDto): subscription is Subscription =>
  has(subscription, 'id', 'createdAt') &&
  !!subscription.conditions?.length &&
  subscription.conditions.every(isCondition);

/** The search results that have an id and a name, with their complete skills, in the order the service gave. */
export function toEmployeeSearchResults(results: GeneratedEmployeeSearchResult[] | undefined): EmployeeSearchResult[] {
  return (results ?? []).flatMap((result) =>
    has(result, 'id', 'firstName', 'lastName')
      ? [
          {
            ...result,
            id: result.id!,
            firstName: result.firstName!,
            lastName: result.lastName!,
            skills: (result.skills ?? []).filter((skill): skill is RatedSkill =>
              has(skill, 'skillId', 'skillName', 'rating')
            ),
          },
        ]
      : []
  );
}
