import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { I18nProvider } from '../i18n-provider';

describe('I18nProvider', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('fi'));
  });

  it('keeps <html lang> on the chosen language', async () => {
    render(<I18nProvider>x</I18nProvider>);
    expect(document.documentElement.lang).toBe('fi');

    await act(() => i18n.changeLanguage('en'));

    expect(document.documentElement.lang).toBe('en');
  });
});
