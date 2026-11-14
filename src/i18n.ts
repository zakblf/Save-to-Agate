// The extension's words, in the browser's language: chrome.i18n reads
// them from static/_locales. Where there is no browser (the tests), the
// English ones.

import en from '../static/_locales/en/messages.json';

export type MessageKey = keyof typeof en;

export function t(key: MessageKey, ...substitutions: (string | number)[]): string {
  const subs = substitutions.map(String);
  const message = globalThis.chrome?.i18n?.getMessage?.(key, subs);
  if (message) return message;
  return en[key].message.replace(/\$(\d)/g, (_, n: string) => subs[Number(n) - 1] ?? '');
}

/** "1 word", "12 words": the one or the many message. */
export function count(n: number, one: MessageKey, many: MessageKey): string {
  return n === 1 ? t(one) : t(many, n.toLocaleString(uiLanguage()));
}

/** The browser's language, as `fr` or `pt-BR`. */
export function uiLanguage(): string {
  return globalThis.chrome?.i18n?.getUILanguage?.() ?? 'en';
}

/** The page's language and direction follow the browser's. */
export function localizePage() {
  document.documentElement.lang = uiLanguage();
}
