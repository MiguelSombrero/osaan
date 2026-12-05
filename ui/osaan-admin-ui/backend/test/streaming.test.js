import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { listen, loadApp } from './helpers.js';

test(
  'the proxy streams the beginning of each body before that body ends',
  { timeout: 5000 },
  async t => {
    const requestStarted = Promise.withResolvers();
    const finishResponse = Promise.withResolvers();
    const upstream = createServer(async (req, res) => {
      req.setEncoding('utf8');
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length >= 5) requestStarted.resolve(body);
      }
      res.setHeader('content-type', 'text/plain');
      res.write(body);
      await finishResponse.promise;
      res.end(' done');
    });
    const app = await loadApp(await listen(upstream));
    const timeout = AbortSignal.timeout(4000);
    t.after(async () => {
      finishResponse.resolve();
      await app.close();
      upstream.closeAllConnections();
      await new Promise(resolve => upstream.close(resolve));
    });

    let upload;
    const body = new ReadableStream({
      start(controller) {
        upload = controller;
        upload.enqueue(new TextEncoder().encode('first'));
      },
    });
    const response = fetch(app.url + '/api/v1/admin/skills', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body,
      duplex: 'half',
      signal: timeout,
    });
    assert.equal(await Promise.race([requestStarted.promise, response]), 'first');
    upload.enqueue(new TextEncoder().encode(' second'));
    upload.close();

    const res = await response;
    assert.equal(res.headers.get('content-type'), 'text/plain');
    const chunks = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let first = '';
    while (first.length < 'first second'.length) {
      const { done, value } = await chunks.read();
      assert.equal(done, false);
      first += value;
    }
    assert.equal(first, 'first second');
    finishResponse.resolve();
    let rest = '';
    while (true) {
      const { done, value } = await chunks.read();
      if (done) break;
      rest += value;
    }
    assert.equal(rest, ' done');
  }
);
