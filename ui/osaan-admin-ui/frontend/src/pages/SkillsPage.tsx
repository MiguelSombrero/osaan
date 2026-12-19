import { Paper, Stack } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/PageHeader';
import SkillForm from '../skill/components/SkillForm';
import { SkillList } from '../skill/components/SkillList';
import { SkillNotice, SkillNoticeProvider } from '../skill/components/SkillNotice';

export default function SkillsPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('skills')} description={t('skillsDescription')} />
      {/* The field's card also holds the outcome of a create and of a delete */}
      <SkillNoticeProvider>
        <Stack spacing={3}>
          <Paper sx={{ p: { xs: 2, md: 3 } }}>
            <SkillForm />
            <SkillNotice />
          </Paper>
          <SkillList />
        </Stack>
      </SkillNoticeProvider>
    </>
  );
}
