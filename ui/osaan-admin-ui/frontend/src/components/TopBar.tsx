import MenuIcon from '@mui/icons-material/Menu';
import { useIsAdmin } from '@/hooks/useAuth';
import { useNavCollapsed } from '@/hooks/useNavCollapsed';
import { AppBar, Box, IconButton, Toolbar, type Theme } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import UserMenu from './UserMenu';

interface TopBarProps {
  /** Opens the navigation where it is collapsed; the button shows only there */
  onMenuClick?: () => void;
  navOpen?: boolean;
}

export default function TopBar({ onMenuClick, navOpen = false }: TopBarProps) {
  const collapsed = useNavCollapsed();
  const isAdmin = useIsAdmin();
  const { t } = useTranslation();

  const wordmark = (
    <span>
      Osaan
      <Box component="span" aria-hidden="true" sx={{ color: 'accent.main' }}>
        .
      </Box>
      {/* Nothing for anyone else to learn that an admin UI exists */}
      {isAdmin && (
        <>
          {' '}
          <Box
            component="span"
            sx={theme => ({
              fontFamily: theme.typography.fontFamily,
              fontSize: '0.8rem',
              fontWeight: 500,
              ml: 0.75,
              letterSpacing: 0,
            })}
          >
            Ylläpito
          </Box>
        </>
      )}
    </span>
  );
  const wordmarkSx = (theme: Theme) => ({
    fontFamily: theme.typography.h1.fontFamily,
    fontSize: '1.3rem',
    fontWeight: 600,
    letterSpacing: '-0.02em',
    color: 'inherit',
    textDecoration: 'none',
    display: 'flex',
    alignItems: 'center',
    minHeight: 44,
  });

  return (
    <AppBar position="static" component="header">
      <Toolbar disableGutters variant="dense" sx={{ minHeight: 48, px: 2, gap: 1 }}>
        {/* The navigation has nothing for anyone but an admin */}
        {onMenuClick && collapsed && isAdmin && (
          <IconButton
            color="inherit"
            edge="start"
            aria-label={t('openMenu')}
            aria-expanded={navOpen}
            onClick={onMenuClick}
            sx={{ width: 44, height: 44 }}
          >
            <MenuIcon />
          </IconButton>
        )}
        {isAdmin ? (
          <Box component={Link} to="/" sx={wordmarkSx}>
            {wordmark}
          </Box>
        ) : (
          <Box component="span" sx={wordmarkSx}>
            {wordmark}
          </Box>
        )}
        <Box sx={{ flex: 1 }} />
        <UserMenu />
      </Toolbar>
    </AppBar>
  );
}
