import { Box, Paper, Stack } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/PageHeader';
import SkillForm from '../skill/components/SkillForm';
import { SkillList } from '../skill/components/SkillList';

export default function SkillsPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('skills')} description={t('skillsDescription')} />
      <Stack spacing={3}>
        <Paper sx={{ p: { xs: 2.5, md: 3 } }}>
          <SkillForm />
        </Paper>

        <Box>
          <SkillList />
        </Box>
      </Stack>
    </>
  );
}
