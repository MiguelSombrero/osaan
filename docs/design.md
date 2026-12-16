# Design

The standing design intent of Osaan's UIs, held against every page. It says
what holds now: no rejected directions and no history. The
[design-task skill](../.claude/skills/design-task/SKILL.md) orders how a page
is designed.

## Standard

**WCAG 2.2 AA is the minimum.** Where a choice of taste conflicts with it,
the standard wins.

## Identity

Fresh and warm, minimal and professional: orange acts, plum backs it, and
both stand out clearly, so the parts of a screen are told apart at a glance.

- **Type:** Fraunces for headings (600, tight letter spacing), DM Sans for
  everything else.
- **Shape:** rounded cards with a soft shadow rather than a heavy border, pill
  buttons, generous spacing.
- **Frame:** the top bar, the page's title band and the footer are solid plum,
  so they never blend into the page. What floats over the page, such as a save
  bar or a phone's bottom bar, is white with a plum edge and a shadow.
- **Ratings:** five segments or numbered buttons, filled up to the level in
  that level's colour (ochre, orange, rose, violet, indigo), with the level's
  name beside them. The number filled and the name tell the level; colour
  only helps. A compact summary row may leave the name out: the five segments
  still show the number filled, and a screen reader gets the level in words.
- **Profile:** the person is the page: their avatar, name (the `h1`) and email in
  the title band. Below it the roles, private to the user, sit in a tinted card
  with a lock and the words "Vain sinä näet", and the competences, which any
  signed-in user will see once profiles are public, in a white card with an eye
  and "Näkyy kaikille kirjautuneille". What is private and what is public is
  told by those words and icons, never by colour alone.
- **Home:** a cover page. It greets, shows what is new and links to the pages
  where things are done; nothing is added or changed on it.
- **My skills:** your competences are a side panel beside the catalogue from
  the tablet width up, and a sheet opened from the title band on a phone.
  They are listed best first. A level shows under the pointer before it is
  chosen; keyboard focus shows and changes nothing until Enter or Space. A
  row re-rated with the pointer moves once the pointer leaves the list, so
  that none moves under it; from the keyboard it moves at once, and focus
  goes with it.
- **Voice:** quiet. Short titles, labels and statuses are preferred to long
  prose, and the page says what it does, not what it is for.
- **Motion:** brief, and none under `prefers-reduced-motion`. Nothing moves
  for longer than five seconds.

## Colour tokens

[`globals.css`](../ui/osaan-ui/src/app/globals.css) holds every colour of the
user UI; components name a token by what it means, never by hue or value.

| Token | Meaning |
|---|---|
| `background`, `surface`, `surface-tint` | The page, a card on it, a hovered or selected area |
| `text`, `text-muted` | Body text, secondary text |
| `action` | The main action, in orange |
| `brand` | The backing plum: headings, the current selection |
| `frame` | The top bar, title band, footer and home banner |
| `accent` | Orange on the frame, where `action` would not stand out |
| `success`, `error` | Outcome of an action, each with a soft background |
| `border-control`, `line` | The edge of a control, a decorative divider |
| `focus-ring`, `focus-ring-frame` | The keyboard focus outline, on the page and on the frame |
| `rating-1` … `rating-5` | The five skill levels |

Every pair of text or control colour and its background is listed in
[`color-pairs.json`](../ui/osaan-ui/src/app/color-pairs.json) with its required
ratio, and a test computes it. A new token or pairing is added there.

## Widths

- Every page is designed, built and tested at **375 px** and **1280 px**.
- At **320 px** it reflows: the page never scrolls sideways (1.4.10). A wide
  data table may scroll inside its own area.

## Spacing

The steps are Tailwind's (4 px each); a page uses only these between
elements, so that the same relation has the same air on every page.

| Between | Space |
|---|---|
| The lines of one text group, such as a title and its sub-line | 0.25 to 0.5 rem |
| A heading and what it introduces | 0.75 rem |
| One block of text and the next, or a text and the list or button after it | 1 rem |
| A block of text and the button or link that acts on it | 1 rem, never less |
| Rows of a list | each row at least 2.75 rem high, its text 0.25 rem from the row's edge |
| The edge of a card and its content | 1.25 rem; 1.5 rem from the tablet width up |
| Cards beside or under each other | 1 rem; 1.5 rem from the tablet width up |
| One section of a page and the next | 2 rem |
| The page's edge | `--page-x` |

The space between siblings is the parent's `gap`, not a margin on each child,
so that it neither doubles nor collapses.

## Layout

- Every page has the same landmarks: header, navigation, main and footer,
  and a link that skips to main. Where there is nowhere to go, as for a
  visitor who is not signed in, there is no navigation.
- From the tablet width up, the links and the user menu are in the top bar,
  and the title band under it holds the page's name and its main action.
- On a phone the links are in a bar at the bottom of the screen; its menu
  button opens a sheet with every link, the user, the language and sign-out.
- No bar sticks to the top of the screen; a side panel stays in view while
  the page scrolls. The footer repeats the links.
- One `h1` names the page, and heading levels are not skipped.
- Find talent: the conditions are a list with one add field in the side
  panel, results come as ranked rows with the best first, and the team is a
  tray docked above the bottom bar, one entry per person, that closes when
  the focus or a click leaves it. A subscription is a saved search: the
  side panel lists them under the conditions, those with matches first,
  and a picked one loads into the conditions and its matches are the
  results. Subscribing works whether or not the search finds anyone, and
  a notice says so at the top of the page for a while, without moving the focus. A subscription is not edited:
  changed conditions are a new search.
- Sign-in, failure and not-found pages are one centred card inside the shell:
  an icon, the `h1`, one line on what happened and what to do, then the
  actions. Going somewhere is a link and doing something is a button, never
  one inside the other; on a phone each action fills the card's width.
- Reading and focus order follow what is seen.
- Nothing needs hover or dragging: every action works with a click, a tap
  and the keyboard.
- Colour is never the only way a state or a value is told.
- Text enlarged to 200 % loses no content or function.

## Checked by hand

An axe scan does not settle these, so each designed page is checked for them
in the running app, at both widths:

| Criterion | What to check |
|---|---|
| Focus not obscured (2.4.11) | Tabbing through the page, no focused element is entirely hidden under the save bar, the team tray or the bottom bar |
| Target size (2.5.8) | Each pointer target is at least 24 × 24 CSS px, or has that much room of its own |
| Status messages (4.1.3) | Saving, errors, loading and result counts are announced without moving focus: the live region is there before its text |
| Headings and landmarks | As under Layout, read from the accessibility tree, with repeated landmarks named apart |
