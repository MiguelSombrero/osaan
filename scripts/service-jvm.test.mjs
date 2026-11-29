// The services run with JVM settings sized for a small container: the image
// carries the flags, so they apply wherever it runs, and the chart gives each
// service the memory the measured usage asks for. The heap is a share of the
// limit, so change the two together.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderDeployment, SERVICES } from './render-chart.mjs';

const FLAGS = [
  '-XX:+UseSerialGC',
  '-XX:MaxRAMPercentage=30',
  '-XX:MaxMetaspaceSize=192m',
  '-XX:ReservedCodeCacheSize=48m',
  '-XX:TieredStopAtLevel=1',
  '-Xss1m',
];
const MEMORY = { request: '288Mi', limit: '400Mi' };

// The exec form of the last ENTRYPOINT, which is the final stage's.
function entrypoint(dockerfile) {
  const lines = dockerfile.replace(/\\\r?\n/g, ' ').split('\n').filter((l) => /^ENTRYPOINT\s/.test(l));
  return lines.length > 0 ? JSON.parse(lines.at(-1).slice('ENTRYPOINT'.length)) : null;
}

test('the service image starts the JVM with the small-container flags', () => {
  const dockerfile = readFileSync(new URL('../microservices/Dockerfile', import.meta.url), 'utf8');
  assert.deepEqual(entrypoint(dockerfile), ['java', ...FLAGS, '-jar', 'application.jar']);
});

for (const service of SERVICES) {
  test(`${service} requests ${MEMORY.request} and is limited to ${MEMORY.limit} of memory`, () => {
    const container = renderDeployment(service).spec.template.spec.containers.find(({ name }) => name === service);
    assert.ok(container, 'the service container must be present');
    assert.equal(container.resources.requests.memory, MEMORY.request);
    assert.equal(container.resources.limits.memory, MEMORY.limit);
    // The entrypoint names the program, so nothing here may replace it.
    assert.equal(container.command, undefined);
    assert.equal(container.args, undefined);
  });
}
