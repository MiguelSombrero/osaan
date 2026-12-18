import { Box, Typography } from '@mui/material';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  /** The page's one h1 */
  title: string;
  description?: string;
  /** The page's main action, beside the title; it wraps below a long one and fills a phone's width */
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '16px 24px',
        mb: 3,
      }}
    >
      <Box sx={{ minWidth: 0, flex: '1 1 20rem' }}>
        <Typography variant="h1">{title}</Typography>
        {description && (
          <Typography variant="subtitle1" component="p" sx={{ mt: 0.75, maxWidth: '60ch' }}>
            {description}
          </Typography>
        )}
      </Box>
      {action && (
        <Box
          sx={{
            width: { xs: '100%', md: 'auto' },
            '& .MuiButton-root': { width: { xs: '100%', md: 'auto' } },
          }}
        >
          {action}
        </Box>
      )}
    </Box>
  );
}
