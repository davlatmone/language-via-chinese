/**
 * Движение на всех страницах: появление блоков при прокрутке, плавная смена темы, счётчики.
 * Кривые и длительности — в global.css (блок «Движение»). При «уменьшить движение» ничего не анимируем.
 */
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Карточки и списки, которые появляются по очереди при прокрутке. */
const GROUPS = [
  '.lessons', '.cblocks', '.mats', '.langs', '.why', '.pr-grid', '.pr-list', '.rv-map', '.tcards', '.course-grid', '.pg-cards', '.wlist', '.flips', '.ladder', '.steps',
];

export function initReveal() {
  if (reduced() || !('IntersectionObserver' in window)) return;
  const vh = innerHeight;
  const items: HTMLElement[] = [];
  GROUPS.forEach((sel) => document.querySelectorAll<HTMLElement>(sel).forEach((g) => {
    [...g.children].forEach((el, i) => {
      if (!(el instanceof HTMLElement)) return;
      // только то, что ниже первого экрана: видимое сразу не прячем, чтобы не мигало
      if (el.getBoundingClientRect().top < vh * 0.92) return;
      el.style.setProperty('--i', String(Math.min(i % 8, 6)));
      el.classList.add('rv');
      items.push(el);
    });
  }));
  document.querySelectorAll<HTMLElement>('main section.band h2, main .band > .wrap > h2').forEach((el) => {
    if (el.getBoundingClientRect().top >= vh * 0.92) { el.classList.add('rv'); items.push(el); }
  });
  if (!items.length) return;
  const io = new IntersectionObserver((ents) => ents.forEach((e) => {
    if (!e.isIntersecting) return;
    const el = e.target as HTMLElement;
    el.classList.add('rv-in');
    io.unobserve(el);
    // после появления убираем служебные классы, чтобы не мешать наведению и переходам
    el.addEventListener('transitionend', () => { el.classList.remove('rv', 'rv-in'); el.style.removeProperty('--i'); }, { once: true });
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach((el) => io.observe(el));
}

/** Плавная смена светлой/тёмной темы: мягкое растворение через View Transition, где оно есть. */
export function switchTheme(apply: () => void) {
  const d = document as any;
  if (reduced() || typeof d.startViewTransition !== 'function') { apply(); return; }
  document.documentElement.classList.add('theme-vt');
  const vt = d.startViewTransition(apply);
  vt.finished.finally(() => document.documentElement.classList.remove('theme-vt'));
}

/** Число плавно растёт от 0 до значения. fmt — как показывать (например, n + '%'). */
export function countUp(el: Element | null, to: number, fmt: (n: number) => string = String, ms = 900) {
  if (!el) return;
  if (reduced() || to <= 0) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const ease = (x: number) => 1 - Math.pow(1 - x, 3);
  const tick = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(Math.round(to * ease(k)));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/**
 * Выпадающие меню на <details> (язык сайта, язык в шапке, «Aa · 文», «Поделиться»):
 * открываются туда, где хватает места (вниз или вверх), закрываются по клику снаружи и по Esc.
 */
const DROPS: [string, string][] = [['.sdd', 'ul'], ['.ldd', '.ldd-list'], ['.vmenu', '.vpanel'], ['.shm', '.shm-pop']];
export function initDropdowns() {
  const all: HTMLDetailsElement[] = [];
  DROPS.forEach(([box, panel]) => document.querySelectorAll<HTMLDetailsElement>(`details${box}`).forEach((d) => {
    all.push(d);
    d.addEventListener('toggle', () => {
      if (!d.open) return;
      all.forEach((o) => { if (o !== d && o.open) o.open = false; }); // одно меню за раз
      const p = d.querySelector<HTMLElement>(panel);
      if (!p) return;
      d.classList.remove('up');
      p.style.maxHeight = '';
      const s = d.querySelector('summary')!.getBoundingClientRect();
      const bar = document.querySelector<HTMLElement>('.bbar');
      const bottom = innerHeight - (bar && getComputedStyle(bar).display !== 'none' ? bar.offsetHeight : 0) - 8;
      const top = (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0) + 8;
      const need = p.scrollHeight + 8;
      const below = bottom - s.bottom - 6;
      const above = s.top - 6 - top;
      // вниз, если помещается; иначе туда, где больше места (с прокруткой внутри, если не помещается нигде)
      const up = need > below && above > below;
      d.classList.toggle('up', up);
      const room = up ? above : below;
      if (need > room) p.style.maxHeight = Math.max(160, room) + 'px';
    });
  }));
  document.addEventListener('click', (e) => all.forEach((d) => { if (d.open && !d.contains(e.target as Node)) d.open = false; }));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    all.forEach((d) => { if (d.open) { d.open = false; d.querySelector('summary')?.focus(); } });
  });
}
