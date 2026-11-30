import type { AuthState } from '@/hooks/useAuth';
import type { GetSkillsResponse, SkillDto } from '@/api/generated/skills';

export const mockAdminUser: AuthState = {
  authenticated: true,
  roles: ['ADMIN', 'USER'],
  user: {
    name: 'Admin User',
    email: 'admin@example.com',
    username: 'admin',
    firstName: 'Admin',
    lastName: 'User',
  },
};

export const mockRegularUser: AuthState = {
  authenticated: true,
  roles: ['USER'],
  user: {
    name: 'Regular User',
    email: 'user@example.com',
    username: 'user',
    firstName: 'Regular',
    lastName: 'User',
  },
};

export const mockUnauthenticated: AuthState = {
  authenticated: false,
};

// Auth disabled state (for local development without Keycloak)
export const mockAuthDisabled: AuthState = {
  authenticated: false,
  authDisabled: true,
};

// Mock skills data
export const mockSkills: SkillDto[] = [
  { id: '1', name: 'TypeScript' },
  { id: '2', name: 'React' },
  { id: '3', name: 'Java' },
  { id: '4', name: 'Spring Boot' },
  { id: '5', name: 'Kubernetes' },
  { id: '6', name: 'PostgreSQL' },
];

/** One page of `skills`, with the paging metadata skill-catalog-service sends. */
export function createMockSkillsResponse(
  skills: SkillDto[] = mockSkills,
  page = 0,
  size = 20
): GetSkillsResponse {
  const totalPages = Math.ceil(skills.length / size);
  return {
    skills: skills.slice(page * size, (page + 1) * size),
    page,
    size,
    totalElements: skills.length,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
  };
}
