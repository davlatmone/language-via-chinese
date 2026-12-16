import ru from '../i18n/ru.json';
import en from '../i18n/en.json';
import zh from '../i18n/zh.json';
import uz from '../i18n/uz.json';
import tg from '../i18n/tg.json';

export type Lang = 'ru' | 'en' | 'zh' | 'uz' | 'tg';
export type Localized<T = string> = Partial<Record<Lang, T>>;

/** Языки интерфейса. draft: true — черновой перевод (показывается плашка). color — цвет языка. */
export const LANGS: { code: Lang; name: string; desc: string; html: string; locale: string; color: string; draft?: boolean }[] = [
  { code: 'ru', name: 'Русский', desc: 'Полная версия', html: 'ru', locale: 'ru-RU', color: '#2f62d8' },
  { code: 'en', name: 'English', desc: 'Full version', html: 'en', locale: 'en-GB', color: '#7a3fe0' },
  { code: 'zh', name: '中文', desc: '简体 · 讲解用中文', html: 'zh-Hans', locale: 'zh-CN', color: '#d8402f' },
  { code: 'uz', name: 'Oʻzbekcha', desc: 'Qoralama tarjima', html: 'uz-Latn', locale: 'uz-Latn-UZ', color: '#0f9a74', draft: true },
  { code: 'tg', name: 'Тоҷикӣ', desc: 'Тарҷумаи пешакӣ', html: 'tg', locale: 'tg-TJ', color: '#e07800', draft: true },
];
export const LANG_CODES = LANGS.map((l) => l.code);
export const DEFAULT_LANG: Lang = 'ru';

const UI = { ru, en, zh, uz, tg } as Record<Lang, Record<string, any>>;
export type UIStrings = typeof ru;

export const langInfo = (l: Lang) => LANGS.find((x) => x.code === l)!;
export const ui = (l: Lang) => UI[l];

/** Строка интерфейса с запасным английским. */
export const useT = (l: Lang) => (k: string): any => {
  const v = UI[l][k];
  return v !== undefined && v !== '' ? v : UI.en[k] ?? k;
};

/** Значение из объекта {ru, en, zh, uz, tg} с запасным английским. */
export const loc = <T = string>(o: Localized<T> | undefined, l: Lang): T | '' =>
  (o ? (o[l] ?? o.en ?? o.ru) : '') as T | '';

/** Путь страницы для языка: href(l, 'korean/lesson-1') → /ru/korean/lesson-1/ */
export const href = (l: Lang, path = '') => {
  const p = path.replace(/^\/+|\/+$/g, '');
  return p ? `/${l}/${p}/` : `/${l}/`;
};

export const langPaths = () => LANG_CODES.map((lang) => ({ params: { lang } }));
