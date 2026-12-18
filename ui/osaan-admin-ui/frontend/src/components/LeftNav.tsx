import CloseIcon from '@mui/icons-material/Close';
import SchoolIcon from '@mui/icons-material/School';
import {
  Box,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useIsAdmin } from '@/hooks/useAuth';
import { useNavCollapsed } from '@/hooks/useNavCollapsed';

const navWidth = 200;
const drawerWidth = 280;

interface LeftNavProps {
  /** Whether the collapsed navigation is open: the drawer on a screen too narrow for it beside the page */
  open?: boolean;
  onClose?: () => void;
}

export default function LeftNav({ open = false, onClose }: LeftNavProps) {
  const collapsed = useNavCollapsed();
  const location = useLocation();
  const { t } = useTranslation();
  const isAdmin = useIsAdmin();

  // No landmark at all for anyone else: there is nothing to navigate to
  if (!isAdmin) return null;

  const isSelected = (path: string) => location.pathname.startsWith(path);

  const links = (
    <Box component="nav" aria-label={t('mainNavigation')} sx={{ p: 1 }}>
      <List disablePadding>
        <ListItem disablePadding>
          <ListItemButton
            component={Link}
            to="/skills"
            aria-current={isSelected('/skills') ? 'page' : undefined}
            selected={isSelected('/skills')}
            onClick={onClose}
            sx={{ minHeight: 44, borderRadius: 1.25, gap: 1.25 }}
          >
            <ListItemIcon sx={{ minWidth: 0, color: 'inherit' }}>
              <SchoolIcon />
            </ListItemIcon>
            <ListItemText
              primary={t('skills')}
              slotProps={{ primary: { sx: { fontWeight: 500 } } }}
            />
          </ListItemButton>
        </ListItem>
      </List>
    </Box>
  );

  if (collapsed) {
    return (
      <Drawer
        variant="temporary"
        anchor="left"
        open={open}
        onClose={onClose}
        slotProps={{ paper: { sx: { width: drawerWidth, maxWidth: '100%' } } }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 0.5 }}>
          <IconButton aria-label={t('closeMenu')} onClick={onClose} sx={{ width: 44, height: 44 }}>
            <CloseIcon />
          </IconButton>
        </Box>
        {links}
      </Drawer>
    );
  }

  return (
    <Box
      sx={{
        flex: 'none',
        width: navWidth,
        bgcolor: 'background.paper',
        borderRight: 1,
        borderColor: 'divider',
      }}
    >
      {links}
    </Box>
  );
}
