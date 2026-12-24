# Design

## Standard

**[WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) is the minimum for both UIs.**
The [design-task skill](../.claude/skills/design-task/SKILL.md) covers the PO's
choice and review. Raise changes to the identity with the PO.

Use these defaults for new pages. Keep page-specific exceptions local.
Follow the linked components for patterns and read values from the theme.
Examples and utilities refer to the user UI. The admin UI applies the
identity through its MUI theme ([Admin UI](#admin-ui)).

## Identity

Fresh, warm, minimal and professional. Solid plum frames the work. Orange
draws the eye to actions. White cards group related information on a warm
background. Let spacing, type and alignment show what belongs together.
Reuse the shell's Osaan wordmark with its orange dot.

## Layout

- Start with [AppShell](../ui/osaan-ui/src/components/layout/app-shell.tsx).
  It supplies the skip link, header, navigation, main and footer. Omit
  navigation where there is nowhere to go. The footer repeats the links.
- Put the page name, optional short subtitle and optional page action in
  [PageHeader](../ui/osaan-ui/src/components/layout/page-header.tsx).
  Align the band and content with the shell's centred `Container`
  (`max-w-7xl`, `--page-x` gutters). Let the action wrap below a long title.
- At tablet width (`md`, 48rem) and above, put links and the user menu in
  the top bar. Keep side panels in view as the page scrolls. No top bar
  sticks. On phones use bottom navigation with a sheet for all links,
  account, language and sign-out. Stack content in reading order.
- Group independent sections in cards. For items people compare, use rows
  with aligned values and dividers inside one card. See
  [profile](../ui/osaan-ui/src/components/profile/skills-card.tsx) and
  [ranked results](../ui/osaan-ui/src/components/manager/result-list.tsx).

## Typography

One `h1` names the page. Choose heading levels by nesting, without skips.
Choose size by role. A section, a summary card and a side panel can all
have an `h2`. Use the theme's line heights and tight heading letter spacing.

| Role | Default | User UI size |
|---|---|---|
| Page title on plum | Fraunces 600, frame text | `text-3xl md:text-4xl` |
| Main section, e.g. profile | Fraunces 600, plum | `text-2xl` |
| Summary card or results heading | Fraunces 600, plum | `text-xl` |
| Side panel or dialog title | Fraunces 600, plum | `text-lg` |
| Subheading | Fraunces 500, plum | `text-lg` |
| Body and repeated row labels | DM Sans 400, 500 for emphasis | `text-base` |
| Secondary text and control labels | DM Sans 400, 500 for actions | `text-sm` |
| Compact metadata | DM Sans 400 | `text-xs` |

Keep the larger welcome title on the landing page. Reserve DM Mono for
the save summary and search indicator.

## Colour tokens

Use only theme tokens named by meaning. In the user UI, define colours in
[globals.css](../ui/osaan-ui/src/app/globals.css) and register each pairing
and its required contrast in [color-pairs.json](../ui/osaan-ui/src/app/color-pairs.json).
Include interactive states.

| Where | Use |
|---|---|
| Page and cards | `background`, `surface`, `text`, `text-muted` |
| Top bar, title band, home invitation and footer | `frame`, `frame-text`, `frame-hover` |
| Main action on light surfaces / plum | `action` / `accent`, each with its own text and hover tokens |
| Unavailable action | `disabled-text` on `disabled-bg` |
| Heading or selection | `brand`. Hover and selection may use `surface-tint`. Mark selection with words, a check or a changed control too |
| Outcome | `success` or `error` on its soft background, with text |
| Control edge / decorative divider | `border-control` / `line` |
| Focus | `focus-ring` on light surfaces, `focus-ring-frame` on plum. Use `on-surface` inside `on-frame` for a light menu |

Never convey state or value by colour alone. For ratings use five segments
or numbered buttons. Fill up to the level in its `rating-1` … `rating-5` colour
(ochre, orange, rose, violet, indigo). Show the name alongside. Compact
summaries may omit the visible name if the count and accessible name remain.

## Admin UI

The admin UI keeps MUI and takes osaan-ui's identity in
[theme.ts](../ui/osaan-admin-ui/frontend/src/theme.ts): the same token
values, Fraunces and DM Sans from the same font files, and osaan-ui's
sizes (headings follow the Typography table, rounded cards of 1.125 rem,
pill buttons, fields with a 3:1 edge). It looks like one product with the
user UI, laid out as an admin tool: a title, a card with the add field and a
card with the table, 56 px rows under a soft plum header. Spacing stays MUI's
8 px step, every value of which is on the 4 px scale.

Components never set a colour. They name a theme role (`color="primary"`,
`sx={{ color: 'text.secondary' }}`); `colours.test.ts` fails on a hex,
`rgb()` or `hsl()` colour or a MUI colour import anywhere in `src/` but
`theme.ts`. A new colour pairing is declared in `colorPairs` beside the
palette, and `theme.test.ts` computes each pair's WCAG ratio. A token's value
follows osaan-ui's `globals.css`: change both or the test fails.

| Role | Means | osaan-ui token |
|---|---|---|
| `primary` | The main action, links, text buttons, in orange | `action`, `action-text`, `action-hover` |
| `secondary` | The backing colour, plum: headings, the current selection. `light` is the soft tint behind a selection or table header | `brand`, `brand-text`, `brand-soft` |
| `error`, `success` | An outcome; `light` is its soft background | `error`, `success`, `*-soft` |
| `warning`, `info` | A notice, plum on its tint. There is no amber | `brand` on `brand-soft` |
| `text.primary`, `text.secondary`, `text.disabled` | Text, muted text, an unavailable control's text | `text`, `text-muted`, `disabled-text` |
| `background.default`, `paper`, `tint` | The page, a card, a hovered row or menu item | `background`, `surface`, `surface-tint` |
| `action.hover`, `selected`, `disabledBackground` | A control's states | `surface-tint`, `brand-soft`, `disabled-bg` |
| `frame` | The plum bar with its text, `hover` and the `focus` ring that shows on it | `frame`, `frame-text`, `frame-hover`, `focus-ring-frame` |
| `accent` | The orange that stands out on the frame | `accent`, `accent-text`, `accent-hover` |
| `focus.main` | The focus ring on light surfaces: 2 px, offset 2 px, on every control | `focus-ring` |
| `control.border` | The edge of a field or button | `border-control` |
| `divider` | A decorative line only | `line` |

The shell is [AppShell](../ui/osaan-admin-ui/frontend/src/components/AppShell.tsx):
a skip link, a thin plum top bar with the Osaan wordmark and "Ylläpito", a
white left navigation and the page in `main`, which the skip link focuses.
Below `md` (768 px) the navigation is a drawer that the bar's menu button
opens, not a bottom bar. Its right edge is one menu with the admin's name,
the language choice and sign-in or sign-out, never a profile (the admin UI
has none). Until `/api/user` has answered, and while it answers an error, the
menu offers the language alone. A user without the ADMIN role gets no
navigation at all. Every page opens with
[PageHeader](../ui/osaan-admin-ui/frontend/src/components/PageHeader.tsx): the one `h1`, a
short description and the page's main action, which wraps below a long title
and fills the width on a phone.

Sign-in failure, a failed session check, an error and not found use
[StatusPage](../ui/osaan-admin-ui/frontend/src/components/StatusPage.tsx), osaan-ui's
status page in MUI: one centred card inside the shell, as the Page-specific rules
below say. A link that goes to another address is a link (sign-in, sign-out, back to
Skills); an action in place is a button (retry, reload). A page's error is caught
inside the shell, so the top bar and sign-out stay; only an error in the shell itself
shows the card alone. A user without the ADMIN role gets sign-out only and no word
of the admin UI, the top bar's "Ylläpito" included.

The page's content is one column of at most 960 px, centred in `main`. On Skills
one field is both the search and the add; a create's and a delete's outcome
shows in one status area under it, a refused name at the field, and a failed
request names the skill. A delete button is named after its skill. A list
pages with named "Edellinen" and "Seuraava" buttons (at least 44 px, greyed and
`aria-disabled` when unavailable, so the focus is kept), "Sivu 2 / 6" and a
labelled "Rivejä sivulla" selector.

Motion follows osaan-ui. Under `prefers-reduced-motion: reduce` the theme
stops every animation and transition, MUI's fades included; MUI's ripples are off, so a state is a solid colour. A
spinner turns three times (4.2 s, under WCAG 2.2.2's five seconds) and then
rests as an arc; under reduced motion it is that arc from the start.

## Spacing

Follow the 4 px scale. Use the parent's `gap` between siblings.

| Relationship | Space in rem |
|---|---|
| Title and sub-line | 0.25–0.5 |
| Heading to content | 0.75 |
| Text to next block, list or action | 1, never less before an action |
| List row | Minimum height 2.75, vertical padding 0.25 |
| Card padding | 1.25, from tablet 1.5 |
| Between cards | 1, from tablet 1.5 |
| Between page sections | 2 |

## Controls and feedback

- Use `rounded-card bg-surface shadow-card` for ordinary cards,
  `rounded-field` for fields and pills for buttons. Reserve `shadow-lifted`
  for overlays. Floating bars are white with a plum edge.
- A link goes somewhere. A button acts. Never nest them. Use
  [Button or buttonClasses](../ui/osaan-ui/src/components/ui/button.tsx).
  Emphasise one action per group. On light surfaces use `primary`, with
  `secondary` or `ghost` for alternatives. On plum use `accent` and `frame`.
  Reserve `danger` for destructive actions.
- “Tallenna profiili” in the [white save bar](../ui/osaan-ui/src/components/competences/selection-summary-bar.tsx)
  is a primary button. “Luo osaamisprofiili” on the [plum invitation](../ui/osaan-ui/src/components/home/invitation.tsx)
  opens My skills, so it is an accent link.
- Reuse the same [line icon](../ui/osaan-ui/src/components/layout/icon.tsx)
  and verb for the same action. Hide decorative icons from assistive
  technology. Name icon-only controls. Include the item in the accessible
  name of a repeated action, e.g. “Poista Java”.
- Keep the voice quiet. Use short titles and verb labels in Finnish and
  English. Label fields explicitly. Place errors beside the field and
  tell the user how to fix them. Preserve their input.
- Keep feedback where the content belongs. In
  [Find talent](../ui/osaan-ui/src/app/manager/page.tsx), the initial prompt
  (“Lisää hakuehto ja hae”), loading (“Ladataan…”), zero matches
  (“Työntekijöitä ei löytynyt”), failure with retry (“Yritä uudelleen”)
  and results occupy the same area. Use `EmptyState` and `ErrorState`.
- Prevent duplicate submissions while saving. Announce the outcome.
  Keep motion brief, at most five seconds. Disable motion under
  `prefers-reduced-motion: reduce`.

## Page-specific rules

- **Home** greets, shows news and links to work. All edits happen elsewhere.
  It is the roomy page of the app: large type, full-width sections and
  [drawn plants](../ui/osaan-ui/src/components/home/art.tsx) that say the same
  as the text beside them (a leaf for each rating level). They grow once as
  the page opens or as it is scrolled, and are complete and still without
  motion. An invitation to create something shows only once it is known that
  there is nothing, and cannot be dismissed. Other pages stay quiet.
- **Profile** puts the avatar, name (`h1`) and email in the title band.
  Private roles use a tinted card, lock and “Vain sinä näet”. Competences
  use a white card, eye and “Näkyy kaikille kirjautuneille” for their
  intended audience when profiles become public.
  A colleague's page has the same title band and competences card, without
  roles or edit links, and at its own address a link to `/profile`.
  A person's name links to it, and a link that opens a new tab says so.
  For the user and managers, a skill's row also shows its last change and
  opens the [history as a vine](../ui/osaan-ui/src/components/profile/skill-history.tsx):
  growth and decline look alike in colour and weight.
- **My skills** lists competences best first in a side panel beside the
  catalogue from tablet width up, in a sheet opened from the title band
  on phones. Hover previews a rating. Focus alone changes nothing.
  Enter or Space commits.
  Reorder when the pointer leaves the list, or immediately for keyboard
  changes with focus following the row.
  The catalogue column is centred in the area right of the panel, not aligned
  with the title band's container; its text stays left-aligned.
- **Find talent** puts conditions and one add field above subscriptions in
  the side panel. List subscriptions with matches first. Picking one loads
  its conditions and ranked results, best first. Changed conditions start
  a new search and leave the saved one intact. Allow subscriptions even
  with zero matches. Show a brief notice at the top and announce the
  outcome without moving focus. Dock the team tray above bottom navigation,
  one entry per person. Close it on focus or click outside.
- **Sign-in, failure and not found** use [StatusPage](../ui/osaan-ui/src/components/status-page.tsx).
  Centre one card in the shell with an icon, `h1`, one line explaining
  what happened and what to do, then actions, full width on phones.

## Widths

Design, build and test at **375 and 1280 CSS px**. At **320 CSS px** the page
reflows without horizontal scrolling. A table requiring two dimensions may
scroll within its own area. Check long Finnish labels, names and email
addresses where columns change.

## Checked by hand

Check the running page at both design widths alongside the axe scan.

| Check | Passes when |
|---|---|
| Structure | The accessibility tree matches the headings and landmarks. Repeated landmarks have distinct names |
| Operability | Reading and focus order match the layout. Click, tap and keyboard work without hover or dragging |
| Focus (2.4.11) | Focus stays visible around fixed bars and trays. A modal contains focus and returns it to the opener or logical next control on close |
| Targets (2.5.8) | Targets measure at least 24 × 24 CSS px or meet a [WCAG exception](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| Status (4.1.3) | Loading, counts, saves and errors are announced without taking focus. The live region exists before its text |
| Text (1.4.4, 1.4.12) | Content and controls remain usable with text enlarged to 200% and with [user spacing overrides](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) |
