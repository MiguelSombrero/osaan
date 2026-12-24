import { Stack } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/PageHeader';
import { SkillNotice, SkillNoticeProvider } from '../skill/components/SkillNotice';
import { WaitingSkillList } from '../skill/components/WaitingSkillList';

export default function SuggestedSkillsPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('suggestedSkills')} description={t('suggestedSkillsDescription')} />
      <SkillNoticeProvider>
        <Stack spacing={2}>
          {/* Above the list: it stays when the decided skill, or the whole list, is gone */}
          <SkillNotice />
          <WaitingSkillList />
        </Stack>
      </SkillNoticeProvider>
    </>
  );
}
