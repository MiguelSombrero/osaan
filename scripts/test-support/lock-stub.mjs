// A stand-in for kubectl, docker, k3d and the Maven wrapper, for the lock tests.
// Every call is logged with the tag of the command that made it. A call named in
// STUB_HOLD stops until the test creates release-<name>, so that a run can be held
// at that point. The prerequisite tests set faults: STUB_DOCKER_VERSION (down or hang),
// STUB_DF_FREE (free 1K blocks of 1000), STUB_JAVA (its version), STUB_EXPIRED (comma-separated
// `namespace/service-account` whose Istio certificate expired) and STUB_FAILED_RUN (the latest
// Testkube execution failed). Usage: node lock-stub.mjs <tool> <arguments>
import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [tool, ...args] = process.argv.slice(2);
const dir = process.env.STUB_DIR;
appendFileSync(join(dir, 'calls.log'), `${process.env.STUB_TAG ?? '-'} ${tool} ${args.join(' ')}\n`);

async function hold(name) {
  if (!(process.env.STUB_HOLD ?? '').split(',').includes(name)) return;
  writeFileSync(join(dir, `held-${name}`), String(process.pid));
  while (!existsSync(join(dir, `release-${name}`))) await sleep(25);
}

const has = (...words) => words.every((word) => args.includes(word));
const out = (value) => process.stdout.write(typeof value === 'string' ? value : JSON.stringify(value));
const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

if (args.includes('-f') && args[args.indexOf('-f') + 1] === '-') for await (const chunk of process.stdin) void chunk;

const pod = (namespace, name, owner, serviceAccountName) => ({
  metadata: { namespace, name, ownerReferences: [owner] },
  spec: { serviceAccountName },
});
const replicaSet = (name) => ({ kind: 'ReplicaSet', name });
const pods = {
  items: [
    pod('osaan-dev', 'osaan-ui-dep-aaa-1', replicaSet('osaan-ui-dep-aaa'), 'osaan-ui'),
    pod('osaan-dev', 'employee-service-dep-bbb-1', replicaSet('employee-service-dep-bbb'), 'employee-service'),
    pod('istio-system', 'istio-ingressgateway-ccc-1', replicaSet('istio-ingressgateway-ccc'), 'ingress-istio'),
    pod('keycloak', 'osaan-keycloak-0', { kind: 'StatefulSet', name: 'osaan-keycloak' }, 'keycloak'),
  ],
};
const certificates = [...(process.env.STUB_EXPIRED ?? '').split(',').filter(Boolean).map((id) => [id, '2020-01-01T00:00:00Z']), ['osaan-dev/other', '2999-01-01T00:00:00Z']].map(
  ([id, expirationTime]) => ({ identity: `spiffe://cluster.local/ns/${id.split('/')[0]}/sa/${id.split('/')[1]}`, certChain: [{ expirationTime }] }),
);

const synced = { metadata: { name: 'osaan-apps' }, status: { sync: { status: 'Synced' }, health: { status: 'Healthy' } } };
if (tool === 'istioctl') {
  out(args.includes('ztunnel-config') ? certificates : {});
} else if (tool === 'kubectl') {
  if (args.includes('app=ztunnel')) out({ items: [{ metadata: { name: 'ztunnel-x', namespace: 'istio-system' } }] });
  else if (args.includes('gateway.istio.io/managed')) out({ items: [] });
  else if (has('get', 'pods', '-A')) out(pods);
  else if (args.includes('--raw') && process.env.STUB_FAILED_RUN) out({ results: [{ number: 1, name: 'run-1', result: { status: 'failed' } }] });
  else if (has('get', 'application', 'osaan-apps')) out({ ...synced, spec: { syncPolicy: { automated: { prune: true } } } });
  else if (has('get', 'testtriggers.tests.testkube.io')) fail('the stub has no TestTriggers');
  else if (has('create', '--dry-run=client')) {
    // One answer for every manifest the reset reads: it filters by kind.
    out({
      kind: 'List',
      items: [
        { kind: 'Application', metadata: { name: 'osaan-apps' }, spec: { syncPolicy: { automated: { prune: true } } } },
        { kind: 'ApplicationSet', metadata: { name: 'set' }, spec: { template: { spec: { syncPolicy: { automated: {} } } } } },
        { kind: 'TestTrigger', metadata: { name: 'trigger' }, spec: {} },
      ],
    });
  } else if (has('get') && args.some((a) => a.startsWith('applications'))) out({ items: [synced] });
} else if (tool === 'docker') {
  if (args[0] === 'version' && process.env.STUB_DOCKER_VERSION === 'down') fail('Cannot connect to the Docker daemon');
  else if (args[0] === 'version' && process.env.STUB_DOCKER_VERSION === 'hang') await sleep(60_000);
  else if (args[0] === 'exec' && args.includes('df')) out(`Filesystem 1K-blocks Used Available Use% Mounted\nnode 1000 100 ${process.env.STUB_DF_FREE ?? 900} 10% /\n`);
  else if (args[0] === 'exec' && args.includes('crictl')) await hold('restore');
} else if (tool === 'java') {
  process.stderr.write(`openjdk version "${process.env.STUB_JAVA ?? '25.0.1'}" 2026-11-17 LTS\n`);
} else if (tool === 'k3d') {
  if (has('image', 'import')) await hold('import');
} else if (tool === 'mvnw') {
  const target = join(process.cwd(), 'target');
  if (args.some((a) => /pitest/.test(a))) fail('the stub does not run PIT');
  if (args.includes('clean')) for (const file of existsSync(target) ? readdirSync(target) : []) rmSync(join(target, file));
  if (args.includes('package') || args.includes('verify')) {
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, 'service.jar'), 'jar');
  }
  await hold('mvnw');
}
