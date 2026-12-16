/* Статистика ученика (localStorage, при входе синхронизируется с Supabase):
   lvc_log  — результаты упражнений {id, d: дата, l: урок, s: навык, w?: слово, ok: 1|0}, последние 3000;
   lvc_srs  — интервальные повторения слов {ko: {lv, due, ok, bad, last, t}}; интервалы 1/3/7/14/30 дней;
   lvc_time — общее время занятий в секундах. */
import { ymd } from './progress';

export type Skill = 'words' | 'gram' | 'read' | 'dlg' | 'snd';
export type LogItem = { id: string; d: string; l: string; s: Skill; w?: string; ok: 0 | 1 };
export type SrsItem = { lv: number; due: string; ok: number; bad: number; last: 0 | 1; t: number };

export const INTERVALS = [1, 3, 7, 14, 30];
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const changed = () => window.dispatchEvent(new CustomEvent('lvc:progress'));
const today = () => ymd(new Date());
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

export const getLog = () => read<LogItem[]>('lvc_log', []);
export const getSrs = () => read<Record<string, SrsItem>>('lvc_srs', {});
export const getTime = () => +read<number>('lvc_time', 0) || 0;
export const setLog = (v: LogItem[]) => write('lvc_log', v.slice(-3000));
export const setSrs = (v: Record<string, SrsItem>) => write('lvc_srs', v);
export const setTime = (v: number) => write('lvc_time', Math.round(v));

/** Обновить интервал слова: верный ответ поднимает уровень (только если слово уже «к повторению»), ошибка сбрасывает. */
export const srsAnswer = (ko: string, ok: boolean, srs = getSrs()) => {
  const it: SrsItem = srs[ko] || { lv: 0, due: today(), ok: 0, bad: 0, last: 1, t: 0 };
  if (ok) {
    it.ok++;
    if (it.lv === 0 || it.due <= today()) { it.lv = Math.min(it.lv + 1, INTERVALS.length); it.due = addDays(INTERVALS[it.lv - 1]); }
  } else { it.bad++; it.lv = 0; it.due = today(); }
  it.last = ok ? 1 : 0; it.t = Date.now(); srs[ko] = it;
  return srs;
};

/** Записать результат упражнения. Для слов обновляется и интервальное повторение. */
export const logAttempt = (lesson: string, s: Skill, ok: boolean, w?: string) => {
  const log = getLog();
  log.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), d: today(), l: lesson, s, ...(w ? { w } : {}), ok: ok ? 1 : 0 });
  setLog(log);
  if (w && s === 'words') setSrs(srsAnswer(w, ok));
  changed();
};

/** Добавить слова урока в повторение (после завершения урока): первое повторение завтра. */
export const enrollWords = (words: string[]) => {
  const srs = getSrs(); let n = 0;
  for (const ko of words) if (!srs[ko]) { srs[ko] = { lv: 1, due: addDays(1), ok: 0, bad: 0, last: 1, t: Date.now() }; n++; }
  if (n) { setSrs(srs); changed(); }
};

export type WordState = 'good' | 'learning' | 'forget';
export const wordState = (it: SrsItem): WordState =>
  it.last === 0 || (it.bad >= 2 && it.bad >= it.ok) ? 'forget' : it.lv >= 3 ? 'good' : 'learning';
export const dueWords = (srs = getSrs()) => Object.entries(srs).filter(([, it]) => it.due <= today()).sort((a, b) => a[1].lv - b[1].lv).map(([ko]) => ko);

/** Точность по навыкам: {words: {n, ok}, ...} (по всем урокам или по одному). */
export const skillStats = (lesson?: string) => {
  const r: Record<string, { n: number; ok: number }> = {};
  for (const x of getLog()) { if (lesson && x.l !== lesson) continue; const o = (r[x.s] ||= { n: 0, ok: 0 }); o.n++; o.ok += x.ok; }
  return r;
};

/** Учёт времени: считаем секунды, пока вкладка видна и ученик что-то делал за последние 2 минуты. */
export const trackTime = () => {
  let last = Date.now();
  const bump = () => { last = Date.now(); };
  ['click', 'keydown', 'scroll', 'touchstart', 'pointermove'].forEach((e) => addEventListener(e, bump, { passive: true }));
  setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - last < 120000) setTime(getTime() + 15);
  }, 15000);
};
