import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import PowerOffIcon from '@mui/icons-material/PowerOffOutlined';
import SearchIcon from '@mui/icons-material/SearchOutlined';
import VpnKeyIcon from '@mui/icons-material/VpnKeyOutlined';
import { Box, Paper, Typography } from '@mui/material';
import { useId, type ReactNode } from 'react';

const ICONS = {
  key: VpnKeyIcon,
  alert: ErrorOutlinedIcon,
  plug: PowerOffIcon,
  search: SearchIcon,
};

interface StatusPageProps {
  icon: keyof typeof ICONS;
  /** `error` for a failure, `info` for a step on the way */
  tone?: 'error' | 'info';
  /** The page's one h1 */
  title: string;
  /** What happened and what the user can do */
  children: ReactNode;
  /** Links and buttons: a row on a wide screen, full width one under the other on a phone */
  actions: ReactNode;
}

/**
 * The page of everything that is not an ordinary page: a failed sign-in, a failure, an address with
 * nothing at it. One centred card, as in osaan-ui's StatusPage (docs/design.md).
 */
export function StatusPage({ icon, tone = 'error', title, children, actions }: StatusPageProps) {
  const headingId = useId();
  const Icon = ICONS[icon];
  const colour = tone === 'error' ? 'error' : 'secondary';

  return (
    <Paper
      component="section"
      aria-labelledby={headingId}
      sx={{
        maxWidth: '30rem',
        mx: 'auto',
        mt: { md: 5 },
        p: 4,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 1.5,
        textAlign: 'center',
      }}
    >
      <Box
        sx={{
          width: 48,
          height: 48,
          display: 'grid',
          placeItems: 'center',
          borderRadius: '50%',
          bgcolor: `${colour}.light`,
          color: `${colour}.main`,
        }}
      >
        <Icon />
      </Box>
      <Typography id={headingId} variant="h1">
        {title}
      </Typography>
      <Typography component="div" sx={{ color: 'text.secondary' }}>
        {children}
      </Typography>
      <Box
        sx={{
          mt: 1.5,
          width: '100%',
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          justifyContent: 'center',
          gap: 1.5,
        }}
      >
        {actions}
      </Box>
    </Paper>
  );
}
