# Task 01: `verify-passed` required on `dev`, and the images branch protected

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-5

## Why

`CLAUDE.md` and `.github/workflows/verify.yml:5` say branch protection
requires the `verify-passed` check, but nothing enforces it. Checked with
`gh api` on 2026-12-05:

- The active "Basic rules" ruleset on `dev` has only `deletion`,
  `non_fast_forward` and `pull_request` (0 approvals). It has no
  `required_status_checks` rule, and the classic branch protection has none
  either.
- The "osaan-dev-images enforcements" ruleset has `"enforcement":
  "disabled"`. `docs/architecture.md` (Key decisions) describes that branch
  as having "its own ruleset (no deletion, no force push)".
- Verify runs only on `pull_request`, so nothing checks `dev` after a merge.

So a PR with a red `verify-passed` can be merged and ArgoCD deploys it, two
green PRs can break `dev` together, and the branch that decides what the
cluster runs can be force-pushed or deleted.

## Scope

- The PO changes the GitHub settings:
  - The `dev` ruleset requires the `verify-passed` status check and an
    up-to-date branch.
  - The `osaan-dev-images` ruleset is set to active. CI's `GITHUB_TOKEN` must
    still be able to push to it.
- The Verify workflow also runs on push to `dev`, with its component plan
  computed against the commit before the push, so a combined breakage shows
  on `dev` at once.
- The task changes no docs: the existing sentences become true.

## Constraints

- **Required check plus up to date.** Decided by the PO at refinement
  ("Required check + up to date"). Two PRs that each pass can no longer
  break `dev` together. After one merge, the next PR must merge `dev` and
  wait for Verify again.
- **The settings are the PO's.** The ruleset change is an account setting.
  The agent never makes it: it gives the PO the exact settings, then checks
  them read-only with `gh api`.
- No push to `osaan-dev-images` while checking that CI can still write to
  it (`CLAUDE.md`). The check is the next Build run on `dev` recording its
  tags.

## Open questions

**None.**

## Acceptance criteria

- [ ] `gh api repos/MiguelSombrero/osaan/rules/branches/dev` lists a
      `required_status_checks` rule for `verify-passed` with strict
      (up-to-date) policy, and the `osaan-dev-images` ruleset reads
      `"enforcement": "active"`
- [ ] A throwaway PR whose `verify-passed` is red shows "Merging is blocked"
      (seen by the PO), and is closed unmerged
- [ ] The Verify workflow runs on the task's own merge to `dev` and plans
      its components from the pushed range, and `make verify` passes on the
      branch
- [ ] The first Build run after the ruleset change records its image tags on
      `osaan-dev-images`
