'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { StatusPage } from '@/components/status-page';
import { buttonClasses } from '@/components/ui/button';

// Shown for an address nothing answers, and for a manager page a plain user opens
export default function NotFound() {
  const { t } = useTranslation();

  return (
    <StatusPage
      icon="search"
      title={t('statusPages.notFound.title')}
      account
      actions={
        <Link href="/" className={buttonClasses('primary', 'lg', 'md:min-w-44')}>
          {t('toHome')}
        </Link>
      }
    >
      <p>{t('statusPages.notFound.message')}</p>
    </StatusPage>
  );
}
