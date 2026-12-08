import { describe, it, expect, vi } from 'vitest';
import { http, HttpResponse } from 'msw/http';
import { server } from '@/test/mocks/server';
import fiTranslations from '../../public/locales/fi.json';
import enTranslations from '../../public/locales/en.json';

const serveLocales = (requested: string[] = []) =>
  server.use(
    http.get('*/locales/:lng', ({ request, params }) => {
      requested.push(new URL(request.url).pathname);
      return HttpResponse.json(params.lng === 'en.json' ? enTranslations : fiTranslations);
    })
  );

/** The app's i18n as a page load starts it: the module anew, with its first language loaded. */
async function load() {
  vi.resetModules();
  const { default: i18n } = await import('../i18n');
  await new Promise<void>(resolve => {
    if (i18n.isInitialized) resolve();
    else i18n.on('initialized', () => resolve());
  });
  return i18n;
}

describe('i18n', () => {
  it('loads the Finnish translations over HTTP and switches to English', async () => {
    const requested: string[] = [];
    serveLocales(requested);

    const i18n = await load();
    await i18n.loadLanguages('fi');

    expect(i18n.language).toBe('fi');
    expect(i18n.t('skills')).toBe('Osaamiset');
    expect(i18n.t('error.networkError')).toBe(fiTranslations.error.networkError);

    await i18n.changeLanguage('en');
    expect(i18n.t('skills')).toBe(enTranslations.skills);
    expect(requested).toEqual(['/locales/fi.json', '/locales/en.json']);
  });

  it('keeps the chosen language, and <html lang> on it, across a reload', async () => {
    serveLocales();
    await (await load()).changeLanguage('en');
    document.documentElement.lang = '';

    const reloaded = await load();

    expect(reloaded.language).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
