import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { Box, Button, Select, Typography, type ButtonProps } from '@mui/material';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { PAGE_SIZES } from '../hooks/useSkillSearchParams';

interface SkillPaginationProps {
  /** Zero-based */
  page: number;
  size: number;
  total: number;
  onPageChange: (page: number) => void;
  onSizeChange: (size: number) => void;
}

/**
 * Named Edellinen and Seuraava buttons around "Sivu 2 / 6". An unavailable button is greyed, not
 * hidden, and `aria-disabled` rather than `disabled`: pressing Seuraava on the way to the last
 * page must not drop the focus the key press is on.
 */
export function SkillPagination({
  page,
  size,
  total,
  onPageChange,
  onSizeChange,
}: SkillPaginationProps) {
  const { t } = useTranslation();
  const selectId = useId();
  const pages = Math.max(Math.ceil(total / size), 1);
  const from = total === 0 ? 0 : page * size + 1;
  const to = Math.min((page + 1) * size, total);
  const range = { from, to, total };

  const step = (target: number, available: boolean): Partial<ButtonProps> => ({
    'aria-disabled': !available,
    onClick: () => available && onPageChange(target),
    sx: {
      minHeight: 44,
      flex: 'none',
      whiteSpace: 'nowrap',
      '&[aria-disabled=true]': {
        backgroundColor: 'action.disabledBackground',
        color: 'text.disabled',
        borderColor: 'action.disabledBackground',
        cursor: 'not-allowed',
      },
    },
  });

  return (
    <Box
      sx={{
        position: 'relative',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px 24px',
        px: { xs: 2, md: 3 },
        py: 1.75,
        borderTop: 1,
        borderColor: 'divider',
        color: 'text.secondary',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: { xs: 'space-between', md: 'flex-start' },
          gap: 2.5,
          width: { xs: '100%', md: 'auto' },
        }}
      >
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
          <Typography component="label" htmlFor={selectId} variant="body2" color="inherit">
            {t('pagination.rowsPerPage')}
          </Typography>
          {/* Native: a phone's own picker, and the arrow keys change it. The theme rings an outlined field */}
          <Select
            native
            value={size}
            onChange={event => onSizeChange(Number(event.target.value))}
            inputProps={{ id: selectId }}
            sx={{ minWidth: '4.5rem', '& .MuiInputBase-input': { py: '11px' } }}
          >
            {PAGE_SIZES.map(option => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </Box>
        {/* The visible range repeats what the announcement says */}
        <Typography
          variant="body2"
          color="inherit"
          aria-hidden="true"
          sx={{ whiteSpace: 'nowrap' }}
        >
          {t('pagination.range', range)}
        </Typography>
        <Box
          aria-live="polite"
          sx={{
            position: 'absolute',
            width: '1px',
            height: '1px',
            overflow: 'hidden',
            clipPath: 'inset(50%)',
            whiteSpace: 'nowrap',
          }}
        >
          {t('pagination.showing', range)}
        </Box>
      </Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: { xs: 'space-between', md: 'flex-start' },
          gap: 1.5,
          width: { xs: '100%', md: 'auto' },
        }}
      >
        <Button
          variant="outlined"
          color="secondary"
          startIcon={<ChevronLeftIcon />}
          {...step(page - 1, page > 0)}
        >
          {t('pagination.previous')}
        </Button>
        <Typography
          variant="body2"
          color="text.primary"
          sx={{ minWidth: { md: '6.5rem' }, textAlign: 'center', whiteSpace: 'nowrap' }}
        >
          {t('pagination.page', { page: page + 1, pages })}
        </Typography>
        <Button
          variant="outlined"
          color="secondary"
          endIcon={<ChevronRightIcon />}
          {...step(page + 1, page + 1 < pages)}
        >
          {t('pagination.next')}
        </Button>
      </Box>
    </Box>
  );
}
