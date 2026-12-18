import MenuIcon from '@mui/icons-material/Menu';
import { login, logout, useAuth, useIsAdmin } from '@/hooks/useAuth';
import { useNavCollapsed } from '@/hooks/useNavCollapsed';
import {
  AppBar,
  Box,
  Button,
  IconButton,
  Menu,
  MenuItem,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

interface TopBarProps {
  /** Opens the navigation where it is collapsed; the button shows only there */
  onMenuClick?: () => void;
}

export default function TopBar({ onMenuClick }: TopBarProps) {
  const { data } = useAuth();
  const collapsed = useNavCollapsed();
  const isAdmin = useIsAdmin();
  const { i18n } = useTranslation();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const loggedIn = !!data?.authenticated;
  const authDisabled = data?.authDisabled;

  const currentLanguage = i18n.language || 'fi';
  const currentFlag = currentLanguage.startsWith('en') ? '🇬🇧' : '🇫🇮';
  const { t } = useTranslation();

  const handleMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const changeLanguage = (lang: string) => {
    i18n.changeLanguage(lang);
    handleClose();
  };

  return (
    <AppBar position="static">
      <Toolbar>
        {/* The navigation has nothing for anyone but an admin */}
        {onMenuClick && collapsed && isAdmin && (
          <IconButton
            color="inherit"
            edge="start"
            aria-label={t('openMenu')}
            onClick={onMenuClick}
            sx={{ mr: 1 }}
          >
            <MenuIcon />
          </IconButton>
        )}
        <Typography variant="h6" component="div" sx={{ color: 'inherit' }}>
          Osaan Admin
        </Typography>
        <Box sx={{ flex: 1 }} />

        <Tooltip title={t('changeLanguage')}>
          <IconButton
            size="large"
            aria-label={t('changeLanguage')}
            aria-controls="menu-appbar"
            aria-haspopup="true"
            onClick={handleMenu}
            color="inherit"
          >
            <span aria-hidden="true" style={{ fontSize: '1.5rem' }}>
              {currentFlag}
            </span>
          </IconButton>
        </Tooltip>
        <Menu
          id="menu-appbar"
          anchorEl={anchorEl}
          anchorOrigin={{
            vertical: 'top',
            horizontal: 'right',
          }}
          keepMounted
          transformOrigin={{
            vertical: 'top',
            horizontal: 'right',
          }}
          open={Boolean(anchorEl)}
          onClose={handleClose}
        >
          <MenuItem onClick={() => changeLanguage('fi')}>
            <span aria-hidden="true" style={{ marginRight: '8px', fontSize: '1.2rem' }}>
              🇫🇮
            </span>
            {t('fi')}
          </MenuItem>
          <MenuItem onClick={() => changeLanguage('en')}>
            <span aria-hidden="true" style={{ marginRight: '8px', fontSize: '1.2rem' }}>
              🇬🇧
            </span>
            {t('en')}
          </MenuItem>
        </Menu>

        {/* No button until /api/user says who is signed in: a signed-in user never sees the sign-in
            button flash, nor one offered while the session cannot be checked */}
        {!data || authDisabled ? null : loggedIn ? (
          <Button color="inherit" onClick={logout}>
            {t('logout')}
          </Button>
        ) : (
          <Button color="inherit" onClick={login}>
            {t('login')}
          </Button>
        )}
      </Toolbar>
    </AppBar>
  );
}
