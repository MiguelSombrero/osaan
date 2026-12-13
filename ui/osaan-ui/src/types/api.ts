import type { SkillDto } from '@/api/generated/skills/skills.schemas';
import type {
  CompetenceDetail,
  EmployeeSearchResult as GeneratedEmployeeSearchResult,
  RecentRating as GeneratedRecentRating,
  MatchedSkill as GeneratedMatchedSkill,
} from '@/api/generated/competences/competences.schemas';
import type { SubscriptionDto } from '@/api/generated/subscriptions/subscriptions.schemas';

// The services' specs leave every response field optional, although the services always send
// the ones the screens show. These types are the generated ones with those fields required, and
// the guards pass on only the items that have them, so a component never renders a half item.

type Complete<T, K extends keyof T> = T & { [P in K]-?: NonNullable<T[P]> };

export type Skill = Complete<SkillDto, 'id'>;
export type Competence = Complete<CompetenceDetail, 'id' | 'skillName' | 'rating'>;
export type RecentRating = Complete<
  GeneratedRecentRating,
  'employeeId' | 'firstName' | 'lastName' | 'skillId' | 'skillName' | 'rating' | 'ratedAt'
>;
export type Subscription = Complete<SubscriptionDto, 'id' | 'skillId' | 'skillName' | 'rating' | 'createdAt'>;
type MatchedSkill = Complete<GeneratedMatchedSkill, 'skillId' | 'skillName' | 'rating'>;
export type EmployeeSearchResult = Omit<
  Complete<GeneratedEmployeeSearchResult, 'id' | 'firstName' | 'lastName'>,
  'matchedSkills'
> & { matchedSkills: MatchedSkill[] };

const has = <T extends object, K extends keyof T>(item: T, ...keys: K[]) =>
  keys.every((key) => item[key] !== undefined && item[key] !== null);

export const isSkill = (skill: SkillDto): skill is Skill => has(skill, 'id');

export const isCompetence = (competence: CompetenceDetail): competence is Competence =>
  has(competence, 'id', 'skillName', 'rating');

export const isRecentRating = (rating: GeneratedRecentRating): rating is RecentRating =>
  has(rating, 'employeeId', 'firstName', 'lastName', 'skillId', 'skillName', 'rating', 'ratedAt');

export const isSubscription = (subscription: SubscriptionDto): subscription is Subscription =>
  has(subscription, 'id', 'skillId', 'skillName', 'rating', 'createdAt');

/** The search results that have an id and a name, with their complete matched skills. */
export function toEmployeeSearchResults(results: GeneratedEmployeeSearchResult[] | undefined): EmployeeSearchResult[] {
  return (results ?? []).flatMap((result) =>
    has(result, 'id', 'firstName', 'lastName')
      ? [
          {
            ...result,
            id: result.id!,
            firstName: result.firstName!,
            lastName: result.lastName!,
            matchedSkills: (result.matchedSkills ?? []).filter((skill): skill is MatchedSkill =>
              has(skill, 'skillId', 'skillName', 'rating')
            ),
          },
        ]
      : []
  );
}
