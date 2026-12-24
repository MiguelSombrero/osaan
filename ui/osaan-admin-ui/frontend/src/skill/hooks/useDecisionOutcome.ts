import { useTranslation } from 'react-i18next';
import type { ApiError } from '@/api/errors';
import { useSkillNotice } from '../components/SkillNotice';

const ALREADY_APPROVED = 'urn:osaan:problem:skill-already-approved';

/** Whether another admin decided on the skill first. */
export const decidedByAnother = (error: ApiError) =>
  error.status === 404 || error.problem.type === ALREADY_APPROVED;

/** Says on the page how a decision on a skill went. */
export function useDecisionOutcome() {
  const { t } = useTranslation();
  const { show } = useSkillNotice();

  return {
    decided: (message: string) => show({ kind: 'success', message }),
    failed: (error: ApiError, name: string, decision: 'approve' | 'reject') => {
      if (decidedByAnother(error)) {
        const key = error.status === 404 ? 'alreadyRejected' : 'alreadyApproved';
        show({ kind: 'warning', message: t(`suggested.${key}`, { name }) });
      } else {
        show({ kind: 'error', error, context: t(`suggested.${decision}Failed`, { name }) });
      }
    },
  };
}
