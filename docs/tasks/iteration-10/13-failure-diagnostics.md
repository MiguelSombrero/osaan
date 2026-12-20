# Task 13: Diagnose failed verification runs from their own evidence

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-1, DW-7

## Why

A 503 can mean `mesh-certificate-expiry`, `gateway-script-503` or
`mesh-label-survives-revert` in [common failures](../../common-failures.md).
The status code alone cannot choose the remedy. A later successful retry
can also hide a bug, as [the token refresh race](../iteration-7/18-refresh-race.md)
did.

Cluster verification runs temporary workflow copies. The latest result
for a normal dev workflow can belong to a different build.

## Scope

- On a failed `make verify` or `make cluster-verify` step, preserve its
  output and report what failed, what evidence supports a known failure
  ID and one next check. Use the log's current cause status. Say what is
  missing when several causes fit or no diagnosis is supported.
- Start with the gateway cases above and one local failure with a
  distinctive signature, such as `mockito-sandbox-attach`. Capture the
  failing workflow and execution identity before cleanup. Look up only
  evidence for that run. Reuse existing status and Testkube readers.
- Record whether the diagnosis was confirmed and how long recovery took,
  from the failed step to the first successful rerun of that step.

## Constraints

- Diagnostics are read-only and time bounded. No automatic retries or
  repairs. Preserve the command's exit status, interruption handling,
  restoration and any separate cleanup errors even if diagnostics fail.
  Never print credentials or forward raw logs to an external service.
- **Bounded live reads, before restoration.** Right after a step fails and
  before restoration starts, diagnostics read the failing Testkube
  execution and a few read-only gateway and pod facts, for 10 s in all.
  Anything not answered by then is `unchecked` and restoration starts.
  Restoration takes minutes, so the cap barely delays it, and the facts are
  the ones the failure saw. PO, 2026-12-20: "Bounded reads before restore".
- **Observations go to the trial log** of [iteration 10](../iteration-10.md#local-evidence-for-tasks-1215),
  whose writer [task 12](12-verification-prerequisites.md) adds: the failure
  ID, whether the diagnosis was confirmed, and the seconds from the failed
  step to its first passing rerun. No raw output.
- **Proposed measures** for the next ten product task PRs. Count confirmed,
  wrong and inconclusive diagnoses separately, plus recovery time for
  comparable cases. Keep if at least two diagnoses guide a verified fix
  and correct diagnoses outnumber wrong ones. Report missing follow-up
  separately. A pass on retry alone cannot confirm a diagnosis.

## Open questions

**None.** The keep rule above is the proposal the PO reviews with the
window's numbers; the 10 s limit is decided.

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` replays two 503s with different
      supporting evidence, a 503 alone and a local JVM failure. Only
      supported matches name a diagnosis. A newer unrelated workflow
      result cannot change it.
- [ ] Fixtures exercise a diagnostic that outlasts its 10 s limit (restoration
      then starts at the limit), an interrupt and a failed restore. The
      original failure and recovery instructions survive.
      No probe mutates state, leaks a planted credential or reruns a test.
- [ ] Demonstrate the failure summary on a controlled failing command and
      silence on success. Show the exit codes and diagnostic time in the
      PR. `make verify` passes.
