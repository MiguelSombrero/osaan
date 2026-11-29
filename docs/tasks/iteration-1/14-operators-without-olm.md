# Task 14: Operators install without OLM

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** link, added when the PR opens

## Why

`setup-cluster.sh` installs Operator Lifecycle Manager only to install two
operators from operatorhub.io: CrunchyData PGO (5.8.9 today) and the
RabbitMQ cluster operator (2.23.3 today). OLM itself uses about 700 Mi:
two packageserver pods (340 Mi), the catalog registry (155 Mi), the catalog
operator (119 Mi) and the OLM operator (80 Mi). It also makes
`operator-sdk` a prerequisite.

## Scope

- PGO and the RabbitMQ cluster operator are installed from their own
  published manifests or Helm charts, at pinned versions, without OLM.
- OLM is no longer installed, and `operator-sdk` is no longer a
  prerequisite of `setup-cluster.sh`.
- The `PostgresCluster` and `RabbitmqCluster` resources in
  `manifests/platform/` keep working unchanged.

## Constraints

- Same operators: choosing between CrunchyData and CloudNativePG stays in
  [iteration 4](../iteration-4.md) item 6.
- Version pins sit in the script's VERSION PINS block with their release
  page, like every other component.

## Open questions

- Agenda item 2: who installs the operators, `setup-cluster.sh` or ArgoCD?
- Agenda item 3: how a change to `setup-cluster.sh` is verified on the
  shared cluster.

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` tests that `setup-cluster.sh` pins
      both operators' versions and no longer installs OLM or requires
      `operator-sdk`.
- [ ] On a cluster set up from the branch, `kubectl get pods -A` shows no
      `olm` namespace pods, `make cluster-status` shows every app Synced
      and Healthy, and `make cluster-verify` passes.
