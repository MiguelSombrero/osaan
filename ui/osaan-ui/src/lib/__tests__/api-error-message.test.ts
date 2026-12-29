import { describe, expect, it } from 'vitest';
import { createI18n } from '@/i18n';
import { ApiError } from '@/api/fetcher';
import { apiErrorMessage } from '@/lib/api-error-message';

const i18n = createI18n('fi');
const message = (error: unknown) => apiErrorMessage(error, i18n.t.bind(i18n));

describe('apiErrorMessage', () => {
  it('distinguishes a missing skill from other missing resources', () => {
    const data = { type: 'urn:osaan:problem:unknown-skill' };
    expect(message(new ApiError('missing', 404, data))).toBe(i18n.t('demand.skillUnknown'));
    expect(message(new ApiError('missing', 404))).toBe(i18n.t('errors.status404'));
    expect(message(new ApiError('invalid', 400, data))).toBe(i18n.t('errors.status400'));
  });

  it.each([
    [400, 'Pyyntö ei kelvannut. Tarkista tiedot ja yritä uudelleen.'],
    [401, 'Istunto on päättynyt. Kirjaudu sisään uudelleen.'],
    [403, 'Sinulla ei ole oikeutta tähän toimintoon.'],
    [404, 'Kohdetta ei löytynyt. Se on voitu poistaa, päivitä sivu.'],
    [409, 'Muutos on ristiriidassa nykyisten tietojen kanssa. Päivitä sivu ja yritä uudelleen.'],
    [500, 'Palvelussa tapahtui virhe. Yritä hetken kuluttua uudelleen.'],
    [502, 'Palvelussa tapahtui virhe. Yritä hetken kuluttua uudelleen.'],
    [503, 'Palvelu ei ole juuri nyt käytettävissä. Yritä hetken kuluttua uudelleen.'],
    [418, 'Jokin meni pieleen. Yritä uudelleen.'],
  ])('shows a Finnish message for a %i, never the text the server sent', (status, expected) => {
    const error = new ApiError('server text', status, { title: 'server title', detail: 'server detail' });

    expect(message(error)).toBe(expected);
  });

  it('says the connection failed when the request got no answer', () => {
    expect(message(new TypeError('Failed to fetch'))).toBe(
      'Yhteys palvelimeen ei toimi. Tarkista verkkoyhteys ja yritä uudelleen.'
    );
  });
});
