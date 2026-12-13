'use client';

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { toLanguage, type Language } from '@/lib/language';

const LANGUAGES: Language[] = ['fi', 'en'];

/** One button to the other language, for the header of a signed-out visitor */
export function LanguageToggle() {
  const { i18n, t } = useTranslation();
  const other: Language = toLanguage(i18n.language) === 'fi' ? 'en' : 'fi';
  const code = other.toUpperCase();

  return (
    <Button
      variant="frame"
      size="sm"
      onClick={() => i18n.changeLanguage(other)}
      // The name has the visible code in it, so that saying what is shown finds the button
      aria-label={`${code}, ${t('changeLanguage')}`}
      suppressHydrationWarning
    >
      {code}
    </Button>
  );
}

/** Both languages side by side, the one in use pressed: for the account menus */
export function LanguageChoice() {
  const { i18n, t } = useTranslation();
  const current = toLanguage(i18n.language);

  return (
    <div role="group" aria-label={t('language')} className="px-3 py-2">
      <p className="mb-1.5 text-xs text-muted" aria-hidden="true">{t('language')}</p>
      <div className="flex gap-1.5">
        {LANGUAGES.map((language) => (
          <button
            key={language}
            type="button"
            lang={language}
            aria-pressed={current === language}
            onClick={() => i18n.changeLanguage(language)}
            className={cn(
              'min-h-9 flex-1 rounded-full border text-sm font-medium transition-colors',
              current === language ? 'border-brand bg-brand text-brand-text' : 'border-control hover:bg-tint'
            )}
          >
            {t(language)}
          </button>
        ))}
      </div>
    </div>
  );
}
