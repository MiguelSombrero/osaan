import type { AuthState } from '@/hooks/useAuth';
import {
  getCreateSkillMockHandler,
  getDeleteSkillMockHandler,
} from '@/api/generated/admin-skills/admin-skills.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import type { GetSkillsResponse, SkillDto } from '@/api/generated/skills/skills.schemas';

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

export const mockSkills: SkillDto[] = [
  { id: '1', name: 'TypeScript' },
  { id: '2', name: 'React' },
  { id: '3', name: 'Java' },
  { id: '4', name: 'Spring Boot' },
  { id: '5', name: 'Kubernetes' },
  { id: '6', name: 'PostgreSQL' },
];

/**
 * The generated skill handlers, overridden to work on one list like skill-catalog-service:
 * GET filters, sorts and pages it, POST adds to it and DELETE removes from it.
 * Use with server.use(...skillsBackedBy(skills)).
 */
export function skillsBackedBy(skills: SkillDto[]) {
  const list = [...skills];
  return [
    getGetSkillsMockHandler(({ request }) => skillsPage(list, new URL(request.url))),
    getCreateSkillMockHandler(async ({ request }) => {
      const skill: SkillDto = { ...(await request.json()), id: crypto.randomUUID() };
      list.push(skill);
      return skill;
    }),
    getDeleteSkillMockHandler(({ params }) => {
      const index = list.findIndex(s => s.id === params.skillId);
      if (index >= 0) list.splice(index, 1);
      // The handler answers 204, so MSW sends no body
      return { id: params.skillId, name: '' };
    }),
  ];
}

/** The page of `skills` that GET /v1/skills answers to `url`, with its paging metadata. */
function skillsPage(skills: SkillDto[], url: URL): GetSkillsResponse {
  const query = url.searchParams.get('query')?.toLowerCase();
  const [field, direction] = (url.searchParams.get('sort') ?? 'name,asc').split(',');
  // Page and size default like skill-catalog-service when the client omits them
  const page = Number(url.searchParams.get('page') ?? 0);
  const size = Number(url.searchParams.get('size') ?? 20);

  const matching = skills.filter(skill => !query || skill.name.toLowerCase().includes(query));
  if (field === 'name') {
    matching.sort((a, b) => a.name.localeCompare(b.name) * (direction === 'desc' ? -1 : 1));
  }

  const totalPages = Math.ceil(matching.length / size);
  return {
    skills: matching.slice(page * size, (page + 1) * size),
    page,
    size,
    totalElements: matching.length,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
  };
}
