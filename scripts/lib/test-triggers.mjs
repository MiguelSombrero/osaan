import { setTimeout as sleep } from 'node:timers/promises';
import { WORKFLOWS } from '../apps.mjs';
import { CONTEXT } from './cluster.mjs';
import { sh } from './kubernetes.mjs';

const TRIGGERS = 'testtriggers.tests.testkube.io';

// The TestTrigger events that deploying a local image causes.
const ROLLOUT_EVENTS = new Set(['deployment-image-update', 'deployment-generation-modified']);

const runsAWorkflow = (workflows, { name, nameRegex } = {}) =>
  workflows.some((workflow) => (name ? workflow === name : nameRegex ? new RegExp(nameRegex).test(workflow) : false));

// A disabled trigger drops events (checked before its delay), so nothing runs late.
export function triggerOps({ command = sh, settle = () => sleep(10_000), workflows = WORKFLOWS } = {}) {
  const kubectlIn = (namespace, ...args) =>
    command('kubectl', ['--context', CONTEXT, '-n', namespace, ...args], { capture: true });
  const setDisabled = (name, disabled) =>
    kubectlIn('testkube', 'patch', 'testtrigger', name, '--type', 'merge', '-p', JSON.stringify({ spec: { disabled } }));
  const enable = (names) => {
    const errors = [];
    for (const name of names) {
      try {
        setDisabled(name, null);
      } catch (err) {
        errors.push(`${name}: ${err.message}`);
      }
    }
    if (errors.length > 0) throw new Error(`could not enable TestTriggers: ${errors.join('; ')}`);
  };

  return {
    async pauseTriggers() {
      const triggers = JSON.parse(kubectlIn('testkube', 'get', TRIGGERS, '-o', 'json')).items.filter(
        (t) => ROLLOUT_EVENTS.has(t.spec.event) && runsAWorkflow(workflows, t.spec.testSelector),
      );
      const off = triggers.filter((t) => t.spec.disabled).map((t) => t.metadata.name);
      if (off.length > 0) {
        throw new Error(
          `TestTrigger ${off.join(', ')} is already disabled. Another cluster-verify may be running; if not, run make cluster-reset`,
        );
      }
      const disabled = [];
      try {
        for (const { metadata } of triggers) {
          setDisabled(metadata.name, true);
          disabled.push(metadata.name);
        }
        // Testkube hears of the change through a watch of its own.
        await settle();
      } catch (err) {
        try {
          enable(disabled);
        } catch (restoreError) {
          throw new Error(`${err.message}; ${restoreError.message}; run make cluster-reset`);
        }
        throw err;
      }
      return {
        names: disabled,
        async resume() {
          // Let Testkube see the last image update while the triggers are still off.
          await settle();
          enable(disabled);
        },
      };
    },

    restoreDeclaredTriggers(objects) {
      for (const t of objects.filter((o) => o.kind === 'TestTrigger')) setDisabled(t.metadata.name, t.spec.disabled ?? null);
    },
  };
}
