# Task 08: An attractive home page

- **Status:** needs-refinement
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

## Open questions

1. **Which home page: signed in, signed out, or both?** Recommended: both, in
   one look, with most effort on the signed-in one, which users see every day.
   The signed-out one makes the first impression but holds only the sign-in.
2. **What feel are you after?** For example calm and editorial, playful with
   illustrations, or bold with large type and colour. Are there sites or apps
   you like the look of?
3. **May the look go beyond today's plum and orange?** Recommended: keep the
   colours and fonts, and be bold with images, scale and motion, so that home
   still belongs with the other pages. The alternative opens the identity, and
   the other pages then need to follow.
4. **What kind of images, and from where?**
   - **Illustrations drawn for Osaan as SVG** (recommended): light, in the
     app's colours, able to move, and free of licences.
   - **Photographs:** warmer, but need a source with a licence that allows
     them in a public repository, and weigh more.
   - **Generated images:** need a tool and your approval of each.
5. **May an animation library be added?** Recommended: CSS alone, which covers
   entrances, hover and simple loops. A library is a new dependency for effects
   CSS cannot do, and can be decided once a prototype needs one.
6. **A new manager may have neither competences nor projects. What shows?**
   Recommended: the competence profile first and large, the project second
   below it. The alternatives are two equal halves, or one at a time.
7. **Does an admin without projects get the project invitation?** An admin can
   use every manager page, so `anna` would see it. Recommended: yes, the same
   rule as the Projects page itself.
8. **Can an invitation be dismissed?** Someone may never want a project.
   Recommended: no, to start with. Dismissing needs a place to remember it.
9. **What else would you like to see on home?** For example the user's own
   strongest skills, or a manager's projects at a glance. Recommended: let one
   prototype try it, with data the app already serves.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] Component tests show the competence invitation to a plain user, a
      manager and an admin without competences, the project invitation to a
      manager without projects and never to a plain user, and neither while
      loading, after a failed load or once one exists, with `npm test` in
      `ui/osaan-ui`.
- [ ] An e2e test follows each invitation to the page where the competence or
      project is created, with `make e2e-preview`.
- [ ] A browser test under reduced motion finds no running animation on home,
      with `make e2e-preview`.
- [ ] The accessibility gate scans home signed out, signed in and with each
      invitation, at both widths, and passes with `make e2e-preview`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, contrast over images included, and the PR says how.
- [ ] The PR states the size of the images home loads and that nothing on the
      page moves as they arrive.
- [ ] `make verify` is green.
