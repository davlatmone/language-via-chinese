/* Оболочка урока: один шаг на экране, полоса прогресса, «Назад / Далее / Завершить», клавиши ←/→,
   таймер шага, меню «Вид» (lvc_opt). Пройденные шаги — lvc_<id>_done, число шагов — lvc_<id>_blocks.
   События для скриптов урока:
     lvc:step      {id}  — открыт шаг
     lvc:stepdone  {id}  — шаг отмечен пройденным кнопкой «Далее»
     lvc:finish          — нажата «Завершить»
   Скрипт урока может отметить шаг сам: window.dispatchEvent(new CustomEvent('lvc:mark', { detail: 'test' })). */
import { markToday } from './progress';

type Step = { id: string; title: string; minutes: number; optional?: boolean };

export const getOpt = () => {
  try { return Object.assign({ py: true, rom: true, tr: true, hz: false, script: 'both', slow: false }, JSON.parse(localStorage.getItem('lvc_opt') || '{}')); } catch (e) { return { py: true, rom: true, tr: true, hz: false, script: 'both', slow: false }; }
};

export function initShell() {
  const el = document.getElementById('shell-data');
  if (!el) return;
  const S = JSON.parse(el.textContent || '{}') as { id: string; steps: Step[]; courseUrl: string; nextUrl: string };
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T | null;
  const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
  const P = `lvc_${S.id}_`;
  const get = (k: string, d: any) => { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k: string, v: any) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} window.dispatchEvent(new CustomEvent('lvc:progress')); };
  const emit = (n: string, detail?: any) => window.dispatchEvent(new CustomEvent(n, { detail }));
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (s: number) => pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  const next = $<HTMLButtonElement>('#sNext')!, prev = $<HTMLButtonElement>('#sPrev')!;

  /* ---------- вид: переключатели ---------- */
  const opt = getOpt();
  const applyOpt = () => {
    const l = $('#lesson'); if (!l) return;
    ['py', 'rom', 'tr', 'hz'].forEach((k) => l.classList.toggle('hide-' + k, !opt[k]));
    l.classList.toggle('only-tc', opt.script === 'tc'); l.classList.toggle('only-sc', opt.script === 'sc');
    $$('input[data-opt]').forEach((i) => { (i as HTMLInputElement).checked = !!opt[i.dataset.opt!]; });
    $$('[data-script]').forEach((b) => b.classList.toggle('on', b.dataset.script === opt.script));
  };
  const saveOpt = () => { try { localStorage.setItem('lvc_opt', JSON.stringify(opt)); } catch (e) {} applyOpt(); emit('lvc:opt', opt); };
  $$('input[data-opt]').forEach((i) => i.addEventListener('change', () => { opt[i.dataset.opt!] = (i as HTMLInputElement).checked; saveOpt(); }));
  $$('[data-script]').forEach((b) => b.addEventListener('click', () => { opt.script = b.dataset.script; saveOpt(); }));
  document.addEventListener('click', (ev) => { const m = $<HTMLDetailsElement>('.vmenu'); if (m && m.open && !m.contains(ev.target as Node)) m.open = false; });

  /* ---------- шаги ---------- */
  let withGram: boolean = get('gram', true);
  const gram = $<HTMLInputElement>('#sGram');
  const active = () => S.steps.filter((s) => withGram || !s.optional);
  const done: Record<string, boolean> = get('done', {});
  const startId = (location.hash.slice(1) || get('step', '')) as string;
  let cur = Math.max(0, active().findIndex((s) => s.id === startId));
  let finished = !!get('finished', null);

  const tm = { left: 0, run: false, h: 0 as any };
  const clock = $('#sClock');
  const drawClock = () => { if (clock) clock.innerHTML = `${tm.run ? '❚❚' : '▶'} <span>${fmt(tm.left)}</span>`; clock?.classList.toggle('on', tm.run); };
  const resetClock = () => { tm.run = false; clearInterval(tm.h); tm.left = (active()[cur]?.minutes || 0) * 60; drawClock(); };
  let actx: AudioContext | undefined;
  const beep = () => { try { actx = actx || new (window.AudioContext || (window as any).webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.15, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.6); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.6); } catch (e) {} };
  clock?.addEventListener('click', () => {
    if (tm.run) { tm.run = false; clearInterval(tm.h); }
    else { tm.run = true; clearInterval(tm.h); tm.h = setInterval(() => { tm.left--; if (tm.left <= 0) { tm.left = 0; tm.run = false; clearInterval(tm.h); beep(); next.classList.add('pulse'); } drawClock(); }, 1000); }
    drawClock();
  });

  let shown = '';
  const draw = (dir = 0) => {
    const A = active(); const s = A[cur];
    $$('#steps > .lstep').forEach((sec) => {
      const on = sec.dataset.step === s.id;
      sec.hidden = !on;
      // плавная смена шага: новый шаг въезжает с той стороны, куда идём (Далее → справа, Назад → слева)
      if (on && shown && shown !== s.id) {
        sec.style.setProperty('--dir', String(dir || 1));
        sec.classList.remove('enter'); void sec.offsetWidth; sec.classList.add('enter');
      }
    });
    shown = s.id;
    $$('.sseg').forEach((b) => {
      const id = b.dataset.go!; const on = A.some((x) => x.id === id);
      b.hidden = !on; b.classList.toggle('dn', !!done[id]); b.classList.toggle('cur', id === s.id);
      b.setAttribute('aria-current', id === s.id ? 'step' : 'false');
    });
    const num = $('#sNum'); if (num) num.textContent = String(num.dataset.tpl || '').replace('{n}', String(cur + 1)).replace('{m}', String(A.length));
    const mn = $('#sMin'); if (mn) mn.textContent = String(s.minutes);
    const ttl = $('#sTitle'); if (ttl) ttl.textContent = s.title;
    const op = $('#sOpt'); if (op) op.hidden = !s.optional;
    prev.disabled = cur === 0;
    const last = cur === A.length - 1;
    next.classList.remove('pulse');
    next.classList.toggle('fin', last);
    next.textContent = last ? (finished ? next.dataset.after + ' →' : '✓ ' + next.dataset.fin) : next.dataset.next + ' →';
    set('blocks', A.length);
    try { localStorage.setItem(P + 'step', JSON.stringify(s.id)); } catch (e) {}
    if (location.hash.slice(1) !== s.id) history.replaceState(null, '', '#' + s.id);
    resetClock();
    emit('lvc:step', s.id);
  };
  const markDone = (id: string) => { if (!done[id]) { done[id] = true; set('done', done); } $$('.sseg').forEach((b) => b.classList.toggle('dn', !!done[b.dataset.go!])); };
  const go = (i: number, scroll = true) => {
    const A = active(); const was = cur; cur = Math.max(0, Math.min(i, A.length - 1)); draw(Math.sign(cur - was));
    if (scroll) { const bar = $('.sbar'); const y = (bar?.getBoundingClientRect().top || 0) + scrollY - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0); if (scrollY > y) scrollTo({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  };
  const forward = () => {
    const A = active(); const s = A[cur]; markToday();
    if (cur < A.length - 1) { markDone(s.id); emit('lvc:stepdone', s.id); go(cur + 1); return; }
    if (finished) { location.href = S.nextUrl || S.courseUrl; return; }
    markDone(s.id); emit('lvc:stepdone', s.id); emit('lvc:finish'); finished = true; draw();
  };
  next.addEventListener('click', forward);
  prev.addEventListener('click', () => go(cur - 1));
  $$('.sseg').forEach((b) => b.addEventListener('click', () => go(active().findIndex((x) => x.id === b.dataset.go))));
  window.addEventListener('lvc:mark', (e) => markDone((e as CustomEvent).detail));
  window.addEventListener('lvc:finished', () => { finished = true; draw(); });
  window.addEventListener('lvc:goto', (e) => { const i = active().findIndex((x) => x.id === (e as CustomEvent).detail); if (i >= 0) go(i); });
  window.addEventListener('hashchange', () => { const i = active().findIndex((x) => x.id === location.hash.slice(1)); if (i >= 0 && i !== cur) go(i, false); });
  window.addEventListener('lvc:synced', () => { Object.assign(done, get('done', {})); draw(); });
  document.addEventListener('keydown', (ev) => {
    const t = ev.target as HTMLElement;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
    if (ev.key === 'ArrowRight') { ev.preventDefault(); forward(); }
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(cur - 1); }
  });
  if (gram) {
    gram.checked = withGram;
    gram.addEventListener('change', () => { const id = active()[cur].id; withGram = gram.checked; set('gram', withGram); const i = active().findIndex((x) => x.id === id); cur = i >= 0 ? i : Math.min(cur, active().length - 1); draw(); emit('lvc:gram', withGram); });
  }
  applyOpt();
  go(cur, false);
}
