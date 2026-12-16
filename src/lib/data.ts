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
export const koreanLessons: Lesson[] = Object.values(mods).map((m) => m.default).sort((a, b) => a.number - b.number);
export const koreanCourse = course;
export const lessonBySlug = (slug: string) => koreanLessons.find((l) => l.slug === slug);
export const totalMinutes = (l: Lesson, withOptional = true) => l.blocks.filter((b) => withOptional || !b.optional).reduce((s, b) => s + b.minutes, 0);
