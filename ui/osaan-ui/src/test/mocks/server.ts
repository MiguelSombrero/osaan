import { isCommonAssetRequest } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { getCompetenceServiceAPIMock } from '@/api/generated/competences/competences.msw';
import { getCompetenceMatchingServiceAPIMock } from '@/api/generated/subscriptions/subscriptions.msw';
import { getFindEmployeesByNameMockHandler } from '@/api/generated/employees/employees.msw';
import { getProjectServiceAPIMock } from '@/api/generated/projects/projects.msw';
import { getSkillCatalogServiceAPIMock } from '@/api/generated/skills/skills.msw';

/**
 * Every Next.js API route the browser calls, answered with the generated handlers' random but
 * valid data. A test that asserts on data or on a failure puts its own answer in front with
 * server.use(<generated handler>(<data>)); see src/test/mocks/data.ts.
 */
export const server = setupServer(
  ...getSkillCatalogServiceAPIMock(),
  ...getCompetenceServiceAPIMock(),
  ...getCompetenceMatchingServiceAPIMock(),
  ...getProjectServiceAPIMock(),
  getFindEmployeesByNameMockHandler()
);

export function setupMswServer() {
  // MSW's 'error' strategy only rejects the request, so a test that handles the rejection would
  // pass. The callback records the request and afterEach fails the test that sent it.
  const unhandled: string[] = [];
  beforeAll(() =>
    server.listen({
      onUnhandledRequest(request, print) {
        if (isCommonAssetRequest(request)) return;
        unhandled.push(`${request.method} ${request.url}`);
        print.error();
      },
    })
  );
  afterEach(() => {
    server.resetHandlers();
    const requests = unhandled.splice(0);
    if (requests.length > 0) {
      throw new Error(`No MSW handler answered:\n${requests.join('\n')}`);
    }
  });
  afterAll(() => server.close());
}
