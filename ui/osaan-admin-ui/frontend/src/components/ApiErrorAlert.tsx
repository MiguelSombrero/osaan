import { Alert, AlertTitle } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/errors';
import type { AlertSeverity } from '../types';

interface ApiErrorAlertProps {
  error: ApiError | null;
  /** For a status that means something particular to the call that failed */
  messageKey?: string;
  /** What was being done, as the title, when the message alone would not say */
  context?: string;
  onClose?: () => void;
}

function getErrorMessageKey(error: ApiError): string {
  const type = error.problem.type;

  if (type?.includes('service-unavailable')) return 'error.serviceUnavailable';
  if (type?.includes('unauthorized')) return 'error.unauthorized';
  if (type?.includes('not-found')) return 'error.notFound';
  if (type?.includes('validation-error')) return 'error.validation';

  if (error.status === 0) return 'error.networkError';
  if (error.isServerError) return 'error.serverError';

  return 'error.generic';
}

export function ApiErrorAlert({ error, messageKey, context, onClose }: ApiErrorAlertProps) {
  const { t } = useTranslation();

  if (!error) return null;

  const severity: AlertSeverity = error.isServerError ? 'error' : 'warning';

  return (
    <Alert severity={severity} onClose={onClose} sx={{ mb: 2 }}>
      {context ? (
        <>
          <AlertTitle>{context}</AlertTitle>
          {t(messageKey ?? getErrorMessageKey(error))}
        </>
      ) : (
        <AlertTitle>{t(messageKey ?? getErrorMessageKey(error))}</AlertTitle>
      )}
    </Alert>
  );
}
