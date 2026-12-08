import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import PeopleIcon from '@mui/icons-material/People';
import SchoolIcon from '@mui/icons-material/School';
import {
  Box,
  Divider,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
} from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useIsAdmin } from '@/hooks/useAuth';

const drawerWidth = 260;

const navItemSx: SxProps<Theme> = {
  mx: 1,
  borderRadius: 1,
  mb: 0.5,
  // A ring, because the selected item's colours leave MUI's focus shading unreadable
  '&.Mui-focusVisible': {
    outline: '3px solid',
    outlineColor: 'secondary.main',
  },
  '&.Mui-selected': {
    backgroundColor: 'primary.main',
    color: 'primary.contrastText',
    // MUI's own selected-and-focused background is pale, under white text
    '&.Mui-focusVisible': {
      backgroundColor: 'primary.main',
    },
    '&:hover': {
      backgroundColor: 'primary.dark',
    },
    '& .MuiListItemIcon-root': {
      color: 'inherit',
    },
  },
};

export default function LeftNav() {
  const location = useLocation();
  const { t } = useTranslation();
  const isAdmin = useIsAdmin();

  const isSelected = (path: string) => location.pathname.startsWith(path);

  return (
    <Drawer
      variant="permanent"
      anchor="left"
      sx={{
        width: drawerWidth,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: drawerWidth,
          boxSizing: 'border-box',
          backgroundColor: 'background.paper', // Matches our parchment theme
          borderRight: '1px solid',
          borderColor: 'divider',
        },
      }}
    >
      <Toolbar>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, color: 'primary.main', py: 1 }}>
          <AdminPanelSettingsIcon fontSize="large" />
          <Typography
            variant="h6"
            noWrap
            component="span"
            sx={{ fontWeight: 700, fontFamily: 'Merriweather' }}
          >
            Osaan Admin
          </Typography>
        </Box>
      </Toolbar>
      <Divider />
      <Box component="nav">
        <List sx={{ pt: 2 }}>
          {isAdmin && (
            <>
              <ListItem disablePadding>
                <ListItemButton
                  component={Link}
                  to="/skills"
                  aria-current={isSelected('/skills') ? 'page' : undefined}
                  selected={isSelected('/skills')}
                  sx={navItemSx}
                >
                  <ListItemIcon
                    sx={{ minWidth: 40, color: isSelected('/skills') ? 'inherit' : 'primary.main' }}
                  >
                    <SchoolIcon />
                  </ListItemIcon>
                  <ListItemText
                    primary={t('skills')}
                    slotProps={{ primary: { sx: { fontWeight: 500 } } }}
                  />
                </ListItemButton>
              </ListItem>
              <ListItem disablePadding>
                <ListItemButton
                  component={Link}
                  to="/employees"
                  aria-current={isSelected('/employees') ? 'page' : undefined}
                  selected={isSelected('/employees')}
                  sx={navItemSx}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 40,
                      color: isSelected('/employees') ? 'inherit' : 'primary.main',
                    }}
                  >
                    <PeopleIcon />
                  </ListItemIcon>
                  <ListItemText
                    primary={t('employees')}
                    slotProps={{ primary: { sx: { fontWeight: 500 } } }}
                  />
                </ListItemButton>
              </ListItem>
            </>
          )}
        </List>
      </Box>
    </Drawer>
  );
}
