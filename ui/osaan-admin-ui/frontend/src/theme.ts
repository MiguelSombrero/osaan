import { enUS, fiFI } from '@mui/material/locale';
import { createTheme } from '@mui/material/styles';

/**
 * osaan-ui's tokens (ui/osaan-ui/src/app/globals.css, `:root`) by meaning, the same values.
 * Each key is a token's name in camelCase, which theme.test.ts compares with that file.
 * Nothing else under src/ sets a colour (colours.test.ts).
 */
export const tokens = {
  background: '#fbf5f2',
  surface: '#ffffff',
  surfaceTint: '#f8eaf2',
  text: '#2a1526',
  textMuted: '#685061',
  action: '#b0440a',
  actionText: '#ffffff',
  actionHover: '#933707',
  disabledBg: '#ede4e9',
  disabledText: '#655560',
  brand: '#561c4b',
  brandText: '#ffffff',
  brandSoft: '#f5e0ee',
  frame: '#471540',
  frameText: '#fff3f8',
  frameHover: '#5e2455',
  accent: '#ffae72',
  accentText: '#2a1526',
  accentHover: '#ffc299',
  line: '#efdfe8',
  borderControl: '#8f7286',
  success: '#1f6141',
  successSoft: '#e3f2e8',
  error: '#a1202e',
  errorText: '#ffffff',
  errorSoft: '#fce6e7',
  focusRing: '#561c4b',
  focusRingFrame: '#ffae72',
} as const;

const t = tokens;

type Role = { main: string; contrastText: string };

declare module '@mui/material/styles' {
  interface Palette {
    frame: Role & { hover: string; focus: string };
    accent: Role & { hover: string };
    focus: { main: string };
    control: { border: string };
  }
  interface PaletteOptions {
    frame?: Role & { hover: string; focus: string };
    accent?: Role & { hover: string };
    focus?: { main: string };
    control?: { border: string };
  }
  interface TypeBackground {
    tint: string;
  }
}

/**
 * What each role means. MUI's own roles carry osaan-ui's meanings:
 * - `primary`: the main action, in orange (`--action`). Also links and the text buttons.
 * - `secondary`: the backing colour, plum (`--brand`): headings, the current selection.
 *   `light` is the soft tint behind a selection or a table header.
 * - `error`, `success`: an outcome, with its soft background in `light`.
 * - `warning`, `info`: a notice, in plum on its tint like `secondary`; osaan has no amber.
 * - `text.primary`, `text.secondary` (muted), `text.disabled`.
 * - `background.default` the page, `paper` a card, `tint` a hovered row or menu item.
 * - `action.hover` is the tint, `selected` the soft plum, `disabled` and `disabledBackground` the pair of an unavailable control.
 * - `divider` is decorative only; `control.border` is the edge of a field or button.
 * Custom roles: `frame` the plum bars, with the `focus` ring that shows on them; `accent` the orange
 * that stands out on the frame; `focus.main` the ring on light surfaces.
 */
const palette = {
  primary: {
    main: t.action,
    light: t.accentHover,
    dark: t.actionHover,
    contrastText: t.actionText,
  },
  secondary: { main: t.brand, light: t.brandSoft, dark: t.frame, contrastText: t.brandText },
  error: { main: t.error, light: t.errorSoft, dark: t.error, contrastText: t.errorText },
  success: { main: t.success, light: t.successSoft, dark: t.success, contrastText: '#ffffff' },
  warning: { main: t.brand, light: t.brandSoft, dark: t.frame, contrastText: t.brandText },
  info: { main: t.brand, light: t.brandSoft, dark: t.frame, contrastText: t.brandText },
  background: { default: t.background, paper: t.surface, tint: t.surfaceTint },
  text: { primary: t.text, secondary: t.textMuted, disabled: t.disabledText },
  divider: t.line,
  action: {
    active: t.textMuted,
    hover: t.surfaceTint,
    selected: t.brandSoft,
    focus: t.brandSoft,
    disabled: t.disabledText,
    disabledBackground: t.disabledBg,
  },
  frame: { main: t.frame, contrastText: t.frameText, hover: t.frameHover, focus: t.focusRingFrame },
  accent: { main: t.accent, contrastText: t.accentText, hover: t.accentHover },
  focus: { main: t.focusRing },
  control: { border: t.borderControl },
};

