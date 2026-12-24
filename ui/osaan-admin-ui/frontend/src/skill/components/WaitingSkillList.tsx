import CheckIcon from '@mui/icons-material/Check';
import { Box, Button, Paper, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WaitingSkillDto } from '@/api/generated/admin-skills/admin-skills.schemas';
import { ApiErrorAlert } from '@/components/ApiErrorAlert';
import { Loading } from '@/components/Loading';
import { useSkillSearchParams } from '../hooks/useSkillSearchParams';
import { useApproveSkill, useRejectSkill, useWaitingSkills } from '../hooks/useSkills';
import { decidedByAnother, useDecisionOutcome } from '../hooks/useDecisionOutcome';
import { EditSkillDialog } from './EditSkillDialog';
import { RejectSkillDialog } from './RejectSkillDialog';
import { useSkillNotice } from './SkillNotice';
import { SkillPagination } from './SkillPagination';

/** The skills waiting for a decision, with the decisions on each. */
export function WaitingSkillList() {
  const { t, i18n } = useTranslation();
  const { page, size, updatePage, updateSize } = useSkillSearchParams();
  const { data, error, isPending, isPlaceholderData } = useWaitingSkills(page, size);
  const { clear } = useSkillNotice();
  const approve = useApproveSkill();
  const reject = useRejectSkill();
  const { decided, failed } = useDecisionOutcome();

  // The skill a dialog is about. It stays set while the dialog fades out, so it keeps its text.
  const [selected, setSelected] = useState<WaitingSkillDto | null>(null);
  const [dialog, setDialog] = useState<'edit' | 'reject' | null>(null);

  const skills = useMemo(() => data?.skills ?? [], [data]);
  const totalElements = data?.totalElements ?? 0;
  const lastPage = Math.max(Math.ceil(totalElements / size) - 1, 0);
  const noRows = skills.length === 0 && totalElements > 0;
  const pastTheEnd = !isPlaceholderData && noRows && page > lastPage;
  useEffect(() => {
    if (pastTheEnd) updatePage(lastPage, { replace: true });
    // updatePage is a new function on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastTheEnd, lastPage]);

  // A decided skill's row takes the focus with it. It goes to the skill that took its place, or
  // the one before: the row and not its Hyväksy button, so that a second Enter decides nothing.
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const empty = useRef<HTMLDivElement>(null);
  const [focusAfter, setFocusAfter] = useState<{ id: string; index: number } | null>(null);
  useEffect(() => {
    if (!focusAfter || isPlaceholderData || skills.some(s => s.id === focusAfter.id)) return;
    const target =
      totalElements === 0
        ? empty.current
        : rows.current[Math.min(focusAfter.index, skills.length - 1)];
    // None yet while the list moves back a page
    if (target) {
      target.focus();
      setFocusAfter(null);
    }
  }, [focusAfter, isPlaceholderData, skills, totalElements]);

  // An outcome from a dialog waits until the dialog has gone: until then the page behind it is
  // hidden from screen readers, and what is put into its status area is not announced
  const afterDialog = useRef<(() => void) | null>(null);
  const announce = (inDialog: boolean, say: () => void) => {
    if (inDialog) afterDialog.current = say;
    else say();
  };
  const dialogGone = () => {
    afterDialog.current?.();
    afterDialog.current = null;
  };

  const leave = (skill: WaitingSkillDto) => {
    setDialog(null);
    // The page's only skill: the one before it is the last of the previous page
    const index = skills.length === 1 ? size - 1 : skills.findIndex(s => s.id === skill.id);
    setFocusAfter({ id: skill.id!, index });
  };

  const approveSkill = (skill: WaitingSkillDto, name?: string) => {
    if (approve.isPending) return;
    clear();
    approve.mutate(
      { skillId: skill.id!, data: name === undefined ? {} : { name } },
      {
        onSuccess: approved => {
          announce(name !== undefined, () =>
            decided(t('suggested.approved', { name: approved.name }))
          );
          leave(skill);
        },
        onError: error => {
          // The dialog stays for a name to correct or a request to repeat
          if (!decidedByAnother(error)) {
            if (name === undefined) failed(error, skill.name, 'approve');
            return;
          }
          announce(name !== undefined, () => failed(error, skill.name, 'approve'));
          leave(skill);
        },
      }
    );
  };

  const rejectSkill = (skill: WaitingSkillDto) => {
    if (reject.isPending) return;
    clear();
    reject.mutate(
      { skillId: skill.id! },
      {
        onSuccess: () => {
          announce(true, () => decided(t('suggested.rejected', { name: skill.name })));
          leave(skill);
        },
        onError: error => {
          if (!decidedByAnother(error)) return;
          announce(true, () => failed(error, skill.name, 'reject'));
          leave(skill);
        },
      }
    );
  };

  const open = (kind: 'edit' | 'reject', skill: WaitingSkillDto) => {
    clear();
    approve.reset();
    reject.reset();
    setSelected(skill);
    setDialog(kind);
  };

  if (isPending || pastTheEnd || (isPlaceholderData && noRows)) return <Loading />;
  if (error) return <ApiErrorAlert error={error} />;

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short' });

  return (
    <>
      {totalElements === 0 ? (
        <Paper ref={empty} tabIndex={-1} sx={{ p: 4, textAlign: 'center' }}>
          {t('suggested.empty')}
        </Paper>
      ) : (
        // The columns follow the card's width in rem: enlarged text stacks them as a phone does
        <Paper sx={{ overflow: 'hidden', containerType: 'inline-size' }}>
          {/* The column names are a sighted reader's: each entry says what its parts are */}
          <Box
            aria-hidden="true"
            sx={{
              ...columns,
              display: 'none',
              [wide]: { display: 'grid', py: 2, ...wideColumns },
              bgcolor: 'secondary.light',
              color: 'secondary.main',
              typography: 'subtitle2',
            }}
          >
            <span>{t('skillName')}</span>
            <span>{t('suggested.added')}</span>
            <Box component="span" sx={{ textAlign: 'right' }}>
              {t('suggested.decision')}
            </Box>
          </Box>
          <Box
            component="ul"
            aria-label={t('suggestedSkills')}
            aria-busy={isPlaceholderData}
            sx={{ listStyle: 'none', m: 0, p: 0, opacity: isPlaceholderData ? 0.7 : 1 }}
          >
            {skills.map((skill, index) => (
              <Box
                component="li"
                key={skill.id}
                ref={(element: HTMLLIElement | null) => {
                  rows.current[index] = element;
                }}
                tabIndex={-1}
                aria-label={skill.name}
                sx={{
                  ...columns,
                  minHeight: 56,
                  py: 1.5,
                  [wide]: { py: 0.75, ...wideColumns },
                  borderBottom: 1,
                  borderColor: 'divider',
                  // Inside the card, which clips an outer ring
                  '&:focus-visible': { outlineOffset: '-2px !important' },
                }}
              >
                <Typography sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                  {skill.name}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
                >
                  {/* Missing from a service that is not yet rolled out */}
                  {skill.addedAt && (
                    <>
                      <Box component="span" sx={{ [wide]: { display: 'none' } }}>
                        {t('suggested.added')}{' '}
                      </Box>
                      {date.format(new Date(skill.addedAt))}
                    </>
                  )}
                </Typography>
                <Box
                  sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 1,
                    justifyContent: 'flex-start',
                    [wide]: { justifyContent: 'flex-end' },
                  }}
                >
                  <Button
                    variant="outlined"
                    color="secondary"
                    startIcon={<CheckIcon />}
                    aria-label={t('suggested.approveNamed', { name: skill.name })}
                    onClick={() => approveSkill(skill)}
                    sx={{ minHeight: 44 }}
                  >
                    {t('suggested.approve')}
                  </Button>
                  <Button
                    aria-label={t('suggested.editNamed', { name: skill.name })}
                    onClick={() => open('edit', skill)}
                    sx={{ minHeight: 44, px: 1.5 }}
                  >
                    {t('suggested.edit')}
                  </Button>
                  <Button
                    color="error"
                    aria-label={t('suggested.rejectNamed', { name: skill.name })}
                    onClick={() => open('reject', skill)}
                    sx={{ minHeight: 44, px: 1.5 }}
                  >
                    {t('suggested.reject')}
                  </Button>
                </Box>
              </Box>
            ))}
          </Box>
          <SkillPagination
            total={totalElements}
            page={Math.min(page, lastPage)}
            size={size}
            onPageChange={updatePage}
            onSizeChange={updateSize}
          />
        </Paper>
      )}
      <EditSkillDialog
        open={dialog === 'edit'}
        skill={selected}
        pending={approve.isPending}
        error={approve.error}
        onClose={() => setDialog(null)}
        onApprove={name => selected && approveSkill(selected, name)}
        onChange={approve.reset}
        onExited={dialogGone}
      />
      <RejectSkillDialog
        open={dialog === 'reject'}
        skill={selected}
        pending={reject.isPending}
        error={reject.error}
        onClose={() => setDialog(null)}
        onReject={() => selected && rejectSkill(selected)}
        onExited={dialogGone}
      />
    </>
  );
}

const wide = '@container (min-width: 44rem)';

const columns = {
  display: 'grid',
  alignItems: 'center',
  gap: 0.75,
  gridTemplateColumns: 'minmax(0, 1fr)',
  px: { xs: 2, md: 3 },
} as const;

const wideColumns = { gap: 2, gridTemplateColumns: 'minmax(0, 1fr) 7rem 22rem' } as const;
