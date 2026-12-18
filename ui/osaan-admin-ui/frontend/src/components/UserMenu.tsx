import CheckIcon from '@mui/icons-material/Check';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LanguageIcon from '@mui/icons-material/Language';
import LogoutIcon from '@mui/icons-material/Logout';
import LoginIcon from '@mui/icons-material/Login';
import {
  Box,
  Button,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Typography,
} from '@mui/material';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { login, logout, useAuth } from '@/hooks/useAuth';

const LANGUAGES = ['fi', 'en'] as const;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('');

/**
 * The top bar's one menu: who is signed in, the language and sign-in or sign-out. Until /api/user
 * has answered, and while it answers an error (a 503 keeps the session), nothing is known about
 * the user, so the menu offers the language alone.
 */
export default function UserMenu() {
  const { data } = useAuth();
  const { t, i18n } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuId = useId();

  const signedIn = !!data?.authenticated;
  const name = signedIn ? data.user?.name : undefined;
  // Local development runs with sign-in off: there is no one to sign in or out
  const authOffered = !!data && !data.authDisabled;
  const current = i18n.language?.startsWith('en') ? 'en' : 'fi';
  const close = () => setAnchor(null);

  return (
    <>
      <Button
        color="inherit"
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-controls={anchor ? menuId : undefined}
        // The visible name comes first in the label, so that saying what is shown finds the button
        aria-label={name ? `${t('userMenu')}: ${name}` : t('changeLanguage')}
        onClick={event => setAnchor(event.currentTarget)}
        sx={{ minHeight: 44, gap: 1, p: name ? '4px 10px 4px 4px' : '4px 10px' }}
      >
        {name ? (
          <Box
            aria-hidden="true"
            // Drawn, not text: the button's name would otherwise have to start with the initials
            // to contain what is visible (WCAG 2.5.3)
            data-initials={initials(name)}
            sx={{
              width: 32,
              height: 32,
              flex: 'none',
              display: 'grid',
              placeItems: 'center',
              borderRadius: '50%',
              bgcolor: 'accent.main',
              color: 'accent.contrastText',
              fontSize: '0.75rem',
              fontWeight: 700,
              '&::before': { content: 'attr(data-initials)' },
            }}
          />
        ) : (
          <LanguageIcon aria-hidden="true" />
        )}
        {name && (
          <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>
            {name}
          </Box>
        )}
        <ExpandMoreIcon fontSize="small" aria-hidden="true" />
      </Button>
      <Menu
        id={menuId}
        anchorEl={anchor}
        open={!!anchor}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 280, maxWidth: 'calc(100% - 16px)', mt: 0.5 } } }}
      >
        {name && (
          <Box component="li" role="presentation" sx={{ px: 2, py: 1 }}>
            <Typography sx={{ fontWeight: 500 }}>{name}</Typography>
          </Box>
        )}
        <ListSubheader
          disableSticky
          role="presentation"
          sx={{ display: 'flex', alignItems: 'center', gap: 1, lineHeight: '2rem' }}
        >
          <LanguageIcon fontSize="inherit" aria-hidden="true" />
          {t('language')}
        </ListSubheader>
        {LANGUAGES.map(language => (
          <MenuItem
            key={language}
            role="menuitemradio"
            aria-checked={current === language}
            selected={current === language}
            lang={language}
            sx={{ minHeight: 44 }}
            onClick={() => {
              i18n.changeLanguage(language);
              close();
            }}
          >
            <ListItemText>{t(language)}</ListItemText>
            {current === language && <CheckIcon fontSize="small" aria-hidden="true" />}
          </MenuItem>
        ))}
        {authOffered && (
          <MenuItem
            component="li"
            divider={false}
            sx={{ minHeight: 44, mt: 0.5, borderTop: 1, borderColor: 'divider' }}
            onClick={signedIn ? logout : login}
          >
            <ListItemIcon>{signedIn ? <LogoutIcon /> : <LoginIcon />}</ListItemIcon>
            <ListItemText>{signedIn ? t('logout') : t('login')}</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
