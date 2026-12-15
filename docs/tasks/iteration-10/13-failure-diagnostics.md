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
- [Local evidence](../iteration-10.md#local-evidence-for-tasks-1215)
  remains open for later refinement.
- **Proposed measures** for the next ten product task PRs. Count confirmed,
  wrong and inconclusive diagnoses separately, plus recovery time for
  comparable cases. Keep if at least two diagnoses guide a verified fix
  and correct diagnoses outnumber wrong ones. Report missing follow-up
  separately. A pass on retry alone cannot confirm a diagnosis.

## Open questions

- Should a failed cluster check query the gateway and workload directly,
  or use only the evidence already collected and suggest the next probe?
  Live reads can distinguish the causes but delay restoration.
- Is the proposed keep rule enough to justify the extra work on a failed
  run? What time limit should apply before cleanup takes priority?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` replays two 503s with different
      supporting evidence, a 503 alone and a local JVM failure. Only
      supported matches name a diagnosis. A newer unrelated workflow
      result cannot change it.
- [ ] Fixtures exercise a timed-out diagnostic, an interrupt and a failed
      restore. The original failure and recovery instructions survive.
      No probe mutates state, leaks a planted credential or reruns a test.
- [ ] Demonstrate the failure summary on a controlled failing command and
      silence on success. Show the exit codes and diagnostic time in the
      PR. `make verify` passes.
