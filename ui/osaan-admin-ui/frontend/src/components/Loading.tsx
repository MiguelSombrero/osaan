import { Box, CircularProgress, Typography } from '@mui/material';

interface LoadingProps {
  message?: string;
  size?: number;
}

export function Loading({ message, size = 40 }: LoadingProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        py: 4,
      }}
    >
      <CircularProgress size={size} />
      {message && (
        <Typography
          variant="body2"
          sx={{
            color: 'text.secondary',
          }}
        >
          {message}
        </Typography>
      )}
    </Box>
  );
}
