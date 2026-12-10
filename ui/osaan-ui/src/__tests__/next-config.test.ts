// @vitest-environment node
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config';

describe('next.config', () => {
  // A page, the front page, an API route and a file Next serves itself
  it.each(['/', '/competences', '/api/skills', '/locales/fi.json'])(
    'sends the security headers for %s',
    async (path) => {
      const { headers } = await unstable_getResponseFromNextConfig({
        url: `https://osaan.dev.test${path}`,
        nextConfig,
      });

      expect(headers.get('x-content-type-options')).toBe('nosniff');
      expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
      expect(headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
    },
  );

  // Next adds X-Powered-By when it serves, which the helper above does not do
  it('does not name the framework in X-Powered-By', () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
