import type { RatingHistory, RatingHistoryEntry } from '@/api/generated/competences/competences.schemas';

export type { SkillDto as Skill } from '@/api/generated/skills/skills.schemas';
export type {
  CompetenceDetailResponse as Competence,
  ColleagueProfileResponse as ColleagueProfile,
  RecentRatingResponse as RecentRating,
  EmployeeSearchResultResponse as EmployeeSearchResult,
  RatingHistoryEntry as RatingEntry,
} from '@/api/generated/competences/competences.schemas';
export type {
  ConditionDto as SubscriptionCondition,
  SubscriptionDto as Subscription,
} from '@/api/generated/subscriptions/subscriptions.schemas';

/** Each competence's history, oldest first, keyed by the competence's id */
export function toRatingHistories(histories: RatingHistory[] | undefined): Map<string, RatingHistoryEntry[]> {
  return new Map((histories ?? []).map(({ competenceId, ratings }) => [competenceId, ratings]));
}
