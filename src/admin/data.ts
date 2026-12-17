/** Сводка по данным сайта для главной и списков админки (читается из GitHub, ветка main). */
import { listDir, readJson, recentCommits, draftBranches, draftBranch, type Commit } from './github';

export const LANGS = ['ru', 'en', 'uz', 'tg', 'zh'] as const;
export const LANG_LABEL: Record<string, string> = { ru: 'RU', en: 'EN', uz: 'UZ', tg: 'TJ', zh: '中' };

/**
 * Курс, с которым работает админка: korean или japanese (данные в src/data/<курс>/).
 * Пока выбирается только кодом/хранилищем браузера; переключатель в интерфейсе появится после согласования макета.
 */
export const COURSES = ['korean', 'japanese'] as const;
export type CourseId = (typeof COURSES)[number];
const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('adm_course') : null;
export let COURSE: CourseId = (COURSES as readonly string[]).includes(saved || '') ? (saved as CourseId) : 'korean';
export function setCourse(c: CourseId) { COURSE = c; try { localStorage.setItem('adm_course', c); } catch { /* без хранилища — только на эту вкладку */ } cache = null; }

export const PATHS = {
  get lessons() { return `src/data/${COURSE}/lessons`; },
  get reviews() { return `src/data/${COURSE}/reviews`; },
  get course() { return `src/data/${COURSE}/course.json`; },
  pages: 'src/content/pages',
  i18n: 'src/i18n',
  uploads: 'public/uploads',
  materials: 'src/data/materials.json',
};

export interface LessonInfo {
  path: string; id: string; slug: string; number: number; status: string;
  title: string; words: number; draft: boolean; kind: 'lesson' | 'review';
}
export interface Summary {
  lessons: LessonInfo[];
  reviews: LessonInfo[];
  pages: string[];
  strings: { total: number; missing: number; byLang: Record<string, number> };
  files: { uploads: number; materials: number };
  commits: Commit[];
  drafts: string[];
}

let cache: Promise<Summary> | null = null;
export function summary(fresh = false): Promise<Summary> {
  if (!cache || fresh) {
    cache = load();
    cache.catch(() => { cache = null; });
  }
  return cache;
}

async function load(): Promise<Summary> {
  const [lessonFiles, reviewFiles, pageFiles, uploads, commits, drafts, strings, materials] = await Promise.all([
    listDir(PATHS.lessons), listDir(PATHS.reviews), listDir(`${PATHS.pages}/ru`), listDir(PATHS.uploads),
    recentCommits(8), draftBranches(), loadStrings(), readJson<{ items: unknown[] }>(PATHS.materials).catch(() => null),
  ]);
  const info = async (path: string, kind: LessonInfo['kind']): Promise<LessonInfo> => {
    const { data: d } = await readJson<any>(path);
    return {
      path, kind, id: d.id, slug: d.slug, number: d.number, status: d.status || 'draft',
      title: stripNum(d.title?.ru || d.id), words: Array.isArray(d.words) ? d.words.length : 0,
      draft: drafts.includes(draftBranch(path)),
    };
  };
  const json = (l: { name: string }[]) => l.filter((f) => f.name.endsWith('.json'));
  const [lessons, reviews] = await Promise.all([
    Promise.all(json(lessonFiles).map((f) => info(`${PATHS.lessons}/${f.name}`, 'lesson'))),
    Promise.all(json(reviewFiles).map((f) => info(`${PATHS.reviews}/${f.name}`, 'review'))),
  ]);
  const byNum = (a: LessonInfo, b: LessonInfo) => a.number - b.number;
  return {
    lessons: lessons.sort(byNum), reviews: reviews.sort(byNum),
    pages: pageFiles.filter((f) => f.name.endsWith('.md')).map((f) => f.name.replace(/\.md$/, '')),
    strings, commits, drafts,
    files: { uploads: uploads.filter((f) => f.type === 'file' && f.name !== '.gitkeep').length, materials: materials?.data.items.length ?? 0 },
  };
}

async function loadStrings() {
  const files = await Promise.all(LANGS.map((l) => readJson<Record<string, string>>(`${PATHS.i18n}/${l}.json`).then((f) => [l, f.data] as const)));
  const all = Object.fromEntries(files);
  const keys = new Set<string>();
  for (const l of LANGS) Object.keys(all[l]).forEach((k) => keys.add(k));
  const byLang: Record<string, number> = {};
  let missing = 0;
  for (const l of LANGS) {
    byLang[l] = [...keys].filter((k) => !String(all[l][k] ?? '').trim()).length;
    missing += byLang[l];
  }
  return { total: keys.size, missing, byLang };
}

/** «Урок 1. Знакомство» → «Знакомство» (номер показываем отдельно) */
function stripNum(t: string) { return t.replace(/^Урок\s*\d+(?:\.\d+)?\.\s*/, ''); }