/** A foreground and the background it sits on, as dotted paths into the palette. `min` is the WCAG 2.x ratio it needs. */
export type ColorPair = { use: string; fg: string; bg: string; min: number };

export const colorPairs: ColorPair[] = [
  { use: 'Text on the page', fg: 'text.primary', bg: 'background.default', min: 4.5 },
  { use: 'Text on a card', fg: 'text.primary', bg: 'background.paper', min: 4.5 },
  {
    use: 'Text on a hovered row or menu item',
    fg: 'text.primary',
    bg: 'background.tint',
    min: 4.5,
  },
  {
    use: 'Text on a selected item or table header',
    fg: 'text.primary',
    bg: 'secondary.light',
    min: 4.5,
  },
  { use: 'Text on an error message', fg: 'text.primary', bg: 'error.light', min: 4.5 },
  { use: 'Muted text on the page', fg: 'text.secondary', bg: 'background.default', min: 4.5 },
  {
    use: 'Muted text on a card, placeholder, icon',
    fg: 'text.secondary',
    bg: 'background.paper',
    min: 4.5,
  },
  { use: 'Muted text on a hovered row', fg: 'text.secondary', bg: 'background.tint', min: 4.5 },
  { use: 'Muted text on a table header', fg: 'text.secondary', bg: 'secondary.light', min: 4.5 },
  { use: 'Label of a main action', fg: 'primary.contrastText', bg: 'primary.main', min: 4.5 },
  {
    use: 'Label of a main action, hovered',
    fg: 'primary.contrastText',
    bg: 'primary.dark',
    min: 4.5,
  },
  {
    use: 'Main action as a button edge on a card',
    fg: 'primary.main',
    bg: 'background.paper',
    min: 3,
  },
  {
    use: 'Main action as a button edge on the page',
    fg: 'primary.main',
    bg: 'background.default',
    min: 3,
  },
  { use: 'Orange text or link on a card', fg: 'primary.main', bg: 'background.paper', min: 4.5 },
  {
    use: 'Orange text or link on the page',
    fg: 'primary.main',
    bg: 'background.default',
    min: 4.5,
  },
  { use: 'Text button, hovered', fg: 'primary.main', bg: 'background.tint', min: 4.5 },
  { use: 'Unavailable control', fg: 'text.disabled', bg: 'action.disabledBackground', min: 4.5 },
  { use: 'Heading on the page', fg: 'secondary.main', bg: 'background.default', min: 4.5 },
  { use: 'Heading on a card', fg: 'secondary.main', bg: 'background.paper', min: 4.5 },
  {
    use: 'Heading, selected item or table header on its tint',
    fg: 'secondary.main',
    bg: 'secondary.light',
    min: 4.5,
  },
  { use: 'Heading on a hovered row', fg: 'secondary.main', bg: 'background.tint', min: 4.5 },
  {
    use: 'Label on the backing colour',
    fg: 'secondary.contrastText',
    bg: 'secondary.main',
    min: 4.5,
  },
  { use: 'Notice text on its tint', fg: 'warning.main', bg: 'warning.light', min: 4.5 },
  { use: 'Text on the frame', fg: 'frame.contrastText', bg: 'frame.main', min: 4.5 },
  { use: 'Text on the frame, hovered', fg: 'frame.contrastText', bg: 'frame.hover', min: 4.5 },
  { use: 'Tooltip text', fg: 'frame.contrastText', bg: 'frame.main', min: 4.5 },
  { use: 'Label on an accent fill', fg: 'accent.contrastText', bg: 'accent.main', min: 4.5 },
  {
    use: 'Label on an accent fill, hovered',
    fg: 'accent.contrastText',
    bg: 'accent.hover',
    min: 4.5,
  },
  { use: 'Accent text on the frame', fg: 'accent.main', bg: 'frame.main', min: 4.5 },
  { use: 'Field and button edge on a card', fg: 'control.border', bg: 'background.paper', min: 3 },
  { use: 'Field edge on the page', fg: 'control.border', bg: 'background.default', min: 3 },
  { use: 'Focus ring on a card', fg: 'focus.main', bg: 'background.paper', min: 3 },
  { use: 'Focus ring on the page', fg: 'focus.main', bg: 'background.default', min: 3 },
  { use: 'Focus ring on a hovered row', fg: 'focus.main', bg: 'background.tint', min: 3 },
  { use: 'Focus ring on a selected item', fg: 'focus.main', bg: 'secondary.light', min: 3 },
  { use: 'Focus ring on the frame', fg: 'frame.focus', bg: 'frame.main', min: 3 },
  { use: 'Error text on a card', fg: 'error.main', bg: 'background.paper', min: 4.5 },
  { use: 'Error text on the page', fg: 'error.main', bg: 'background.default', min: 4.5 },
  { use: 'Error text on its tint', fg: 'error.main', bg: 'error.light', min: 4.5 },
  { use: 'Error as a field edge', fg: 'error.main', bg: 'background.paper', min: 3 },
  { use: 'Label of a destructive fill', fg: 'error.contrastText', bg: 'error.main', min: 4.5 },
  { use: 'Success text on its tint', fg: 'success.main', bg: 'success.light', min: 4.5 },
  { use: 'Success text on a card', fg: 'success.main', bg: 'background.paper', min: 4.5 },
];

