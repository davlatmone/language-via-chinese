/* Прогресс и серия дней (всё хранится в localStorage этого браузера). */
const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

export const studyDays = (): string[] => read<string[]>('lvc_days', []);

/** Отметить сегодняшний день занятий. Возвращает true, если день отмечен впервые. */
export const markToday = (): boolean => {
  const days = studyDays(); const today = ymd(new Date());
  if (days.includes(today)) return false;
  write('lvc_days', [...days, today].slice(-400));
  window.dispatchEvent(new CustomEvent('lvc:progress'));
  return true;
};

/** Серия: сколько дней подряд до сегодня (или до вчера, если сегодня ещё не занимались). */
export const streak = (): number => {
  const set = new Set(studyDays()); const d = new Date();
  if (!set.has(ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
};

export function renderMyProgress() {
  const box = document.getElementById('my'); if (!box) return;
  const id = box.dataset.lesson!; const total = +(read(`lvc_${id}_blocks`, box.dataset.blocks) as any) || 8;
  const done = read<Record<string, boolean>>(`lvc_${id}_done`, {});
  const known = read<string[]>(`lvc_${id}_known`, []).length;
  const words = +(box.dataset.words || 1);
  const pct = Math.min(100, Math.round((100 * Object.values(done).filter(Boolean).length) / total));
  const s = streak(); const set = new Set(studyDays());
  const q = (k: string) => box.querySelector<HTMLElement>(`[data-my="${k}"]`);
  q('streak')!.textContent = String(s);
  q('pct')!.textContent = pct + '%';
  q('ring')!.style.setProperty('--p', String(pct));
  q('known')!.textContent = String(known);
  q('wbar')!.style.width = Math.round((100 * known) / words) + '%';
  const dots = box.querySelectorAll<HTMLElement>('.week i');
  dots.forEach((el, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); el.classList.toggle('on', set.has(ymd(d))); el.title = ymd(d); });
  const empty = q('empty'); if (empty) empty.hidden = s > 0 || pct > 0 || known > 0;
  box.classList.toggle('active', s > 0);
}
