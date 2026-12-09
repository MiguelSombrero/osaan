import { isCommonAssetRequest } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { handlers } from './handlers';

export const server = setupServer(...handlers);

// Each test starts from the generated handlers; server.use() overrides last one test.
// MSW's 'error' strategy only rejects the request, so a test that handles the rejection would
// pass. The callback records the request and afterEach fails the test that sent it.
export function setupMswServer() {
  const unhandled: string[] = [];
  beforeAll(() =>
    server.listen({
      async onUnhandledFrame({ frame, defaults }) {
        if (frame.protocol === 'http') {
          const { request } = frame.data as { request: Request };
          if (isCommonAssetRequest(request)) return;
          unhandled.push(`${request.method} ${request.url}`);
        }
        await defaults.error();
        // After a callback the frame passes through to the network, unless it throws a response:
        // MSW then answers with it, and Response.error() is a network error, as 'error' gave
        throw Response.error();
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
