# Iteration 15 — Small betterments

Goal: an employee opens a colleague's profile and adds a skill the catalogue
lacks, an admin decides which of the added skills stay, users and managers
see how skills grow, and the home page is one people enjoy opening.

An all-round iteration of small improvements to what is already there. Two
threads run through it: profiles that colleagues can open, which iteration 11
prepared, and a catalogue that grows from its users and not only from its
admins. The home page is redesigned beside them.

## Decided before refinement

The PO set the scope on 2026-12-22:

- **Names in "Colleagues' latest updates" link to the person's profile.**
- **"Browse & Add Skills" on My skills is centred.** "Now it's little bit on
  left."
- **A user adds a skill when the search does not find it.** The skill keeps
  its source and whether it is approved.
- **Added skills go to a page of their own in the admin UI**, where any admin
  approves or rejects each, and can edit it before approving.
- **A rejected skill is removed from all employees.** Telling the employee
  about it "might" come later, "but not for now".
- **The home page becomes "the first really good looking page"**, chosen from
  prototypes that may use images and animation. It invites a user without
  competences to create a profile, whatever their role, and a manager without
  projects to create the first one.
- **A profile shows how each skill has grown or declined**, "but only for
  managers and user itself". How it looks is a design task.

At refinement, on 2026-12-23, the PO decided that an added skill shows
everywhere at once and only My skills marks it as waiting, that a rejection is
not remembered, that the rating history keeps the last rating of each day, and
that the admin page for added skills is a design task too. The answers are in
the task files' Constraints.

## Done when

- **DW-1:** At desktop widths the "Browse & Add Skills" content has the same
  space on its left and right.
- **DW-2:** Any signed-in user opens a colleague's profile from their name on
  the home page and sees their name, email and competences, never their
  roles.
- **DW-3:** A user whose search finds no such skill adds it on My skills and
  rates it. The catalogue keeps it as added by a user and not yet approved.
- **DW-4:** An admin sees the skills waiting for a decision on a page of their
  own, and approves one, with or without editing its name first.
- **DW-5:** An admin rejects a skill, and it is gone from every employee's
  competences.
- **DW-6:** The home page is built to a direction the PO chose among
  prototypes, works at both widths and with reduced motion, and passes the
  accessibility gate.
- **DW-7:** Home invites any user without competences to create their profile,
  and a manager without projects to create their first one, until they have.
- **DW-8:** The history of each rating is kept with its dates, and only the
  user and managers can read it.
- **DW-9:** The user on their own profile, and a manager on a colleague's, see
  how each skill's level has changed, in a direction the PO chose. Other users
  see no trace of it.
- **DW-10:** Deselecting a skill on its card and deleting a project leave the
  keyboard focus in the page.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-15/01-centre-browse-and-add.md) | Centre Browse & Add Skills | done |
| [02](iteration-15/02-read-a-colleagues-profile.md) | Read a colleague's profile | done |
| [03](iteration-15/03-colleague-profile-page.md) | A colleague's profile page, opened from home | done |
| [04](iteration-15/04-user-added-skills.md) | User-added skills in the catalogue | done |
| [05](iteration-15/05-decide-on-added-skills.md) | Approve, edit or reject an added skill | done |
| [06](iteration-15/06-admin-review-page.md) | A page for added skills in the admin UI | done |
| [07](iteration-15/07-add-a-missing-skill.md) | Add a missing skill on My skills | done |
| [08](iteration-15/08-attractive-home-page.md) | An attractive home page | done |
| [09](iteration-15/09-record-rating-history.md) | Record how ratings change | done |
| [10](iteration-15/10-show-skill-growth.md) | Show the growth of each skill on the profile | done |
| [11](iteration-15/11-keep-focus-after-removal.md) | Keep the focus after deselecting a skill and deleting a project | done |

