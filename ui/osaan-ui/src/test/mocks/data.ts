import type { CompetenceProfile, EmployeeSearchResult } from '@/api/generated/competences/competences.schemas';
import type { GetSkillsResponse } from '@/api/generated/skills/skills.schemas';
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
    { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', skillName: 'Java', rating: 4 },
    { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', skillName: 'TypeScript', rating: 3 },
  ],
} satisfies CompetenceProfile;

export const mockEmployeeSearchResults = [
  {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    firstName: 'Jane',
    lastName: 'Smith',
    email: 'jane@example.com',
    matchedSkills: [],
  },
  {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
    firstName: 'Bob',
    lastName: 'Jones',
    email: 'bob@example.com',
    matchedSkills: [],
  },
] satisfies EmployeeSearchResult[];

export const mockSkillsResponse = {
  skills: [
    { id: '55555555-5555-4555-8555-555555555551', name: 'Java' },
    { id: '55555555-5555-4555-8555-555555555552', name: 'TypeScript' },
    { id: '55555555-5555-4555-8555-555555555553', name: 'React' },
  ],
  page: 0,
  size: 12,
  totalElements: 3,
  totalPages: 1,
  first: true,
  last: true,
} satisfies GetSkillsResponse;

export const mockSubscription = {
  id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  userId: 'user-1',
  email: 'anna@example.com',
  skill: 'python',
  rating: 3,
  createdAt: '2026-06-19T10:00:00Z',
} satisfies SubscriptionDto;
