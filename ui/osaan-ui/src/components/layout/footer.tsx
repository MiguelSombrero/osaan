'use client';

import { useTranslation } from 'react-i18next';
import { Container } from './container';

function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="on-frame bg-frame py-7 [body:has([data-save-bar=open])_&]:pb-28">
      <Container>
        <p className="text-sm text-frame-text font-sans" suppressHydrationWarning>
          Osaan — {t('competenceManagement')}
        </p>
      </Container>
    </footer>
  );
}

export { Footer };
