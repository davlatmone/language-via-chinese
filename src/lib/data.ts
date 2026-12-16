import course from '../data/korean/course.json';
import type { Localized } from './i18n';

export type Block = { id: string; minutes: number; optional: boolean };
export type Lesson = {
  id: string; slug: string; number: number; status: string; hz: string;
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

/* Урок-выжимка (повторение блока): свои блоки, слова собираются из уроков блока */
export type Review = {
  id: string; slug: string; number: number; status: string; kind: 'review'; hz: string;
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
  // блок = уроки с номерами меньше номера выжимки, после предыдущей выжимки
  const prev = Object.values(rmods).map((x) => x.default.number).filter((n) => n < r.number).sort((a, b) => b - a)[0] || 0;
  const lessons = koreanLessons.filter((l) => l.number > prev && l.number < r.number && l.status === 'ready');
  return { ...r, lessons, words: lessons.flatMap((l) => l.words.map((w: any) => ({ ...w, l: l.number }))) } as Review;
}).sort((a, b) => a.number - b.number);
export const reviewBySlug = (slug: string) => koreanReviews.find((r) => r.slug === slug);
/** Урок или выжимка по адресу — для карточек курса и прогресса */
export const courseItem = (slug: string): Lesson | Review | undefined => lessonBySlug(slug) || reviewBySlug(slug);
export const totalMinutes = (l: { blocks: Block[] }, withOptional = true) => l.blocks.filter((b) => withOptional || !b.optional).reduce((s, b) => s + b.minutes, 0);
