import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { getCompetenceServiceAPIMock } from '@/api/generated/competences/competences.msw';
import { getCompetenceMatchingServiceAPIMock } from '@/api/generated/subscriptions/subscriptions.msw';
import { getSkillCatalogServiceAPIMock } from '@/api/generated/skills/skills.msw';

/**
 * Every Next.js API route the browser calls, answered with the generated handlers' random but
 * valid data. A test that asserts on data or on a failure puts its own answer in front with
 * server.use(<generated handler>(<data>)); see src/test/mocks/data.ts.
 */
export const server = setupServer(
  ...getSkillCatalogServiceAPIMock(),
  ...getCompetenceServiceAPIMock(),
  ...getCompetenceMatchingServiceAPIMock()
);

export function setupMswServer() {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}
