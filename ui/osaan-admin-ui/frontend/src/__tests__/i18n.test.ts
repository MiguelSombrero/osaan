import { describe, it, expect } from 'vitest';
import { http, HttpResponse } from 'msw/http';
import { server } from '@/test/mocks/server';
import fiTranslations from '../../public/locales/fi.json';
import enTranslations from '../../public/locales/en.json';

describe('i18n', () => {
  it('loads the Finnish translations over HTTP and switches to English', async () => {
    const requested: string[] = [];
    server.use(
      http.get('*/locales/:lng', ({ request, params }) => {
        requested.push(new URL(request.url).pathname);
        return HttpResponse.json(params.lng === 'en.json' ? enTranslations : fiTranslations);
      })
    );

    const { default: i18n } = await import('../i18n');
    await new Promise<void>(resolve => {
      if (i18n.isInitialized) resolve();
      else i18n.on('initialized', () => resolve());
    });
    await i18n.loadLanguages('fi');

    expect(i18n.language).toBe('fi');
    expect(i18n.t('skills')).toBe('Osaamiset');
    expect(i18n.t('error.networkError')).toBe(fiTranslations.error.networkError);

    await i18n.changeLanguage('en');
    expect(i18n.t('skills')).toBe(enTranslations.skills);
    expect(requested).toEqual(['/locales/fi.json', '/locales/en.json']);
  });
});
