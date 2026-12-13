import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import LanguageSelector from '@/components/language-selector';
import { LANGUAGE_COOKIE, toLanguage } from '@/lib/language';
import { I18nProvider } from '../i18n-provider';

/** What the server reads from the next request, as the root layout does. */
const languageOfNextRequest = () =>
  toLanguage(document.cookie.match(new RegExp(`(?:^|; )${LANGUAGE_COOKIE}=([^;]*)`))?.[1]);

describe('I18nProvider', () => {
  it('keeps the chosen language, and <html lang> on it, across a remount', async () => {
    const user = userEvent.setup();
    const first = render(
      <I18nProvider language={languageOfNextRequest()}>
        <LanguageSelector />
      </I18nProvider>
    );

    await user.click(screen.getByRole('button', { name: 'FI, Vaihda kieli' }));
    await user.click(screen.getByRole('button', { name: 'English' }));

    expect(document.documentElement.lang).toBe('en');
    first.unmount();

    render(
      <I18nProvider language={languageOfNextRequest()}>
        <LanguageSelector />
      </I18nProvider>
    );
    expect(screen.getByRole('button', { name: 'EN, Change language' })).toBeInTheDocument();
  });
});
