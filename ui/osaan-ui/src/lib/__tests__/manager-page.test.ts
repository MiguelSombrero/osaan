// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { AuthUnavailableError } from '@/lib/auth/errors';
import { requireManagerPage } from '@/lib/auth/manager-page';
import { getAccessToken } from '@/lib/auth/tokens';

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock('@/lib/auth/tokens', () => ({ getAccessToken: vi.fn() }));
vi.mock('@/lib/config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/config')>()),
  isKeycloakEnabled: true,
}));

describe('requireManagerPage', () => {
  it('says the page cannot be shown now, instead of failing it, when the session cannot be checked', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getAccessToken).mockRejectedValue(new AuthUnavailableError());

    await expect(requireManagerPage('/manager')).resolves.toBe(false);
  });
});
