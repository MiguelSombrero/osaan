'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

export default function LanguageSelector() {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  const currentLanguage = i18n.language || 'fi';
  const currentFlag = currentLanguage.startsWith('en') ? '🇬🇧' : '🇫🇮';
  const currentCode = currentLanguage.startsWith('en') ? 'EN' : 'FI';

  const changeLanguage = (lang: string) => {
    i18n.changeLanguage(lang);
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-sm font-medium font-sans',
          'text-frame-text hover:bg-frame-hover',
          'transition-colors duration-150 border border-transparent',
          isOpen && 'bg-frame-hover'
        )}
        // The name has the visible code in it, so that saying what is shown finds the button
        aria-label={`${currentCode}, ${t('changeLanguage')}`}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <span aria-hidden="true">{currentFlag}</span>
        <span>{currentCode}</span>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <div className="on-surface absolute right-0 mt-1.5 w-36 bg-surface rounded-field border border-line shadow-card z-20 overflow-hidden">
            <button
              onClick={() => changeLanguage('fi')}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-sans',
                'text-foreground hover:bg-tint transition-colors',
                currentLanguage.startsWith('fi') && 'bg-brand-soft text-foreground font-medium'
              )}
            >
              <span aria-hidden="true">🇫🇮</span>
              <span>{t('fi')}</span>
            </button>
            <button
              onClick={() => changeLanguage('en')}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-sans',
                'text-foreground hover:bg-tint transition-colors',
                currentLanguage.startsWith('en') && 'bg-brand-soft text-foreground font-medium'
              )}
            >
              <span aria-hidden="true">🇬🇧</span>
              <span>{t('en')}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
