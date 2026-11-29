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

export function createMockSkillsResponse(skills: SkillDto[] = mockSkills): GetSkillsResponse {
  return { skills };
}
