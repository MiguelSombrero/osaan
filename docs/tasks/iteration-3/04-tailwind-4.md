# Task 04: Tailwind CSS 4 in the User UI

- **Status:** needs-refinement
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-2

## Why

The User UI locks Tailwind 3.4.18 and loads it as a PostCSS plugin.
`tailwind.config.ts` defines custom colors, font families and focus ring
defaults. `globals.css` uses the v3 directives and defines the app's
theme tokens and utility classes. Tailwind 4.3.5 was stable at
refinement and changes the PostCSS integration, utility defaults and the
minimum supported browser versions.

## Scope

- Migrate the PostCSS integration, theme and custom utilities to the
  Tailwind 4 configuration. Check that class merging works with the
  resulting utilities.
- Preserve the UI's typography, theme colors, layout, component states
  and keyboard focus on the skill, profile, manager and subscription
  screens at desktop and narrow widths.

## Constraints

- Use [upgrade-component](../../../.claude/skills/upgrade-component/SKILL.md)
  and the [Tailwind upgrade guide](https://tailwindcss.com/docs/upgrade-guide).
- Adopt Tailwind 4's minimum supported browser versions of Safari 16.4,
  Chrome 111 and Firefox 128. Decided by the PO at refinement.
- Run after [task 02](02-next-16.md) so the build and browser baseline
  use the upgraded Next.js toolchain.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=osaan-ui` builds the standalone app with the
      Tailwind 4 PostCSS plugin and no Tailwind 3 dependency
- [ ] A Playwright regression run before and after the upgrade checks
      a computed custom theme style and visible keyboard focus
- [ ] `make cluster-verify COMPONENTS=osaan-ui` passes in all three
      browser projects. Compare the affected screens at desktop and narrow
      widths on the task branch
