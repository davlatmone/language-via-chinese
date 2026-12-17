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

/** Курсы с уроками: папка src/data/<id>/ (course.json, lessons/, reviews/). */
export type CourseId = 'korean' | 'japanese';
export const COURSE_IDS: CourseId[] = ['korean', 'japanese'];
/** Код языка для lang="…" и голос озвучки */
export const COURSE_LANG: Record<CourseId, { tag: string; voice: string }> = {
  korean: { tag: 'ko', voice: 'ko-KR' },
  japanese: { tag: 'ja', voice: 'ja-JP' },
};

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

/**
 * Режим курса: via — «через китайский», learn — обычный.
 * Уроки с track: "learn" (блок 0 «Хангыль и звуки», номера 0.1–0.6) есть только в обычном курсе.
 */
export type Mode = 'via' | 'learn';
export const inMode = (x: { track?: string } | undefined, mode: Mode) => !!x && (mode === 'learn' || x.track !== 'learn');

const courseMods = import.meta.glob<{ default: any }>('../data/*/course.json', { eager: true });
const lessonMods = import.meta.glob<{ default: Lesson }>('../data/*/lessons/*.json', { eager: true });
const reviewMods = import.meta.glob<{ default: Omit<Review, 'words' | 'lessons'> }>('../data/*/reviews/*.json', { eager: true });
/** Черновики (status: "draft" в админке) на сайт не попадают: ни страниц, ни карточек, ни слов в словаре. */
const published = (x: { status: string }) => x.status !== 'draft';
const of = <T>(mods: Record<string, { default: T }>, id: CourseId) =>
  Object.entries(mods).filter(([path]) => path.startsWith(`../data/${id}/`)).map(([, m]) => m.default);

function build(id: CourseId) {
  const course = (courseMods[`../data/${id}/course.json`]?.default || { topics: [], blocks: [] }) as any;
  const lessons: Lesson[] = of(lessonMods, id).filter(published).sort((a, b) => a.number - b.number);
  const allReviews = of(reviewMods, id);
  const reviews: Review[] = allReviews.filter(published).map((r) => {
    // блок = уроки с номерами меньше номера этого урока, после предыдущего «Повторения и теста»
    const prev = allReviews.map((x) => x.number).filter((n) => n < r.number).sort((a, b) => b - a)[0] || 0;
    const ls = lessons.filter((l) => l.number > prev && l.number < r.number && l.status === 'ready');
    return { ...r, lessons: ls, words: ls.flatMap((l) => l.words.map((w: any) => ({ ...w, l: l.number }))) } as Review;
  }).sort((a, b) => a.number - b.number);
  const lessonBySlug = (slug: string) => lessons.find((l) => l.slug === slug);
  const reviewBySlug = (slug: string) => reviews.find((r) => r.slug === slug);
  return {
    id, course, lessons, reviews, lessonBySlug, reviewBySlug,
    lang: COURSE_LANG[id],
    /** Урок или «Повторение и тест» по адресу — для карточек курса и прогресса */
    courseItem: (slug: string): Lesson | Review | undefined => lessonBySlug(slug) || reviewBySlug(slug),
    /** Темы программы курса для режима */
    topicsFor: (mode: Mode) => (course.topics || []).filter((tp: any) => mode === 'learn' || tp.track !== 'learn'),
    /** Первый урок курса «через китайский» (главная, «Метод», кабинет) */
    firstViaLesson: lessons.find((l) => l.track !== 'learn') || lessons[0],
    /** Адрес курса в режиме: learn/korean, via-chinese/japanese … */
    base: (mode: Mode) => (mode === 'via' ? 'via-chinese' : 'learn') + '/' + id,
    /** Адрес курса, где есть этот урок: уроки блока 0 только в обычном курсе */
    baseFor: (x: { track?: string }) => (x.track === 'learn' ? 'learn' : 'via-chinese') + '/' + id,
    /** Есть ли у курса готовые уроки (иначе страницы курса закрыты от поиска) */
    hasReady: lessons.some((l) => l.status === 'ready'),
  };
}
export type Course = ReturnType<typeof build>;
export const COURSES = Object.fromEntries(COURSE_IDS.map((id) => [id, build(id)])) as Record<CourseId, Course>;
export const getCourse = (id: CourseId = 'korean') => COURSES[id];

/* Корейский курс — прежние имена, чтобы страницы без выбора курса работали как раньше */
const KO = COURSES.korean;
export const koreanLessons = KO.lessons;
export const koreanCourse = KO.course;
export const koreanReviews = KO.reviews;
export const lessonBySlug = KO.lessonBySlug;
export const reviewBySlug = KO.reviewBySlug;
export const courseItem = KO.courseItem;
export const topicsFor = KO.topicsFor;
export const firstViaLesson = KO.firstViaLesson;
export const baseFor = KO.baseFor;
export const totalMinutes = (l: { blocks: Block[] }, withOptional = true) => l.blocks.filter((b) => withOptional || !b.optional).reduce((s, b) => s + b.minutes, 0);
/** «Урок 0.1. Гласные» → «Гласные»; «第1课 · 认识» → «认识»; «1-dars. Tanishuv» → «Tanishuv» */
export const stripNum = (s: string) => String(s).replace(/^(第[\d.]+课\s*·\s*|\D*?\d+(?:\.\d+)?(?:-dars)?\.\s*)/u, '');
