// Runs the real ./mvnw against a local Maven repository that rate-limits like Maven Central.
// A misspelled retry option is ignored without a message, so only a run proves the spelling.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MICROSERVICES = fileURLToPath(new URL('../microservices/', import.meta.url));
// Maven's default is 3 retries; a Maven Central 429 lasted longer than that.
const RATE_LIMITED_ATTEMPTS = 5;
// An empty ZIP: the end-of-central-directory record alone.
const EMPTY_JAR = Buffer.concat([Buffer.from('PK\x05\x06', 'latin1'), Buffer.alloc(18)]);
const STUB_POM = `<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>osaan.test</groupId><artifactId>stub-extension</artifactId><version>1.0</version>
</project>`;
const PROJECT_POM = `<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>osaan.test</groupId><artifactId>project</artifactId><version>1.0</version>
  <packaging>pom</packaging>
  <build><extensions>
    <extension><groupId>osaan.test</groupId><artifactId>stub-extension</artifactId><version>1.0</version></extension>
  </extensions></build>
</project>`;

function stubRepository() {
  const requests = new Map();
  const server = createServer((req, res) => {
    const path = req.url;
    const body = path.endsWith('.pom') ? STUB_POM : path.endsWith('.jar') ? EMPTY_JAR : null;
    if (body === null) {
      res.writeHead(404).end();
      return;
    }
    const attempts = (requests.get(path) ?? 0) + 1;
    requests.set(path, attempts);
    if (attempts <= RATE_LIMITED_ATTEMPTS) {
      res.writeHead(429, { 'Content-Length': 0 }).end();
      return;
    }
    res.writeHead(200, { 'Content-Length': body.length }).end(body);
  });
  return { server, requests };
}

test('maven.config makes Maven wait out a 429 that outlasts its default retries', { timeout: 300_000 }, async () => {
  const { server, requests } = stubRepository();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const scratch = mkdtempSync(join(tmpdir(), 'maven-retry-'));
  try {
    const project = join(scratch, 'project');
    mkdirSync(project);
    cpSync(join(MICROSERVICES, '.mvn'), join(project, '.mvn'), { recursive: true });
    cpSync(join(MICROSERVICES, 'mvnw'), join(project, 'mvnw'));
    writeFileSync(join(project, 'pom.xml'), PROJECT_POM);
    const settings = join(scratch, 'settings.xml');
    writeFileSync(settings, `<settings><mirrors><mirror>
      <id>stub</id><mirrorOf>*</mirrorOf><url>http://127.0.0.1:${server.address().port}/</url>
    </mirror></mirrors></settings>`);

    const delay = ['-Daether.transport.http.retryHandler.interval=20', '-Daether.transport.http.retryHandler.intervalMax=50'];
    // Async: the stub runs in this process.
    const run = await new Promise((resolve) => {
      const child = spawn('./mvnw', ['-B', '--no-transfer-progress', '-s', settings, `-Dmaven.repo.local=${join(scratch, 'repository')}`, ...delay, 'validate'], {
        cwd: project,
        env: { ...process.env, MAVEN_ARGS: '' },
      });
      let output = '';
      child.stdout.on('data', (chunk) => (output += chunk));
      child.stderr.on('data', (chunk) => (output += chunk));
      child.on('close', (status) => resolve({ status, output }));
    });

    assert.equal(run.status, 0, run.output);
    assert.ok(
      [...requests.values()].every((attempts) => attempts > RATE_LIMITED_ATTEMPTS),
      `every artifact is requested again after its 429s: ${JSON.stringify([...requests])}`,
    );
  } finally {
    server.close();
    rmSync(scratch, { recursive: true, force: true });
  }
});
