import { Container, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

/** What a route that does not exist, or that the user may not know exists, shows. */
export default function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <Container maxWidth="md" sx={{ py: 5, textAlign: 'center' }}>
      <Typography variant="h3" component="h1" gutterBottom>
        {t('pageNotFound.title')}
      </Typography>
      <Typography variant="subtitle1" sx={{ color: 'text.secondary' }}>
        {t('pageNotFound.text')}
      </Typography>
    </Container>
  );
}
