import { Box } from '@mui/material';
import { useRef, useState, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import LeftNav from './LeftNav';
import TopBar from './TopBar';

/**
 * The frame of every page: a skip link, the top bar (banner), the navigation and the page's
 * content as the main landmark.
 */
export function AppShell({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const [navOpen, setNavOpen] = useState(false);
  const main = useRef<HTMLElement>(null);

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <Box
        component="a"
        href="#main"
        // Not a hash change: the page's address stays as it is
        onClick={(event: React.MouseEvent) => {
          event.preventDefault();
          main.current?.focus();
        }}
        sx={{
          position: 'absolute',
          left: 12,
          top: 8,
          // Off the top whatever the text size, until it has the focus
          transform: 'translateY(calc(-100% - 8px))',
          zIndex: 'tooltip',
          px: 2.25,
          py: 1.25,
          borderRadius: 999,
          bgcolor: 'accent.main',
          color: 'accent.contrastText',
          fontWeight: 600,
          textDecoration: 'none',
          // The ring needs a plum halo on the plum bar it sits over
          '&:focus-visible': {
            transform: 'none',
            outlineColor: 'frame.contrastText',
            boxShadow: theme => `0 0 0 4px ${theme.palette.frame.main}`,
          },
        }}
      >
        {t('skipToContent')}
      </Box>
      <TopBar onMenuClick={() => setNavOpen(true)} navOpen={navOpen} />
      <Box sx={{ display: 'flex', flex: 1, minWidth: 0 }}>
        <LeftNav open={navOpen} onClose={() => setNavOpen(false)} />
        {/* minWidth: a table wider than the screen scrolls inside its container, not the page */}
        <Box
          component="main"
          id="main"
          ref={main}
          tabIndex={-1}
          sx={{
            flex: 1,
            minWidth: 0,
            px: { xs: 2, md: 5 },
            py: { xs: 2.5, md: 4 },
            // Where the skip link sends the focus: a landmark, not a control, so no ring
            '&:focus-visible': { outline: 'none' },
          }}
        >
          <Box sx={{ maxWidth: 960, mx: 'auto' }}>{children}</Box>
        </Box>
      </Box>
    </Box>
  );
}
