import DeleteIcon from '@mui/icons-material/Delete';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Typography,
} from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSkillSearchParams } from '../hooks/useSkillSearchParams';
import { useSkillNotice } from './SkillNotice';
import { SkillPagination } from './SkillPagination';
import { useDeleteSkill } from '@/api/generated/admin-skills/admin-skills';
import { getGetSkillsQueryKey, useGetSkills } from '@/api/generated/skills/skills';
import { ApiErrorAlert } from '@/components/ApiErrorAlert';
import { Loading } from '@/components/Loading';
import type { SkillDto } from '@/api/generated/skills/skills.schemas';

export const SkillList: React.FC = () => {
  const { t } = useTranslation();
  const { order, toggleSort, searchPending, page, size, updatePage, updateSize, params } =
    useSkillSearchParams();

  // Not while a search is being typed: the page is already reset, the term not yet. The rows
  // shown stay until the next ones arrive.
  const { data, isPending, isPlaceholderData, error } = useGetSkills(params, {
    query: { enabled: !searchPending, placeholderData: keepPreviousData },
  });
  const queryClient = useQueryClient();
  const { show, clear } = useSkillNotice();
  const remove = useDeleteSkill({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSkillsQueryKey() }),
    },
  });

  // The skill whose delete the admin is asked to confirm. It stays set while the dialog fades
  // out, so the dialog keeps its text.
  const [skillToDelete, setSkillToDelete] = useState<SkillDto | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // The deleted row's button had the focus, and is gone: the focus goes to the list's first control,
  // the next one for a keyboard user, which a phone's keyboard does not follow. The list may not be
  // in the page yet (the last page of it is being left).
  const sortButton = useRef<HTMLElement>(null);
  const focusList = useRef(false);
  // After every render: the notice shown by a delete's success renders this list again
  useEffect(() => {
    if (focusList.current && sortButton.current) {
      sortButton.current.focus();
      focusList.current = false;
    }
  });

  const skills = data?.skills ?? [];
  const totalElements = data?.totalElements ?? 0;
  const lastPage = Math.max(Math.ceil(totalElements / size) - 1, 0);

  // A page past the end (deleting the last skill of the last page, or a stale ?page=) has no
  // rows but the list is not empty: move to the last page that has skills
  const noRows = skills.length === 0 && totalElements > 0;
  const pastTheEnd = !isPlaceholderData && noRows && page > lastPage;
  useEffect(() => {
    if (pastTheEnd) updatePage(lastPage, { replace: true });
    // updatePage is a new function on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastTheEnd, lastPage]);

  const confirmDelete = () => {
    if (!skillToDelete || remove.isPending) return;
    const { id, name } = skillToDelete;
    clear();
    remove.mutate(
      { skillId: id! },
      {
        onSuccess: () => {
          show({ kind: 'success', message: t('skillDeleted', { name }) });
          focusList.current = true;
        },
        onError: error => show({ kind: 'error', error, context: t('skillDeleteFailed', { name }) }),
        onSettled: () => setConfirmOpen(false),
      }
    );
  };

  // Past the end also while the last page loads: there are no rows to keep
  if (isPending || pastTheEnd || (isPlaceholderData && noRows)) return <Loading />;

  if (error) {
    return <ApiErrorAlert error={error} />;
  }

  if (totalElements === 0 && !params.query && !isPlaceholderData) {
    return <div>{t('noSkills')}</div>;
  }

  return (
    <>
      <Paper sx={{ overflow: 'hidden' }}>
        {/* A table that does not fit scrolls in its own area, the pagination below it stays put */}
        <TableContainer>
          <Table aria-busy={isPlaceholderData} aria-label={t('skills')}>
            <TableHead>
              <TableRow>
                <TableCell sortDirection={order}>
                  <TableSortLabel
                    active
                    direction={order}
                    onClick={toggleSort}
                    ref={sortButton}
                    sx={{ minHeight: 44 }}
                  >
                    {t('skillName')}
                  </TableSortLabel>
                </TableCell>
                {/* Relative: the hidden text stays inside the table's own scrolling area */}
                <TableCell align="right" sx={{ position: 'relative' }}>
                  <Box component="span" sx={visuallyHidden}>
                    {t('actions')}
                  </Box>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody sx={{ opacity: isPlaceholderData ? 0.7 : 1 }}>
              {skills.map(s => (
                <TableRow key={s.id} hover>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Box
                        aria-hidden="true"
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          bgcolor: 'primary.main',
                          display: 'inline-block',
                        }}
                      />
                      <Typography
                        variant="body1"
                        sx={{
                          fontWeight: 500,
                          color: 'text.primary',
                        }}
                      >
                        {s.name}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      onClick={() => {
                        setSkillToDelete(s);
                        setConfirmOpen(true);
                      }}
                      color="default"
                      sx={{ width: 44, height: 44 }}
                      aria-label={t('deleteNamed', { name: s.name })}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
              {skills.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} align="center">
                    {t('noMatch')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <SkillPagination
          total={totalElements}
          // The count shown may be the previous search's, with fewer pages
          page={Math.min(page, lastPage)}
          size={size}
          onPageChange={updatePage}
          onSizeChange={updateSize}
        />
      </Paper>
      <Dialog
        open={confirmOpen}
        onClose={() => !remove.isPending && setConfirmOpen(false)}
        aria-labelledby="delete-skill-title"
      >
        <DialogTitle id="delete-skill-title">{t('deleteSkill.title')}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {t('deleteSkill.message', { name: skillToDelete?.name })}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          {/* The safe choice has the focus when the dialog opens */}
          <Button
            variant="outlined"
            color="secondary"
            autoFocus
            onClick={() => setConfirmOpen(false)}
            disabled={remove.isPending}
          >
            {t('cancel')}
          </Button>
          <Button
            variant="contained"
            onClick={confirmDelete}
            color="error"
            disabled={remove.isPending}
          >
            {t('deleteSkill.confirm', { name: skillToDelete?.name })}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

// A column header only a screen reader needs
const visuallyHidden = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  p: 0,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  border: 0,
  whiteSpace: 'nowrap',
} as const;
