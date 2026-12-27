import type { AuthState } from '@/hooks/useAuth';
import {
  getApproveSkillMockHandler,
  getCreateSkillMockHandler,
  getDeleteSkillMockHandler,
  getGetWaitingSkillsMockHandler,
  getRejectSkillMockHandler,
} from '@/api/generated/admin-skills/admin-skills.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import type { WaitingSkillDto } from '@/api/generated/admin-skills/admin-skills.schemas';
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

export const mockAuthDisabled: AuthState = {
  authenticated: false,
  authDisabled: true,
};

export const mockSkills: SkillDto[] = [
  { source: 'ADMIN' as const, approved: true, id: '1', name: 'TypeScript' },
  { source: 'ADMIN' as const, approved: true, id: '2', name: 'React' },
  { source: 'ADMIN' as const, approved: true, id: '3', name: 'Java' },
  { source: 'ADMIN' as const, approved: true, id: '4', name: 'Spring Boot' },
  { source: 'ADMIN' as const, approved: true, id: '5', name: 'Kubernetes' },
  { source: 'ADMIN' as const, approved: true, id: '6', name: 'PostgreSQL' },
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
      const skill: SkillDto = { ...(await request.json()), id: crypto.randomUUID(), approved: true, source: 'ADMIN' };
      list.push(skill);
      return skill;
    }),
    getDeleteSkillMockHandler(({ params }) => {
      const index = list.findIndex(s => s.id === params.skillId);
      if (index >= 0) list.splice(index, 1);
    }),
  ];
}

/**
 * The generated waiting-skill handlers, working on one list like skill-catalog-service: GET pages
 * it as it is (oldest first) and both decisions remove from it. `requests` records what they got.
 */
export function waitingSkillsBackedBy(
  skills: WaitingSkillDto[],
  requests: { decision: 'approval' | 'rejection'; id: string; name?: string }[] = []
) {
  const list = [...skills];
  const remove = (id: string) => {
    const index = list.findIndex(s => s.id === id);
    return index < 0 ? undefined : list.splice(index, 1)[0];
  };
  return [
    getGetWaitingSkillsMockHandler(({ request }) => {
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page') ?? 0);
      const size = Number(url.searchParams.get('size') ?? 20);
      const totalPages = Math.ceil(list.length / size);
      return {
        skills: list.slice(page * size, (page + 1) * size),
        page,
        size,
        totalElements: list.length,
        totalPages,
        first: page === 0,
        last: page >= totalPages - 1,
      };
    }),
    getApproveSkillMockHandler(async ({ request, params }) => {
      const { name } = await request.json();
      const id = String(params.skillId);
      requests.push({ decision: 'approval', id, ...(name !== undefined && { name }) });
      const skill = remove(id);
      return { id, name: name?.toLowerCase() ?? skill!.name, source: 'USER', approved: true };
    }),
    getRejectSkillMockHandler(({ params }) => {
      const id = String(params.skillId);
      requests.push({ decision: 'rejection', id });
      remove(id);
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
