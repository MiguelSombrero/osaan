import type { TFunction } from 'i18next';
import { ApiError } from '@/api/fetcher';

/**
 * The text to show for a failed API call: one translated message per status, never what the server
 * sent. A request that got no answer at all (no network) is a TypeError from `fetch`.
 */
export function apiErrorMessage(error: unknown, t: TFunction): string {
  if (!(error instanceof ApiError)) {
    return error instanceof TypeError ? t('errors.network') : t('errors.generic');
  }
  if (error.status === 404 && error.data?.type === 'urn:osaan:problem:unknown-skill') {
    return t('demand.skillUnknown');
  }
  switch (error.status) {
    case 400:
    case 401:
    case 403:
    case 404:
    case 409:
    case 503:
      return t(`errors.status${error.status}`);
    default:
      return error.status >= 500 ? t('errors.status500') : t('errors.generic');
  }
}
