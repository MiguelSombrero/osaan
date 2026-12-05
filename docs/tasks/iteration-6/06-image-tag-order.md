# Task 06: Image tags never go backwards and are never lost

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-5

## Why

Three defects in how CI records image tags on `osaan-dev-images`:

- **A tag can move backwards.** `scripts/record-image-tags.mjs:66-75`
  (`withTags`) sets `all[app] = tag` and never checks that the new commit
  descends from the recorded one. osaan-ui's build takes 7–11 minutes, and
  the time varies. If the PO merges PR A and then PR B, both touching
  osaan-ui, and B's build finishes first, A's tag is recorded last. The
  cluster then runs A while `dev` is at B, until osaan-ui changes again.
- **A queued recording can be cancelled.** `.github/workflows/build.yml:239-241`
  puts the record job in `concurrency: osaan-dev-images`. GitHub keeps only
  one pending job per group and cancels the older one, so when three
  builds reach the record job close together, the middle one records
  nothing.
- **A failed leg loses the others' tags, for good.** Change detection is
  `git diff $BEFORE $GITHUB_SHA` (line 37), which covers only that push.
  The services matrix uses the default `fail-fast`, and the record job
  takes the whole matrix's result (lines 264-269), so one failing service
  records no service. Example: a push changes employee-service and
  skill-catalog-service, and employee-service's tests flake. Neither tag
  is recorded, and later pushes that do not touch skill-catalog never
  build its change.

## Scope

- A recorded tag is replaced only by a commit that descends from it.
  Otherwise the newer recorded tag is kept, and the job log says so.
- No build's recording is cancelled. The script's existing fetch, rebuild
  and retry handle concurrent recordings.
- Each app whose image was pushed is recorded, whatever happened to the
  other legs. A leg's failure still fails the workflow.
- An app changed by a push whose build failed is built again by the next
  run on `dev`, even if that run's push does not touch it.

## Constraints

- The record job keeps its single `contents: write` permission, and is still
  the only job with write access.
- Test against a throwaway bare repository with the existing test harness,
  never against `origin` (`CLAUDE.md`).
- Detecting changes against each app's last recorded commit, instead of
  `github.event.before`, is the suggested way to make the next run catch
  up. Another way that meets the scope is fine.

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/record-image-tags.test.mjs` covers, against a
      bare repository: recording an older commit after a newer one keeps the
      newer tag; two concurrent recordings keep both apps' tags. The first
      fails today
- [ ] A test of the change detection: an app whose recorded tag is older
      than its last change is selected for building, even when the latest
      push did not touch it. It fails today.
      `node --test scripts/*.test.mjs`
- [ ] The choice of which apps to record moves out of the workflow's shell
      step into the script, with a test: a failed service leg leaves the
      other legs' pushed apps in the list. It fails today.
      `node --test scripts/record-image-tags.test.mjs`
- [ ] A Build run dispatched on the branch, with one service's leg forced to
      fail, still pushes the other legs' images. The record job only runs on
      `dev`, so recording is proven by the test above
- [ ] `make verify` passes
