// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { appRolesFromAccessToken, realmRolesFromAccessToken, subjectFromAccessToken } from '../roles';

const token = (claims: unknown) => ['header', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'signature'].join('.');

describe('realmRolesFromAccessToken', () => {
  it('lists the realm roles that are text', () => {
    expect(realmRolesFromAccessToken(token({ realm_access: { roles: ['USER', 5, null] } }))).toEqual(['USER']);
  });
});

describe('subjectFromAccessToken', () => {
  it('reads the sub claim', () => {
    expect(subjectFromAccessToken(token({ sub: 'kc-1' }))).toBe('kc-1');
  });

  it.each([
    ['an empty sub', token({ sub: '' })],
    ['a sub that is not text', token({ sub: 7 })],
    ['no sub', token({})],
    ['a token that is not a JWT', 'garbage'],
    ['no token', undefined],
  ])('is null for %s', (_name, value) => {
    expect(subjectFromAccessToken(value)).toBeNull();
  });
});

describe('appRolesFromAccessToken', () => {
  it("keeps the app's roles in the order they are shown, and drops Keycloak's own", () => {
    const roles = ['offline_access', 'USER', 'default-roles-osaan', 'ADMIN'];

    expect(appRolesFromAccessToken(token({ realm_access: { roles } }))).toEqual(['ADMIN', 'USER']);
  });

  it.each([
    ['no realm access', token({})],
    ['roles that are not a list', token({ realm_access: { roles: 'USER' } })],
    ['no token', undefined],
  ])('is empty for %s', (_name, value) => {
    expect(appRolesFromAccessToken(value)).toEqual([]);
  });
});
