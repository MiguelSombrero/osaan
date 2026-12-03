import { describe, expect, it } from 'vitest';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { AuthUnavailableError, SignInRequiredError } from '@/lib/auth/errors';
import * as competences from '../generated/competences/competences';
import * as competencesMsw from '../generated/competences/competences.msw';
import * as skills from '../generated/skills/skills';
import * as skillsMsw from '../generated/skills/skills.msw';
import * as subscriptions from '../generated/subscriptions/subscriptions';
import * as subscriptionsMsw from '../generated/subscriptions/subscriptions.msw';
import {
  CreateCompetencesBody,
  GetProfileResponse,
  SearchEmployeesQueryParams,
  SearchEmployeesResponse,
  UpdateCompetenceRatingBody,
  UpdateCompetenceRatingParams,
} from '../generated/zod/competences';
import { GetSkillsQueryParams, GetSkillsResponse } from '../generated/zod/skills';
import { CreateSubscriptionBody, DeleteSubscriptionParams, GetSubscriptionsResponse } from '../generated/zod/subscriptions';

const ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

// What the generated functions call and what the generated MSW handlers answer must be one URL,
// or a test that uses a handler would pass against a request the app never makes.
describe('a generated function and its MSW handler use the same Next.js API URL', () => {
  const pathOf = (handler: { info: { path: unknown } }) => String(handler.info.path).replace(/^\*/, '');
  const colon = (url: string, ...ids: string[]) => ids.reduce((u, id) => u.replace(id, '__'), url);

  it.each([
    ['GET /api/skills', skills.getGetSkillsUrl(), skillsMsw.getGetSkillsMockHandler()],
    ['GET /api/subscriptions', subscriptions.getGetSubscriptionsUrl(), subscriptionsMsw.getGetSubscriptionsMockHandler()],
    ['POST /api/subscriptions', subscriptions.getCreateSubscriptionUrl(), subscriptionsMsw.getCreateSubscriptionMockHandler()],
    ['GET /api/employees/search', competences.getSearchEmployeesUrl({ skillName: 'x', minRating: 1 }).split('?')[0], competencesMsw.getSearchEmployeesMockHandler()],
  ])('%s', (_name, url, handler) => {
    expect(pathOf(handler)).toBe(url);
  });

  it.each([
    ['GET', competences.getGetProfileUrl('E'), competencesMsw.getGetProfileMockHandler(), ['E']],
    ['POST', competences.getCreateCompetencesUrl('E'), competencesMsw.getCreateCompetencesMockHandler(), ['E']],
    ['DELETE', competences.getDeleteCompetenceUrl('E', 'C'), competencesMsw.getDeleteCompetenceMockHandler(), ['E', 'C']],
    ['PATCH', competences.getUpdateCompetenceRatingUrl('E', 'C'), competencesMsw.getUpdateCompetenceRatingMockHandler(), ['E', 'C']],
    ['DELETE', subscriptions.getDeleteSubscriptionUrl('S'), subscriptionsMsw.getDeleteSubscriptionMockHandler(), ['S']],
  ])('%s %s', (method, url, handler, ids) => {
    // The handler names its path parameters (:employeeId); the URL has the values.
    const pattern = new RegExp(`^${pathOf(handler).replace(/:[A-Za-z]+/g, '[^/]+')}$`);
    expect(url).toMatch(pattern);
    expect(colon(url, ...ids).split('/').length).toBe(pathOf(handler).split('/').length);
    expect((handler.info as { method: string }).method).toBe(method);
  });

  it('has no employee-create operation in the generated client', () => {
    expect(Object.keys(competences).filter((name) => /createEmployee/i.test(name))).toEqual([]);
    expect(competences.getSearchEmployeesUrl({ skillName: 'java', minRating: 3 })).toBe('/api/employees/search?skillName=java&minRating=3');
  });
});

// The real services leave optional fields out and send "employee": null; whatever the generated
// code validates must accept that (task 08's note).
describe('generated response schemas accept what the real services send', () => {
  it('a profile for a user without an employee', () => {
    expect(GetProfileResponse.safeParse({ employee: null, competences: [] }).success).toBe(true);
  });

  it('absent optional fields', () => {
    for (const schema of [GetProfileResponse, GetSkillsResponse]) expect(schema.safeParse({}).success).toBe(true);
    expect(SearchEmployeesResponse.safeParse([{ id: ID }, { matchedSkills: [{}] }]).success).toBe(true);
    expect(GetSubscriptionsResponse.safeParse([{}]).success).toBe(true);
  });

  it('a complete profile', () => {
    const profile = { employee: { id: ID, firstName: 'A', lastName: 'B', email: 'a@b.fi', keycloakId: 'k' }, competences: [{ id: ID, skillName: 'Java', rating: 4 }] };
    expect(GetProfileResponse.safeParse(profile).success).toBe(true);
  });
});

