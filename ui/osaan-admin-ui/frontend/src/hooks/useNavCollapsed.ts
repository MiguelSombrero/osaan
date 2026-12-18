import { useMediaQuery, useTheme } from '@mui/material';

/**
 * Whether the screen is too narrow for the permanent navigation drawer. Read at once, not after
 * the first render, so that a phone never shows the permanent drawer. A script, not a CSS rule: the
 * top bar's menu button and the drawer must agree, and jsdom reads every media rule as if it matched.
 */
export function useNavCollapsed(): boolean {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });
}
