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
| [01](iteration-15/01-centre-browse-and-add.md) | Centre Browse & Add Skills | refined |
| [02](iteration-15/02-read-a-colleagues-profile.md) | Read a colleague's profile | done |
| [03](iteration-15/03-colleague-profile-page.md) | A colleague's profile page, opened from home | refined |
| [04](iteration-15/04-user-added-skills.md) | User-added skills in the catalogue | done |
| [05](iteration-15/05-decide-on-added-skills.md) | Approve, edit or reject an added skill | done |
| [06](iteration-15/06-admin-review-page.md) | A page for added skills in the admin UI | in-progress |
| [07](iteration-15/07-add-a-missing-skill.md) | Add a missing skill on My skills | refined |
| [08](iteration-15/08-attractive-home-page.md) | An attractive home page | refined |
| [09](iteration-15/09-record-rating-history.md) | Record how ratings change | done |
| [10](iteration-15/10-show-skill-growth.md) | Show the growth of each skill on the profile | refined |
| [11](iteration-15/11-keep-focus-after-removal.md) | Keep the focus after deselecting a skill and deleting a project | needs-refinement |

**Order.** Starts after [iteration 14](iteration-14.md), except 09 (PO,
2026-12-23: "Start 09"), 02 (PO, 2026-12-23: "Start 02"), 04 (PO,
2026-12-23: "Start 04 then"), 05 (PO, 2026-12-23: "Start 05") and 06 (PO,
2026-12-24: "Start 06"). 01 depends on nothing. 03 follows 02. 04, 05, 06
and 07 follow in that order, so that users can add skills only once admins can
review them. 08 follows 03, as both change the home page, and can run beside 04
to 07. 09 depends on nothing and goes early, since changes made before it ships
are lost. 10 follows 03 and 09.
