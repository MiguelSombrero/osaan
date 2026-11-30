import { describe, it, expect, vi } from 'vitest';

describe('MSW test server', () => {
  // setupTests starts the server with the "error" strategy: a request that no
  // handler answers fails the test instead of reaching the network.
  it('rejects a request that no handler answers, and says so', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(fetch('http://localhost:3000/api/not-mocked')).rejects.toThrow();

    expect(error.mock.calls.flat().join(' ')).toMatch(/\[MSW\].*GET .*\/api\/not-mocked/s);
    error.mockRestore();
  });
});