**Order.** Starts after [iteration 14](iteration-14.md), except 09 (PO,
2026-12-23: "Start 09"), 02 (PO, 2026-12-23: "Start 02"), 04 (PO,
2026-12-23: "Start 04 then"), 05 (PO, 2026-12-23: "Start 05") and 06 (PO,
2026-12-24: "Start 06"). 01 depends on nothing. 03 follows 02. 04, 05, 06
and 07 follow in that order, so that users can add skills only once admins can
review them. 08 follows 03, as both change the home page, and can run beside 04
to 07. 09 depends on nothing and goes early, since changes made before it ships
are lost. 10 follows 03 and 09.

## Closing notes

The `Done when` criteria were checked on 2026-12-25 against `dev` at
`f40e80fa` and the running cluster. Dev ran `osaan-ui` and
`osaan-admin-backend` `f40e80f`, `osaan-admin-ui` and `skill-catalog-service`
`123bb44`, `competence-profile-service` `b62fd75`, `project-service` `abd4764`,
and `employee-service` and `competence-matching-service` `8270f1e`. On those
images `osaan-admin-ui-e2e` 71 (21 passed, 7 skipped) and `cluster-smoke` 92
(10 passed) passed. `osaan-ui-e2e` 92 had 361 passed, 422 skipped and 1 failed,
a test at fault and not the app (below).

- **Seen running on `dev`**, in execution 92 unless named:
  - DW-1: `osaan-ui-styles.spec.ts` measures the space at 1440 and 1920 px.
  - DW-2: `osaan-ui.spec.ts` opens a colleague's profile from home as a plain
    user, and reads no roles in the response.
  - DW-3: `osaan-ui.spec.ts` adds a skill, rates it, saves it and finds it
    marked as waiting after a reload.
  - DW-6 and DW-7: the reduced motion and invitation tests, and the
    accessibility gate's home scenes. The PO's choice and approval are quoted
    in [task 08](iteration-15/08-attractive-home-page.md).
  - DW-8 and DW-9: `osaan-ui.spec.ts` sees a changed rating on the own profile
    and a seeded one as a manager, and no history as a plain user. The PO's
    choice is quoted in [task 10](iteration-15/10-show-skill-growth.md).
  - DW-10: `projects.spec.ts` deletes a project with the keyboard, in three
    browsers. `skill-card.test.tsx` covers the X.
- **Shown by CI only**, against the preview stack: DW-4 and DW-5.
  `admin-suggested.spec.ts` approves a skill under an edited name and rejects
  another; it is skipped on `dev`, where the admin tests cannot add a skill as
  a user. `DecideSkillsIT` holds the first decision,
  `SkillDeletedEventProducerIT` sends the rejection's event and
  `SkillDeletedEventConsumerIT` removes the competences on it.
- **No criterion's wording changed** at close-out.
- No release carries this iteration yet. Staging runs `v2026.12.5`.

Dropped or not taken up:

- No page was tried with a screen reader. Dropped: the accessibility gate and
  the keyboard tests hold what they can, as in earlier iterations.
- On a phone at 200% text with wider text spacing, the signed-out pages scroll
  sideways because of the header's sign-in button. Dropped: it takes both
  settings at once, and everything can still be reached.
- Clicking the X on a skill's card with a mouse leaves the card's "click to
  select" hint showing. Dropped: the hint is true, as the skill was just
  deselected.
- The mutation survivors are justified in the tasks' PRs. Dropped.

The findings the checks left:

- `osaan-ui-e2e` 90, 91 and 92 failed on `an open phone menu keeps the page
  behind it from scrolling`, in WebKit alone. WebKit applies the scroll lock
  about a frame after the menu shows, and the test scrolled before that. It
  now waits two frames. Fixed in the closing PR.
- `osaan-admin-ui-e2e` 66 and 69 failed on the admin backend's limit of 120
  requests a minute. Dev now allows 600, and staging keeps 120, in
  [PR 346](https://github.com/MiguelSombrero/osaan/pull/346).
- The account menu was missing for 15 seconds once more, in execution 89.
  Cause not found; `a11y-account-menu-flake` in `docs/common-failures.md`.
