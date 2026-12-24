'use client';

import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/fetcher';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useAddSkill, useFindSkill } from '@/hooks/use-skills';
import { apiErrorMessage } from '@/lib/api-error-message';
import { isSkill, type Skill } from '@/types/api';

export interface AddedSkill {
  skill: Skill;
  /** `existing`: someone else added the name first, or an admin added a name that waits */
  outcome: 'added' | 'existing';
}

const WAITING_LIMIT = 'urn:osaan:problem:skill-waiting-limit';

interface AddSkillOfferProps {
  name: string;
  onAdded: (skill: Skill, outcome: AddedSkill['outcome']) => void;
}

function AddSkillOffer({ name, onAdded }: AddSkillOfferProps) {
  const { t } = useTranslation();
  const addSkill = useAddSkill();
  const findSkill = useFindSkill();
  const [failure, setFailure] = useState<string | null>(null);
  // A ref: the mutation's pending state renders too late to stop a second quick click
  const adding = useRef(false);
  const [busy, setBusy] = useState(false);

  const explain = (error: unknown) => {
    if (!(error instanceof ApiError)) return apiErrorMessage(error, t);
    if (error.status === 400) return t('skillNameInvalid');
    const { type } = (error.data ?? {}) as { type?: string };
    return type === WAITING_LIMIT ? t('skillWaitingLimit') : apiErrorMessage(error, t);
  };

  const add = async () => {
    if (adding.current) return;
    adding.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const skill = await addSkill.mutateAsync({ data: { name } });
      if (isSkill(skill)) onAdded(skill, 'added');
    } catch (error) {
      // Any other 409 means that the name is taken: the user gets that skill
      const taken =
        error instanceof ApiError && error.status === 409 &&
        (error.data as { type?: string } | undefined)?.type !== WAITING_LIMIT;
      const existing = taken ? await findSkill(name).catch(() => undefined) : undefined;
      if (existing && isSkill(existing)) onAdded(existing, 'existing');
      else setFailure(explain(error));
    } finally {
      adding.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <p className="text-sm text-foreground font-sans wrap-anywhere">{t('noSkillNamed', { name })}</p>
      <p className="mt-0.5 text-sm text-muted font-sans">{t('addSkillReviewHint')}</p>
      <Button
        variant="secondary"
        size="lg"
        onClick={add}
        // Not `disabled`, which would drop keyboard focus while the skill is added
        aria-disabled={busy}
        className="mt-4 h-auto min-h-11 max-w-full py-2 whitespace-normal wrap-anywhere"
      >
        {busy && <Spinner size="sm" />}
        {t('addSkillNamed', { name })}
      </Button>
      {failure && (
        <p role="alert" className="mt-3 text-sm text-error font-sans">{failure}</p>
      )}
    </div>
  );
}

export { AddSkillOffer };
