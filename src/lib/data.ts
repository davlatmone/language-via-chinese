import course from '../data/korean/course.json';
import type { Localized } from './i18n';

export type Block = { id: string; minutes: number; optional: boolean };
export type Lesson = {
  id: string; slug: string; number: number; status: string; hz: string; track?: 'learn';
  title: Localized; subtitle: Localized; blocks: Block[];
  blockTitles?: Record<string, Localized>; blockIntro: Record<string, Localized>;
  soundRules: { rule: string; examples: { hanja: string; pinyin: string; hangul: string }[] }[];
  soundQuiz: { hanja: string; pinyin: string; answer: string; options: string[] }[];
  words: any[];
  grammar: any;
  text: any[];
  dialogue: { speakers: Record<string, { ko: string; name: Localized }>; lines: any[] };
  rest: { title: Localized; headline: string; fact: Localized };
  wrap: { prompt: Localized; summary: Localized[] };
};

const mods = import.meta.glob<{ default: Lesson }>('../data/korean/lessons/*.json', { eager: true });
/** Черновики (status: "draft" в админке) на сайт не попадают: ни страниц, ни карточек, ни слов в словаре. */
const published = (x: { status: string }) => x.status !== 'draft';
export const koreanLessons: Lesson[] = Object.values(mods).map((m) => m.default).filter(published).sort((a, b) => a.number - b.number);
export const koreanCourse = course;
export const lessonBySlug = (slug: string) => koreanLessons.find((l) => l.slug === slug);

/* Урок «Повторение и тест» блока: свои блоки, слова собираются из уроков блока */
export type Review = {
  id: string; slug: string; number: number; status: string; kind: 'review'; hz: string; track?: 'learn';
  tableCols?: { pat?: Localized; mean?: Localized; ex?: Localized };
  title: Localized; subtitle: Localized; blocks: Block[];
  blockTitles: Record<string, Localized>; blockIntro: Record<string, Localized>;
  grammarTable: { pattern: string; meaning: Localized; example: string; zh: string; lesson: number }[];
  text: any[]; dialogue: Lesson['dialogue'];
  test: { prompt: Localized; ko?: string; options?: string[]; optionsL?: Localized[]; why: Localized; lesson: number }[];
  selfcheck: { can: Localized; say: string; lesson: number }[];
  rest: Lesson['rest'];
  words: any[]; lessons: Lesson[];
};
const rmods = import.meta.glob<{ default: Omit<Review, 'words' | 'lessons'> }>('../data/korean/reviews/*.json', { eager: true });
export const koreanReviews: Review[] = Object.values(rmods).filter((m) => published(m.default)).map((m) => {
  const r = m.default;
  // блок = уроки с номерами меньше номера этого урока, после предыдущего «Повторения и теста»
  const prev = Object.values(rmods).map((x) => x.default.number).filter((n) => n < r.number).sort((a, b) => b - a)[0] || 0;
  const lessons = koreanLessons.filter((l) => l.number > prev && l.number < r.number && l.status === 'ready');
  return { ...r, lessons, words: lessons.flatMap((l) => l.words.map((w: any) => ({ ...w, l: l.number }))) } as Review;
}).sort((a, b) => a.number - b.number);
export const reviewBySlug = (slug: string) => koreanReviews.find((r) => r.slug === slug);
/** Урок или «Повторение и тест» по адресу — для карточек курса и прогресса */
export const courseItem = (slug: string): Lesson | Review | undefined => lessonBySlug(slug) || reviewBySlug(slug);
export const totalMinutes = (l: { blocks: Block[] }, withOptional = true) => l.blocks.filter((b) => withOptional || !b.optional).reduce((s, b) => s + b.minutes, 0);

/**
 * Режим курса: via — «через китайский», learn — обычный.
 * Уроки с track: "learn" (блок 0 «Хангыль и звуки», номера 0.1–0.6) есть только в обычном курсе.
 */
export type Mode = 'via' | 'learn';
export const inMode = (x: { track?: string } | undefined, mode: Mode) => !!x && (mode === 'learn' || x.track !== 'learn');
/** Темы программы курса для режима */
export const topicsFor = (mode: Mode) => koreanCourse.topics.filter((tp: any) => mode === 'learn' || tp.track !== 'learn');
/** Первый урок курса «через китайский» (главная, «Метод», кабинет) */
export const firstViaLesson = koreanLessons.find((l) => l.track !== 'learn') || koreanLessons[0];
/** Адрес курса, где есть этот урок: уроки блока 0 только в обычном курсе */
export const baseFor = (x: { track?: string }) => (x.track === 'learn' ? 'learn' : 'via-chinese') + '/korean';
/** «Урок 0.1. Гласные» → «Гласные»; «第1课 · 认识» → «认识»; «1-dars. Tanishuv» → «Tanishuv» */
export const stripNum = (s: string) => String(s).replace(/^(第[\d.]+课\s*·\s*|\D*?\d+(?:\.\d+)?(?:-dars)?\.\s*)/u, '');
