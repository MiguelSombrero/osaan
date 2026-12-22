class Interrupted extends Error {
  constructor() {
    super('interrupted');
  }
}

// The steps of a run that changes the cluster, and what puts each change back.
export function undoableRun({ log, interrupted }) {
  const undos = [];
  const stopIfInterrupted = () => {
    if (interrupted()) throw new Interrupted();
  };
  return {
    stopIfInterrupted,
    // An interrupt is acted on before a step, never between its change and the
    // registering of its undo.
    async step(label, fn) {
      stopIfInterrupted();
      log(label);
      return fn();
    },
    // `undo` has a `restore`, and whatever `onFailure` needs to report it.
    register: (undo) => undos.push(undo),
    hasChanges: () => undos.length > 0,
    // Ctrl-C also fails the running command, before the check between steps.
    stoppedBy: (err) => err instanceof Interrupted || interrupted(),
    // In reverse; a failing undo does not stop the rest.
    async restore(onFailure) {
      for (const undo of undos.toReversed()) {
        try {
          await undo.restore();
        } catch (err) {
          onFailure(undo, err);
        }
      }
    },
  };
}

// Turns Ctrl-C and SIGTERM into the `interrupted` that a run asks between its steps.
export function watchInterrupts(command, restores) {
  let interrupted = false;
  const onSignal = (signal) => {
    if (!interrupted) console.error(`\n${command}: ${signal}; finishing the current step, then restoring ${restores}`);
    interrupted = true;
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  return () => interrupted;
}
