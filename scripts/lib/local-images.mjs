// The images a cluster run builds: on the host, in the k3d node, and in the Deployments that use them.
import { DEPLOYED_APP_NAMES as NAMES } from '../apps.mjs';
import { diskVerdict, logProbe } from '../prerequisites.mjs';
import { CONTEXT, NAMESPACE } from './cluster.mjs';
import { sh, waitFor } from './kubernetes.mjs';

function processIsRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err.code === 'ESRCH') return false;
    if (err.code === 'EPERM') return true;
    throw err;
  }
}

export function imageStorageOps({ runId, command = sh }) {
  const docker = (...args) => command('docker', args, { capture: true });
  const listTags = () => docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}', 'osaan-local/*').trim().split('\n');
  return {
    pruneImages() {
      const tags = listTags().flatMap((image) => {
        const [repository, id] = image.split(':');
        if (!repository.startsWith('osaan-local/') || !NAMES.includes(repository.slice('osaan-local/'.length))) return [];
        // Also matches the old timestamp-only tags.
        const run = id?.match(/^cluster-verify-(\d{17})-([1-9]\d{0,8})-[0-9a-f]{8}$/);
        const timestamp = run?.[1] ?? id?.match(/^\d{14}$/)?.[0].padEnd(17, '0');
        return timestamp ? [{ image, id, timestamp, pid: run ? Number(run[2]) : null }] : [];
      });
      tags.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.id.localeCompare(a.id));
      const latest = tags[0]?.id;
      // Old tags record no owner PID: keep them while any other run is visible.
      const legacyRunMayBeActive = tags.some(({ id, pid }) => id !== latest && pid === null) &&
        command('ps', ['-ww', '-A', '-o', 'pid=', '-o', 'args='], { capture: true }).split('\n').some((line) => {
          const owner = line.match(/^\s*(\d+)\s+(?:\S*\/)?node(?:js)?\s+/);
          return owner && Number(owner[1]) !== process.pid && /[\s/]cluster-verify\.mjs(?:\s|$)/.test(line);
        });
      for (const { image, id, pid } of tags) {
        if (id === runId || id === latest) continue;
        if (pid === null ? legacyRunMayBeActive : processIsRunning(pid)) continue;
        try {
          docker('image', 'rm', '--no-prune', image);
        } catch (err) {
          // A concurrent run may have already removed this tag.
          if (listTags().includes(image)) throw err;
        }
      }
    },

    // k3d imports under docker.io/; an image already gone is fine.
    removeNodeImages(images) {
      const errors = [];
      for (const image of images) {
        try {
          docker('exec', `${CONTEXT}-server-0`, 'crictl', 'rmi', `docker.io/${image}`);
        } catch (err) {
          if (!/not found|no such image/i.test(err.message)) errors.push(`${image}: ${err.message}`);
        }
      }
      if (errors.length > 0) throw new Error(`could not remove from the k3d node: ${errors.join('; ')}`);
    },

    // The same read as the up-front probe of make doctor (prerequisites.mjs), at each stage where
    // the space may have changed.
    checkDisk(stage) {
      const node = `${CONTEXT}-server-0`;
      const started = Date.now();
      let message = '';
      try {
        diskVerdict(docker('exec', node, 'df', '-kP', '/var/lib/kubelet'), stage, node);
      } catch (error) {
        message = error.message;
        throw error;
      } finally {
        logProbe({ command: 'cluster-verify', probe: 'docker-disk', ms: Date.now() - started, chars: message.length, result: message ? 'stopped' : 'ok' });
      }
    },
  };
}

const workloadName = ({ metadata }) => `${metadata.namespace ?? NAMESPACE}/${metadata.name}`;
const imageName = (image) => image.replace(/^docker\.io\//, '');

function containerImages(spec) {
  return ['containers', 'initContainers', 'ephemeralContainers']
    .flatMap((kind) => (spec[kind] ?? []).map(({ name, image }) => [kind, name, imageName(image)]));
}

const deploymentImages = (deployment) => JSON.stringify(containerImages(deployment.spec.template.spec).sort());

export function deploymentImageOps({ command = sh, timeout = 5 * 60, interval = 5000 } = {}) {
  const expected = new Map();
  const get = (...args) => JSON.parse(command('kubectl', ['--context', CONTEXT, 'get', ...args, '-o', 'json'], { capture: true })).items;
  const currentDeployments = () => new Map(get('deployments', '--all-namespaces').map((d) => [workloadName(d), d]));
  return {
    rememberDeployments(deployments) {
      if (deployments.length === 0) return;
      const current = currentDeployments();
      for (const deployment of deployments) {
        const name = workloadName(deployment);
        const before = current.get(name);
        expected.set(name, before ? deploymentImages(before) : null);
      }
    },

    async waitForDevImages(synced) {
      if (expected.size === 0) return;
      await waitFor(timeout, () => {
        const current = currentDeployments();
        const pending = [];
        for (const [name, before] of expected) {
          const deployment = current.get(name);
          const images = deployment ? deploymentImages(deployment) : null;
          const local = deployment && containerImages(deployment.spec.template.spec).some(([, , image]) => image.startsWith('osaan-local/'));
          // A successful sync may have picked up a newer dev image during the run.
          if (local || (!synced && images !== before)) pending.push(name);
        }
        return pending.length === 0 ? null : `${pending.join(', ')} have not returned to their dev images`;
      }, interval);
    },

    async imageReferences(images) {
      const wanted = new Set(images);
      const references = new Map();
      for (const workload of get('deployments,replicasets,pods', '--all-namespaces')) {
        if (workload.kind === 'ReplicaSet' && workload.spec.replicas === 0) continue;
        if (workload.kind === 'Pod' && ['Succeeded', 'Failed'].includes(workload.status?.phase)) continue;
        const spec = workload.kind === 'Pod' ? workload.spec : workload.spec.template.spec;
        const used = new Set(containerImages(spec).map(([, , image]) => image));
        for (const image of used) {
          if (!wanted.has(image)) continue;
          if (!references.has(image)) references.set(image, []);
          references.get(image).push(`${workload.kind} ${workloadName(workload)}`);
        }
      }
      return references;
    },
  };
}
