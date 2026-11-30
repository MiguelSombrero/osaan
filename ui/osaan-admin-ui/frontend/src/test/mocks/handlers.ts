import { http, HttpResponse } from 'msw/http';
import { getSkillCatalogServiceAPIMock as adminSkillsMock } from '@/api/generated/admin-skills/admin-skills.msw';
import { getSkillCatalogServiceAPIMock as skillsMock } from '@/api/generated/skills/skills.msw';
import type { AuthState } from '@/hooks/useAuth';
import { mockAdminUser } from './data';

/** /api/user is the admin backend's own endpoint, outside the specs Orval generates from. */
export const authHandler = (state: AuthState = mockAdminUser) =>
  http.get('*/api/user', () => HttpResponse.json(state));

/**
 * Orval's generated handlers, answering with random Faker data: `npm run dev:mock`, and every
 * test that sets no data of its own. A test sets its data with server.use() and a generated
 * handler's override, e.g. getGetSkillsMockHandler(...) or skillsBackedBy(...) from ./data.
 */
export const handlers = [authHandler(), ...skillsMock(), ...adminSkillsMock()];
