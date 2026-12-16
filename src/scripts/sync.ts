/* Синхронизация прогресса: localStorage ⇄ Supabase.
   Без входа всё лежит в localStorage (ключи lvc_<lesson>_*, lvc_days).
   После входа локальные и облачные данные объединяются: блоки и слова — объединением, серия — объединением дней,
   заметки — берётся более длинная версия, дата завершения — более ранняя. */
import { supabase } from '../lib/supabase';
import { getLog, getSrs, getTime, setLog, setSrs, setTime, type LogItem, type SrsItem } from './stats';

type Prog = { done: Record<string, boolean>; known: string[]; notes: string; finished: string | null };
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

/** id уроков, у которых есть локальный прогресс */
const localLessons = () => {
  const ids = new Set<string>();
  for (let i = 0; i < localStorage.length; i++) { const m = /^lvc_(lesson-[\w-]+)_(done|known|notes|finished)$/.exec(localStorage.key(i) || ''); if (m) ids.add(m[1]); }
  return [...ids];
};
const localProg = (id: string): Prog => ({ done: read(`lvc_${id}_done`, {}), known: read(`lvc_${id}_known`, []), notes: read(`lvc_${id}_notes`, ''), finished: read(`lvc_${id}_finished`, null) });
const merge = (a: Prog, b: Partial<Prog>): Prog => {
  const done = { ...a.done }; for (const [k, v] of Object.entries(b.done || {})) if (v) done[k] = true;
  const known = [...new Set([...(a.known || []), ...(b.known || [])])];
  const notes = (b.notes || '').length > (a.notes || '').length ? b.notes || '' : a.notes || '';
  const fin = [a.finished, b.finished || null].filter(Boolean).sort()[0] || null;
  return { done, known, notes, finished: fin as string | null };
};

let busy: Promise<void> | null = null;

/** Полная синхронизация: забрать облако, объединить с локальным, записать в обе стороны. */
export const syncAll = (): Promise<void> => {
  if (busy) return busy;
  busy = (async () => {
    const sb = await supabase(); if (!sb) return;
    const { data: { session } } = await sb.auth.getSession(); if (!session) return;
    const uid = session.user.id;
    const [{ data: rows, error: e1 }, { data: days, error: e2 }, st] = await Promise.all([
      sb.from('lesson_progress').select('lesson_id,done,known,notes,finished'),
      sb.from('study_days').select('day'),
      sb.from('learner_stats').select('srs,log,time_sec').maybeSingle(),
    ]);
    if (e1 || e2) throw e1 || e2;
    const ids = new Set([...localLessons(), ...(rows || []).map((r) => r.lesson_id)]);
    const up = [...ids].map((id) => {
      const cloud = (rows || []).find((r) => r.lesson_id === id) || {};
      const m = merge(localProg(id), cloud as Partial<Prog>);
      write(`lvc_${id}_done`, m.done); write(`lvc_${id}_known`, m.known); write(`lvc_${id}_notes`, m.notes);
      if (m.finished) write(`lvc_${id}_finished`, m.finished);
      return { user_id: uid, lesson_id: id, ...m, updated_at: new Date().toISOString() };
    });
    const allDays = [...new Set([...read<string[]>('lvc_days', []), ...(days || []).map((d) => d.day)])].sort().slice(-400);
    write('lvc_days', allDays);
    if (up.length) { const { error } = await sb.from('lesson_progress').upsert(up); if (error) throw error; }
    if (allDays.length) { const { error } = await sb.from('study_days').upsert(allDays.map((day) => ({ user_id: uid, day })), { ignoreDuplicates: true }); if (error) throw error; }
    // статистика: журнал — объединение по id, слова — более свежая запись, время — максимум.
    // Если миграцию learner_stats ещё не применили, этот шаг тихо пропускается.
    if (!st.error) {
      const cloud = (st.data || {}) as { srs?: Record<string, SrsItem>; log?: LogItem[]; time_sec?: number };
      const byId = new Map<string, LogItem>(); for (const x of [...(cloud.log || []), ...getLog()]) byId.set(x.id, x);
      const log = [...byId.values()].sort((a, b) => (a.d + a.id < b.d + b.id ? -1 : 1)).slice(-3000);
      const srs = { ...(cloud.srs || {}) }; for (const [k, v] of Object.entries(getSrs())) if (!srs[k] || (srs[k].t || 0) < v.t) srs[k] = v;
      const time = Math.max(getTime(), cloud.time_sec || 0);
      setLog(log); setSrs(srs); setTime(time);
      const { error } = await sb.from('learner_stats').upsert({ user_id: uid, srs, log, time_sec: time, updated_at: new Date().toISOString() });
      if (error) throw error;
    }
    write('lvc_synced_at', new Date().toISOString());
    window.dispatchEvent(new CustomEvent('lvc:synced'));
  })().finally(() => { busy = null; });
  return busy;
};

/** Отправить изменения одного урока (с задержкой, чтобы не слать запрос на каждый клик). */
let timer: any;
export const queuePush = () => { clearTimeout(timer); timer = setTimeout(() => { syncAll().catch(() => {}); }, 2500); };

/** Подключается на всех страницах: при входе — синхронизация, при изменении прогресса — отправка. */
export const initSync = async () => {
  const sb = await supabase(); if (!sb) return;
  window.addEventListener('lvc:progress', queuePush);
  const { data: { session } } = await sb.auth.getSession();
  if (session) syncAll().catch(() => {});
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN') syncAll().catch(() => {}); });
};