// The seeded skill catalog holds ids such as ruby's 7a8b9c0d-1e2f-3a4b-5c6d-7e8f9a0b1c2d. Java's
// UUID parser, so the services, takes them, but Zod 4's uuid() wants RFC version and variant bits
// and answered 400 for them in the cluster's e2e run.
const SEEDED_IDS = ['7a8b9c0d-1e2f-3a4b-5c6d-7e8f9a0b1c2d', '2f3a4b5c-6d7e-8f9a-0b1c-2d3e4f5a6b7c'];

describe('request schemas accept every id the services hold, not only RFC 4122 UUIDs', () => {
  it.each(SEEDED_IDS)('a competence in skill %s', (skillId) => {
    expect(CreateCompetencesBody.safeParse([{ skillId, rating: 2 }]).success).toBe(true);
  });

  it.each(SEEDED_IDS)('a competence and a subscription addressed by id %s', (id) => {
    expect(competences.getUpdateCompetenceRatingUrl('e', id)).toContain(id);
    expect(UpdateCompetenceRatingParams.safeParse({ employeeId: 'e', id }).success).toBe(true);
    expect(DeleteSubscriptionParams.safeParse({ id }).success).toBe(true);
  });

  it('still rejects something that is not an id', () => {
    expect(CreateCompetencesBody.safeParse([{ skillId: 'matlab', rating: 2 }]).success).toBe(false);
    expect(DeleteSubscriptionParams.safeParse({ id: '../x' }).success).toBe(false);
  });
});

describe('generated request schemas hold the browser-to-BFF contract', () => {
  it('a competence needs a skill id and a rating from 1 to 5, and nothing else is required', () => {
    expect(CreateCompetencesBody.safeParse([{ skillId: ID, rating: 5 }]).success).toBe(true);
    for (const bad of [[{ skillId: ID }], [{ skillId: ID, rating: 0 }], [{ skillId: ID, rating: 6 }], [{ skillId: ID, rating: 2.5 }], [{ skillId: 'x', rating: 3 }], {}]) {
      expect(CreateCompetencesBody.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('a rating update needs a rating from 1 to 5', () => {
    expect(UpdateCompetenceRatingBody.safeParse({ rating: 3 }).success).toBe(true);
    expect(UpdateCompetenceRatingBody.safeParse({}).success).toBe(false);
    expect(UpdateCompetenceRatingBody.safeParse({ rating: 9 }).success).toBe(false);
  });

  it('a subscription needs a skill name, and its rating stays within 1 to 5', () => {
    expect(CreateSubscriptionBody.safeParse({ skill: 'java', rating: 3 }).success).toBe(true);
    expect(CreateSubscriptionBody.safeParse({ skill: '' }).success).toBe(false);
    expect(CreateSubscriptionBody.safeParse({ skill: 'java', rating: 7 }).success).toBe(false);
  });

  it('the search query needs a skill name and an integer minimum rating, read from the query string', () => {
    expect(SearchEmployeesQueryParams.safeParse({ skillName: 'java', minRating: '3' })).toMatchObject({ success: true, data: { minRating: 3 } });
    expect(SearchEmployeesQueryParams.safeParse({ skillName: 'java' }).success).toBe(false);
    expect(SearchEmployeesQueryParams.safeParse({ skillName: 'java', minRating: '0' }).success).toBe(false);
    expect(SearchEmployeesQueryParams.safeParse({ skillName: 'java', minRating: '2.5' }).success).toBe(false);
  });

  it('the skill query coerces its paging numbers', () => {
    expect(GetSkillsQueryParams.safeParse({ page: '2', size: '12' })).toMatchObject({ success: true, data: { page: 2, size: 12 } });
  });
});

// The 401 and 503 every generated operation declares (BffError) are the ones the route handlers
// send for a session failure, so a handler like getGetProfileMockHandler401 answers what the app gets.
describe('the declared session failures are what the route handlers send', () => {
  it('a missing session is a 401 with an error and a message', async () => {
    const response = authFailureResponse(new SignInRequiredError())!;
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      error: expect.any(String),
      message: expect.any(String),
    });
  });

  it('a session that could not be checked is a retryable 503 with an error and a message', async () => {
    const response = authFailureResponse(new AuthUnavailableError())!;
    expect(response.status).toBe(503);
    expect(response.headers.get('Retry-After')).not.toBeNull();
    expect(await response.json()).toMatchObject({
      error: expect.any(String),
      message: expect.any(String),
    });
  });
});
