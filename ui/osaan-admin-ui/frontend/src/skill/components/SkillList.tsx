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
import TablePagination from '@mui/material/TablePagination';
import { useEffect, useState } from 'react';
import { keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PAGE_SIZES, useSkillSearchParams } from '../hooks/useSkillSearchParams';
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
  const remove = useDeleteSkill({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSkillsQueryKey() }),
    },
  });

  // The skill whose delete the admin is asked to confirm. It stays set while the dialog fades
  // out, so the dialog keeps its text.
  const [skillToDelete, setSkillToDelete] = useState<SkillDto | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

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
    remove.mutate({ skillId: skillToDelete.id! }, { onSettled: () => setConfirmOpen(false) });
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
      {/* Display delete error if deletion fails */}
      {remove.error && <ApiErrorAlert error={remove.error} onClose={() => remove.reset()} />}
      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
        <Table aria-busy={isPlaceholderData}>
          <TableHead>
            <TableRow>
              <TableCell>
                <TableSortLabel active direction={order} onClick={toggleSort}>
                  {t('skillName')}
                </TableSortLabel>
              </TableCell>
              <TableCell align="right">{t('delete')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody sx={{ opacity: isPlaceholderData ? 0.5 : 1 }}>
            {skills.map(s => (
              <TableRow key={s.id} hover>
                <TableCell>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        bgcolor: 'secondary.main',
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
                    size="small"
                    aria-label={t('delete')}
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
        <TablePagination
          component="div"
          count={data?.totalElements ?? 0}
          // The count shown may be the previous search's, with fewer pages
          page={Math.min(page, lastPage)}
          onPageChange={(_, newPage) => updatePage(newPage)}
          rowsPerPage={size}
          onRowsPerPageChange={event => {
            updateSize(parseInt(event.target.value, 10));
          }}
          rowsPerPageOptions={PAGE_SIZES}
        />
      </TableContainer>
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
          <Button onClick={() => setConfirmOpen(false)} disabled={remove.isPending}>
            {t('cancel')}
          </Button>
          <Button onClick={confirmDelete} color="error" disabled={remove.isPending}>
            {t('delete')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
