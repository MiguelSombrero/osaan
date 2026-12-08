import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import HttpBackend from 'i18next-http-backend';

const LANGUAGE_KEY = 'lang';

const i18n = createInstance();

// The chosen language is kept for the next page load, and on <html lang> for screen readers
i18n.on('languageChanged', language => {
  localStorage.setItem(LANGUAGE_KEY, language);
  document.documentElement.lang = language;
});

i18n
  .use(HttpBackend)
  .use(initReactI18next)
  .init({
    lng: localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'fi',
    fallbackLng: 'fi',
    interpolation: { escapeValue: false },
    backend: {
      loadPath: '/locales/{{lng}}.json',
    },
  });

export default i18n;
