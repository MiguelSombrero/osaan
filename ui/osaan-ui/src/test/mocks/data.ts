import type { CompetenceProfile, EmployeeSearchResultResponse as EmployeeSearchResult } from '@/api/generated/competences/competences.schemas';
import type { SubscriptionDto } from '@/api/generated/subscriptions/subscriptions.schemas';

// Explicit answers for tests that assert on what they render, shaped by the generated types.

export const MOCK_EMPLOYEE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

export const mockCompetenceProfile = {
  employee: {
    id: MOCK_EMPLOYEE_ID,
    firstName: 'Matti',
    lastName: 'Meikäläinen',
    email: 'matti@example.com',
  },
  competences: [
    { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', skillName: 'Java', rating: 4, approved: true },
    { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', skillName: 'TypeScript', rating: 3, approved: true },
  ],
} satisfies CompetenceProfile;

export const mockEmployeeSearchResults = [
  {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    firstName: 'Jane',
    lastName: 'Smith',
    email: 'jane@example.com',
    score: 1,
    skills: [],
  },
  {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
    firstName: 'Bob',
    lastName: 'Jones',
    email: 'bob@example.com',
    score: 1,
    skills: [],
  },
] satisfies EmployeeSearchResult[];

export const mockSubscription = {
  id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  userId: 'user-1',
  email: 'anna@example.com',
  conditions: [{ skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', skillName: 'Python', minRating: 3 }],
  createdAt: '2026-06-19T10:00:00Z',
} satisfies SubscriptionDto;
