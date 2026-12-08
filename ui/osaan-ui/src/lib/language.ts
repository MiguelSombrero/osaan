// The chosen language, remembered in a cookie so that the server renders it too

export type Language = 'fi' | 'en';

export const LANGUAGE_COOKIE = 'lang';

export const toLanguage = (value: string | undefined): Language => (value === 'en' ? 'en' : 'fi');
