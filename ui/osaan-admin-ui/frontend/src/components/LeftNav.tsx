import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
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
import { useNavCollapsed } from '@/hooks/useNavCollapsed';

const drawerWidth = 260;

const navItemSx: SxProps<Theme> = {
  mx: 1,
  borderRadius: 1,
  mb: 0.5,
};

interface LeftNavProps {
  /** Whether the collapsed navigation is open: the drawer on a screen too narrow for a permanent one */
  open?: boolean;
  onClose?: () => void;
}

export default function LeftNav({ open = false, onClose }: LeftNavProps) {
  const collapsed = useNavCollapsed();
  const location = useLocation();
  const { t } = useTranslation();
  const isAdmin = useIsAdmin();

  const isSelected = (path: string) => location.pathname.startsWith(path);

  return (
    <Drawer
      variant={collapsed ? 'temporary' : 'permanent'}
      anchor="left"
      open={collapsed ? open : undefined}
      onClose={onClose}
      sx={{
        width: collapsed ? undefined : drawerWidth,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: drawerWidth,
          boxSizing: 'border-box',
          backgroundColor: 'background.paper',
          borderRight: '1px solid',
          borderColor: 'divider',
        },
      }}
    >
      <Toolbar>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, color: 'secondary.main', py: 1 }}>
          <AdminPanelSettingsIcon fontSize="large" />
          <Typography variant="h6" noWrap component="span" sx={{ fontWeight: 600 }}>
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
                  onClick={onClose}
                  sx={navItemSx}
                >
                  <ListItemIcon sx={{ minWidth: 40, color: 'secondary.main' }}>
                    <SchoolIcon />
                  </ListItemIcon>
                  <ListItemText
                    primary={t('skills')}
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
