import ru from '../i18n/ru.json';
import en from '../i18n/en.json';
import zh from '../i18n/zh.json';
import uz from '../i18n/uz.json';
import tg from '../i18n/tg.json';
import { ph } from './ph';

export type Lang = 'ru' | 'en' | 'zh' | 'uz' | 'tg';
export type Localized<T = string> = Partial<Record<Lang, T>>;

/** Языки интерфейса. draft: true — черновой перевод (показывается плашка). color — цвет языка. */
export const LANGS: { code: Lang; name: string; desc: string; html: string; locale: string; color: string; glyph: string; flag: string; label?: string; draft?: boolean }[] = [
  { code: 'zh', name: '中文', desc: '简体 · 讲解用中文', html: 'zh-Hans', locale: 'zh-CN', color: '#ef3e4a', glyph: '中', flag: 'cn' },
  { code: 'en', name: 'English', desc: 'Full version', html: 'en', locale: 'en-GB', color: '#8b5cf6', glyph: 'Aa', flag: 'gb' },
  { code: 'ru', name: 'Русский', desc: 'Полная версия', html: 'ru', locale: 'ru-RU', color: '#3b6cf6', glyph: 'Яя', flag: 'ru' },
  { code: 'uz', name: 'Oʻzbekcha', desc: 'Qoralama tarjima', html: 'uz-Latn', locale: 'uz-Latn-UZ', color: '#10b3a3', glyph: 'Oʻ', flag: 'uz', draft: true },
  { code: 'tg', name: 'Тоҷикӣ', desc: 'Тарҷумаи пешакӣ', html: 'tg', locale: 'tg-TJ', color: '#ff8a1f', glyph: 'Ҷҷ', flag: 'tj', label: 'TJ', draft: true },
];
export const LANG_CODES = LANGS.map((l) => l.code);
export const DEFAULT_LANG: Lang = 'ru';

const UI = { ru, en, zh, uz, tg } as Record<Lang, Record<string, any>>;
export type UIStrings = typeof ru;

/** Короткая подпись языка в переключателях (у таджикского TJ, код в адресах остаётся tg по ISO 639-1). */
export const langLabel = (l: Lang) => LANGS.find((x) => x.code === l)?.label ?? l.toUpperCase();
export const langInfo = (l: Lang) => LANGS.find((x) => x.code === l)!;
export const ui = (l: Lang) => UI[l];

/** Строка интерфейса с запасным английским. */
export const useT = (l: Lang, course?: string) => (k: string): any => {
  // у некурсового ключа может быть вариант для курса: b_t__japanese «Напишите каной» вместо «Напишите хангылем»
  if (course && course !== 'korean') { const o = UI[l][k + '__' + course] ?? UI.en[k + '__' + course]; if (o !== undefined && o !== '') return o; }
  const v = UI[l][k];
  return v !== undefined && v !== '' ? v : UI.en[k] ?? k;
};

/** Все строки интерфейса для клиента (урок, повторение): запасной английский + варианты ключей для курса. */
export const uiFor = (l: Lang, course?: string): Record<string, any> => {
  const out: Record<string, any> = { ...UI.en, ...Object.fromEntries(Object.entries(UI[l]).filter(([, v]) => v !== '')) };
  if (course && course !== 'korean') {
    const suf = '__' + course;
    for (const k of Object.keys(out)) if (k.endsWith(suf)) out[k.slice(0, -suf.length)] = out[k];
  }
  return out;
};

/** Значение из объекта {ru, en, zh, uz, tg} с запасным английским. */
export const loc = <T = string>(o: Localized<T> | undefined, l: Lang): T | '' => {
  const v = o ? (o[l] ?? o.en ?? o.ru) : '';
  return (typeof v === 'string' ? ph(v, l) : v) as T | '';
};

/** Путь страницы для языка: href(l, 'korean/lesson-1') → /ru/korean/lesson-1/ */
export const href = (l: Lang, path = '') => {
  const p = path.replace(/^\/+|\/+$/g, '');
  return p ? `/${l}/${p}/` : `/${l}/`;
};

export const langPaths = () => LANG_CODES.map((lang) => ({ params: { lang } }));
