/** Мелочи интерфейса админки: экранирование, окно подтверждения, уведомления, защита несохранённых правок. */

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** «5 минут назад», «вчера», «12 дек» */
export function ago(iso: string): string {
  const d = new Date(iso), s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return 'только что';
  if (s < 3600) return `${Math.round(s / 60)} мин назад`;
  if (s < 86400) return `${Math.round(s / 3600)} ч назад`;
  if (s < 172800) return 'вчера';
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} ${plural(Math.floor(s / 86400), 'день', 'дня', 'дней')} назад`;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}
export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

/* ---------- окно подтверждения в стиле сайта ---------- */
export function ask(opts: { title: string; text?: string; ok: string; cancel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'am-dialog';
    d.innerHTML = `<form method="dialog"><h3>${esc(opts.title)}</h3>${opts.text ? `<p>${esc(opts.text)}</p>` : ''}
      <div class="am-dialog-btns"><button class="btn sec" value="no">${esc(opts.cancel || 'Отмена')}</button>
      <button class="btn ${opts.danger ? 'sec bad' : ''}" value="yes">${esc(opts.ok)}</button></div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => { resolve(d.returnValue === 'yes'); d.remove(); });
    d.showModal();
    (d.querySelector('button[value=no]') as HTMLButtonElement).focus();
  });
}

/* ---------- уведомление внизу экрана ---------- */
export function toast(text: string, kind: 'ok' | 'bad' | '' = '') {
  document.querySelectorAll('.am-toast').forEach((o) => o.remove()); // одно уведомление за раз
  const t = document.createElement('div');
  t.className = `am-toast ${kind}`;
  t.setAttribute('role', 'status');
  t.textContent = text;
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('on'));
  setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 400); }, 3200);
}

/* ---------- защита несохранённых правок ---------- */
let dirty: string | null = null;
/** Отметить, что на экране есть несохранённые правки (текст — что именно). null — всё сохранено. */
export function setDirty(what: string | null) { dirty = what; document.documentElement.toggleAttribute('data-dirty', !!what); }
export const isDirty = () => dirty;

window.addEventListener('beforeunload', (e) => {
  if (!dirty) return;
  e.preventDefault();
  e.returnValue = '';
});

/** Можно ли уйти с экрана: если есть правки — спрашиваем. */
export async function canLeave(): Promise<boolean> {
  if (!dirty) return true;
  const ok = await ask({
    title: 'Уйти без сохранения?',
    text: `Несохранённые правки (${dirty}) пропадут.`,
    ok: 'Уйти, не сохраняя', cancel: 'Остаться', danger: true,
  });
  if (ok) setDirty(null);
  return ok;
}

/** Окно с полем ввода. Возвращает текст или null, если нажали «Отмена». */
export function askText(opts: { title: string; text?: string; label: string; value?: string; ok: string; placeholder?: string }): Promise<string | null> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'am-dialog';
    d.innerHTML = `<form method="dialog"><h3>${esc(opts.title)}</h3>${opts.text ? `<p>${esc(opts.text)}</p>` : ''}
      <label class="am-f"><span class="am-lbl">${esc(opts.label)}</span><input class="am-input" name="v" value="${esc(opts.value || '')}" placeholder="${esc(opts.placeholder || '')}" required></label>
      <div class="am-dialog-btns"><button class="btn sec" value="no" formnovalidate>Отмена</button><button class="btn" value="yes">${esc(opts.ok)}</button></div></form>`;
    document.body.append(d);
    const inp = d.querySelector('input')!;
    d.addEventListener('close', () => { resolve(d.returnValue === 'yes' && inp.value.trim() ? inp.value.trim() : null); d.remove(); });
    d.showModal();
    inp.focus();
  });
}