const display = "'Fraunces', Georgia, serif";
const sans = "'DM Sans', system-ui, sans-serif";
const shadowCard = '0 1px 2px rgb(71 21 64 / 0.08), 0 8px 24px rgb(71 21 64 / 0.08)';
const shadowLifted = '0 -2px 4px rgb(71 21 64 / 0.08), 0 14px 32px rgb(71 21 64 / 0.22)';
const radiusCard = 18;

const heading = (size: string, weight: number, line: string) => ({
  fontFamily: display,
  fontSize: size,
  fontWeight: weight,
  lineHeight: line,
  letterSpacing: '-0.02em',
  color: t.brand,
});

const theme = createTheme({
  palette,
  // osaan-ui's `md` (48 rem, docs/design.md): where the navigation leaves its drawer for the page
  breakpoints: { values: { xs: 0, sm: 600, md: 768, lg: 1200, xl: 1536 } },
  // Every step is a multiple of osaan-ui's 4 px scale, so spacing stays MUI's default
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: sans,
    fontWeightLight: 300,
    fontWeightRegular: 400,
    fontWeightMedium: 500,
    fontWeightBold: 500,
    // Heading sizes follow osaan-ui's type table (docs/design.md)
    h1: {
      ...heading('1.875rem', 600, '2.25rem'),
      '@media (min-width:768px)': { fontSize: '2.25rem', lineHeight: '2.5rem' },
    },
    h2: heading('1.5rem', 600, '2rem'),
    h3: heading('1.25rem', 600, '1.75rem'),
    h4: heading('1.125rem', 600, '1.75rem'),
    h5: heading('1.125rem', 500, '1.75rem'),
    h6: heading('1.125rem', 500, '1.75rem'),
    subtitle1: { fontSize: '1rem', lineHeight: '1.5rem', color: t.textMuted },
    subtitle2: { fontSize: '0.875rem', lineHeight: '1.25rem', fontWeight: 500 },
    body1: { fontSize: '1rem', lineHeight: '1.5rem' },
    body2: { fontSize: '0.875rem', lineHeight: '1.25rem' },
    caption: { fontSize: '0.75rem', lineHeight: '1rem' },
    button: { fontSize: '0.875rem', fontWeight: 500, textTransform: 'none', letterSpacing: 0 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: t.background, color: t.text },
        // html makes it more specific than a component's own `outline: 0`
        'html *:focus-visible': { outline: `2px solid ${t.focusRing}`, outlineOffset: 2 },
        // A field draws its ring around the whole field, not around the input inside it
        'html .MuiInputBase-input:focus-visible': { outline: 'none' },
        // Nothing moves, fades or spins for a user who asked for less motion (WCAG 2.3.3)
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animation: 'none !important',
            transition: 'none !important',
            scrollBehavior: 'auto !important',
          },
        },
      },
    },
    // A ripple lightens the control it runs on, under its label, and moves: states are solid colours instead
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiPaper: {
      defaultProps: { elevation: 1 },
      styleOverrides: {
        root: { backgroundImage: 'none', borderRadius: radiusCard, boxShadow: shadowCard },
        outlined: { boxShadow: 'none', border: `1px solid ${t.line}` },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: t.frame,
          color: t.frameText,
          boxShadow: 'none',
          borderRadius: 0,
          '& *:focus-visible': { outlineColor: t.focusRingFrame },
          // Light text on a light hover tint would vanish
          '& .MuiButton-root:hover, & .MuiIconButton-root:hover': { backgroundColor: t.frameHover },
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: t.frame,
          color: t.frameText,
          fontSize: '0.875rem',
          lineHeight: '1.25rem',
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 999,
          minHeight: 40,
          padding: '8px 20px',
          '&.Mui-disabled': {
            backgroundColor: t.disabledBg,
            color: t.disabledText,
            borderColor: t.disabledBg,
          },
          '&:hover': { backgroundColor: t.surfaceTint },
        },
        sizeLarge: { minHeight: 48, padding: '10px 28px', fontSize: '1rem' },
        contained: {
          '&:hover': { backgroundColor: t.actionHover },
          '&.MuiButton-colorError:hover': { backgroundColor: t.error },
        },
        outlined: { borderColor: t.borderControl, '&:hover': { borderColor: t.borderControl } },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { '&:hover': { backgroundColor: t.surfaceTint } } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: radiusCard,
          backgroundColor: t.surface,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: t.borderControl, borderWidth: 1 },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: t.brand },
          '&.Mui-focused': { outline: `2px solid ${t.focusRing}`, outlineOffset: 2 },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: t.borderControl,
            borderWidth: 1,
          },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: t.error },
        },
        input: { padding: '12px 16px' },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: { '&.Mui-focused': { color: t.brand }, '&.Mui-error': { color: t.error } },
      },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { '&.Mui-error': { color: t.error } } },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottom: `1px solid ${t.line}`,
          padding: '6px 24px',
          '@media (max-width:639px)': { paddingInline: 16 },
        },
        head: {
          backgroundColor: t.brandSoft,
          color: t.brand,
          fontWeight: 500,
          padding: '14px 24px',
          '@media (max-width:639px)': { paddingInline: 16 },
          '& .MuiTableSortLabel-root, & .MuiTableSortLabel-root:hover, & .MuiTableSortLabel-root.Mui-active':
            {
              color: t.brand,
            },
          '& .MuiTableSortLabel-icon': { color: `${t.brand} !important` },
        },
      },
    },
    MuiTableRow: {
      styleOverrides: { root: { '& > td': { height: 56 } } },
    },
    MuiTablePagination: {
      styleOverrides: { root: { color: t.textMuted } },
    },
    MuiDrawer: {
      styleOverrides: { paper: { borderRadius: 0 } },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: radiusCard, boxShadow: shadowLifted } },
    },
    MuiMenu: {
      styleOverrides: { paper: { borderRadius: 10, boxShadow: shadowLifted } },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          '&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible': {
            backgroundColor: t.brandSoft,
            color: t.brand,
          },
          '&.Mui-selected .MuiListItemIcon-root': { color: t.brand },
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          '&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible': {
            backgroundColor: t.brandSoft,
            color: t.brand,
          },
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: ({ ownerState }) => {
          const [bg, fg] = {
            error: [t.errorSoft, t.error],
            success: [t.successSoft, t.success],
            warning: [t.brandSoft, t.brand],
            info: [t.brandSoft, t.brand],
          }[ownerState.severity ?? 'success'];
          return { borderRadius: 10, backgroundColor: bg, color: fg };
        },
      },
    },
    // A spinner that never stops would break WCAG 2.2.2: it turns three times (4.2 s), then rests as an arc
    MuiCircularProgress: {
      styleOverrides: {
        root: { '&.MuiCircularProgress-indeterminate': { animationIterationCount: 3 } },
        circle: { animationIterationCount: 3 },
      },
    },
  },
});

/** The theme with MUI's own texts (table pagination, close buttons) in the given language. */
export const themeFor = (language: string) => createTheme(theme, language === 'en' ? enUS : fiFI);
