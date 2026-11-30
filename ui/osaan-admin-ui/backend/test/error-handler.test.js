import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, afterEach, before, test } from 'node:test';
import express from 'express';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { ServiceUnavailableError } from '../src/utils/errors.js';
import { listen } from './helpers.js';

// An app whose routes fail the ways the proxy's routes can
let server;
let url;
const nodeEnv = process.env.NODE_ENV;

before(async () => {
  const app = express();
  app.get('/boom', () => {
    throw new Error('connect ECONNRESET 10.43.0.12:5432');
  });
  app.get('/unavailable', req => {
    throw new ServiceUnavailableError('Downstream service is unavailable', req.originalUrl);
  });
  app.use(errorHandler);
  server = createServer(app);
  url = await listen(server);
});

after(() => new Promise(resolve => server.close(resolve)));

afterEach(() => {
  process.env.NODE_ENV = nodeEnv;
});

async function problemOf(path) {
  const res = await fetch(`${url}${path}`);
  assert.match(res.headers.get('content-type'), /^application\/problem\+json/);
  return { status: res.status, problem: await res.json() };
}

test('an unexpected error answers 500 problem+json and hides its message in production', async () => {
  process.env.NODE_ENV = 'production';

  const { status, problem } = await problemOf('/boom');

  assert.equal(status, 500);
  assert.deepEqual(problem, {
    type: 'about:blank',
    title: 'Internal Server Error',
    status: 500,
    detail: 'An unexpected error occurred',
    instance: '/boom',
  });
});

test('in development an unexpected error shows its message', async () => {
  process.env.NODE_ENV = 'development';

  const { status, problem } = await problemOf('/boom');

  assert.equal(status, 500);
  assert.equal(problem.detail, 'connect ECONNRESET 10.43.0.12:5432');
});

test('an application error answers its own status and problem type', async () => {
  process.env.NODE_ENV = 'production';

  const { status, problem } = await problemOf('/unavailable');

  assert.equal(status, 503);
  assert.equal(problem.type, 'https://problems.osaan.fi/service-unavailable');
  assert.equal(problem.detail, 'Downstream service is unavailable');
});
