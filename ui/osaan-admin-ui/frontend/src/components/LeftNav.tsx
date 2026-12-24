import CloseIcon from '@mui/icons-material/Close';
import PlaylistAddCheckIcon from '@mui/icons-material/PlaylistAddCheck';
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
import { useWaitingSkills } from '@/skill/hooks/useSkills';

const navWidth = 280;
const drawerWidth = 280;
const onlyRead = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const;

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
  // One skill is enough to learn how many there are
  const waiting = useWaitingSkills(0, 1, isAdmin).data?.totalElements ?? 0;

  // No landmark at all for anyone else: there is nothing to navigate to
  if (!isAdmin) return null;

  const isSelected = (path: string) => location.pathname.startsWith(path);

  const entries = [
    { path: '/skills', label: t('skills'), icon: <SchoolIcon />, count: 0 },
    {
      path: '/suggested-skills',
      label: t('suggestedSkills'),
      icon: <PlaylistAddCheckIcon />,
      count: waiting,
    },
  ];

  const links = (
    <Box component="nav" aria-label={t('mainNavigation')} sx={{ p: 1 }}>
      <List disablePadding>
        {entries.map(({ path, label, icon, count }) => (
          <ListItem key={path} disablePadding>
            <ListItemButton
              component={Link}
              to={path}
              aria-current={isSelected(path) ? 'page' : undefined}
              selected={isSelected(path)}
              onClick={onClose}
              sx={{ minHeight: 44, borderRadius: 1.25, gap: 1.25 }}
            >
              <ListItemIcon sx={{ minWidth: 0, color: 'inherit' }}>{icon}</ListItemIcon>
              <ListItemText
                primary={label}
                slotProps={{ primary: { sx: { fontWeight: 500, overflowWrap: 'anywhere' } } }}
              />
              {/* Read as part of the link's name, "… 3 odottaa", which contains what it shows */}
              {count > 0 && (
                <Box
                  component="span"
                  sx={{
                    minWidth: 24,
                    px: 0.75,
                    borderRadius: 999,
                    typography: 'caption',
                    lineHeight: '24px',
                    textAlign: 'center',
                    bgcolor: 'accent.main',
                    color: 'accent.contrastText',
                  }}
                >
                  {count}
                  <Box component="span" sx={onlyRead}>
                    {' '}
                    {t('suggested.waiting')}
                  </Box>
                </Box>
              )}
            </ListItemButton>
          </ListItem>
        ))}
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
