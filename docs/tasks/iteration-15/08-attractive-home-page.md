# Task 08: An attractive home page

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-6, DW-7

## Why

Home is the front page of the app, and it is plain: signed in, a greeting on a
plum band and one or two lists of text, and signed out, a title and three
text cards. It has no image and almost no motion. The PO wants it to be "the
first really good looking page".

It also does not help someone who is new. A user without competences sees
other people's updates, and a manager without projects is not told that
projects exist.

## Scope

- Prototypes of a home page that is attractive to look at, trying ideas such
  as images, illustration and animation. The PO chooses one, and it is built.
- **A user without competences** sees a large invitation to create their
  competence profile, whatever their role. It leads to My skills.
- **A manager without projects** sees a large invitation, the full width of
  the page, to create their first project. It leads to where projects are
  created.
- An invitation goes away once its first competence or project exists. It
  does not show while that is loading or when it could not be read.
- Colleagues' updates and a manager's subscriptions stay reachable from home,
  where the chosen direction puts them.
- Phone and desktop widths, and all text in Finnish and English.

## Constraints

- PO, 2026-12-22: "Let's make this the first really good looking page. I want
  to test ideas, maybe use images and animations etc. This is to be
  prototyped."
- PO, 2026-12-22, on the invitations: a manager with no projects sees a "huge,
  whole page wide banner or alike that says "Create your first project" or
  something like that", and a user with no competence profile "something like
  "Create competence profile". This should show for every roles".
- The [design-task skill](../../../.claude/skills/design-task/SKILL.md) runs
  this task. Its three directions differ here in imagery and motion too, not
  only in layout, and the mockups move as the page would.
- [Task 03](03-colleague-profile-page.md) has merged, so that the names on
  home already link to profiles.
- [docs/design.md](../../design.md) binds the page: WCAG 2.2 AA, no motion
  longer than five seconds, and none under `prefers-reduced-motion: reduce`.
  Text over an image keeps its contrast.
- The browser loads images from osaan-ui itself, never from another site.
- Whether the user has competences and projects is already served to the
  browser (`useCompetences`, `useProjects`), so no service changes.
- Check by hand that text over images keeps its contrast.
- The PR states the size of the images home loads and that nothing on the
  page moves as they arrive.
- PO, 2026-12-23: both the signed-in and the signed-out home, in one look, with
  most effort on the signed-in one.
- PO, 2026-12-23: today's colours and fonts stay. The boldness is in images,
  scale and motion.
- PO, 2026-12-23: images are illustrations drawn as SVG, or generated images,
  each of which the PO approves before it is committed. No photographs. The
  agent asks which tool to use before generating any.
- PO, 2026-12-23: animation is CSS alone. If a direction the PO likes needs a
  library, the PO is asked then.
- PO, 2026-12-23: a manager with neither competences nor projects sees the
  competence invitation first and large, and the project invitation below it.
- PO, 2026-12-23: an admin without projects sees the project invitation too,
  and an invitation cannot be dismissed.
- PO, 2026-12-23: one of the three directions tries something more on home, such
  as the user's strongest skills or a manager's projects, with data the app
  already serves.
- What feel the PO is after is asked by the design-task skill's step 2, before
  any mockup.

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-24: "A1 it is", with
      "3 juuret it is" for the subscriptions and "1 Dashed plant it is", and
      "In "Vahivmmat osaamiset" lower the skill name and ratings so that they do
      not overlap with the plant stem" and "Remove "muuta" text from dashed
      plant. I think "+22" is enough to explain that there is more to be found"
  The PO looked at the built page and its drawings on `make preview`.
  PO, 2026-12-24: "Approved"
- [ ] Component tests show the competence invitation to a plain user, a
      manager and an admin without competences, the project invitation to a
      manager without projects and never to a plain user, both in that order
      when both are missing, and neither while loading, after a failed load or
      once one exists, with `npm test` in `ui/osaan-ui`.
- [ ] An e2e test follows each invitation to the page where the competence or
      project is created, with `make e2e-preview`.
- [ ] A browser test under reduced motion finds no running animation on home,
      with `make e2e-preview`.
- [ ] The accessibility gate scans home signed out, signed in and with each
      invitation, at both widths, and passes with `make e2e-preview`.
- [ ] `make verify` is green.
