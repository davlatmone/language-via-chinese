/* Урок-выжимка: вспоминание слов, итоговый тест с разбором ошибок, самопроверка, озвучка, отметки блоков.
   Данные приходят из <script id="review-data">. */
import { hzOf } from '../lib/hz';
import { markToday } from './progress';
import { confetti } from './confetti';
import { logAttempt, enrollWords, trackTime } from './stats';

export function initReview() {
  const el = document.getElementById('review-data');
  if (!el) return;
  const D = JSON.parse(el.textContent || '{}');
  const U: Record<string, any> = D.ui;
  const t = (k: string): string => U[k] ?? k;
  const fill = (s: string, o: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T | null;
  const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
  const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  const shuf = <T,>(a: T[]) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtT = (s: number) => pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  const W: any[] = D.words;
  const ID: string = D.id;
  trackTime();

  /* ---------- хранилище (те же ключи, что у уроков: lvc_<id>_*) ---------- */
  const P = `lvc_${ID}_`;
  const get = (k: string, d: any, g = false) => { try { const v = localStorage.getItem((g ? 'lvc_' : P) + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k: string, v: any, g = false) => { try { localStorage.setItem((g ? 'lvc_' : P) + k, JSON.stringify(v)); } catch (e) {} if (!g && k !== 'blocks') window.dispatchEvent(new CustomEvent('lvc:progress')); };
  const opt = Object.assign({ py: true, rom: true, tr: true, hz: false }, get('opt', {}, true));
  const done: Record<string, boolean> = get('done', {});
  set('blocks', D.blocks.length);

  let toastT: any;
  const toast = (m: string) => { const e = $('#toast'); if (!e) return; e.textContent = m; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3800); };

  /* ---------- озвучка ---------- */
  const hasTTS = 'speechSynthesis' in window;
  let koVoice: SpeechSynthesisVoice | null = null, playing = false;
  const pick = () => { if (!hasTTS) return; const vs = speechSynthesis.getVoices(); koVoice = vs.find((v) => /^ko/i.test(v.lang) && /google|natural|online/i.test(v.name)) || vs.find((v) => /^ko/i.test(v.lang)) || null; };
  if (hasTTS) { pick(); speechSynthesis.onvoiceschanged = pick; }
  const stopQ = () => { playing = false; $$('.sn.cur').forEach((e) => e.classList.remove('cur')); };
  const say = (text: string, o: { keep?: boolean; pitch?: number; end?: () => void } = {}) => {
    if (!hasTTS) { toast(t('noVoice')); return; }
    if (!o.keep) { speechSynthesis.cancel(); stopQ(); }
    const u = new SpeechSynthesisUtterance(text.replace(/[○]/g, ''));
    u.lang = 'ko-KR'; if (koVoice) u.voice = koVoice; u.rate = 0.88; u.pitch = o.pitch || 1; if (o.end) u.onend = o.end;
    speechSynthesis.speak(u);
  };
  const playList = (sel: string, pitchOf?: (e: HTMLElement) => number) => {
    if (!hasTTS) { toast(t('noVoice')); return; }
    speechSynthesis.cancel(); stopQ();
    const items = $$(sel); playing = true; let i = 0;
    const nx = () => {
      $$('.sn.cur').forEach((e) => e.classList.remove('cur'));
      if (!playing || i >= items.length) { playing = false; return; }
      const it = items[i++]; it.classList.add('cur'); it.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      say(it.dataset.k || '', { keep: true, pitch: pitchOf ? pitchOf(it) : 1, end: () => setTimeout(nx, 450) });
    };
    nx();
  };

  /* ---------- настройки показа ---------- */
  const setCls = () => {
    const l = $('#lesson'); if (!l) return;
    l.className = ['rv-page', opt.py ? '' : 'hide-py', opt.rom ? '' : 'hide-rom', opt.tr ? '' : 'hide-tr', opt.hz ? '' : 'hide-hz'].join(' ').trim();
  };
  $$('input[data-act=opt]').forEach((i) => { (i as HTMLInputElement).checked = !!(opt as any)[i.dataset.o!]; });

  /* ---------- отметки блоков ---------- */
  const refreshDone = () => {
    $$('.markd').forEach((b) => { const d = !!done[b.dataset.b!]; b.classList.toggle('dn', d); b.textContent = d ? '✓ ' + t('marked') : t('mark'); });
    $$('#chips .chip').forEach((c) => c.classList.toggle('dn', !!done[c.dataset.b!]));
  };
  const markBlock = (b: string) => { if (!done[b]) { done[b] = true; set('done', done); refreshDone(); } };
  const goto = (id: string) => {
    const e = document.getElementById('b-' + id);
    if (e) e.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  /* ---------- вспоминание слов ---------- */
  const rc = { l: 0, order: [] as number[], i: 0, open: false, ok: 0, bad: [] as number[] };
  const newRc = (only?: number[]) => {
    const ids = only || W.map((_, i) => i).filter((i) => !rc.l || W[i].l === rc.l);
    rc.order = shuf(ids); rc.i = 0; rc.open = false; rc.ok = 0; rc.bad = [];
  };
  const drawRc = () => {
    const e = $('#rcl'); if (!e) return;
    if (rc.i >= rc.order.length) {
      e.innerHTML = `<div class="rc-end"><p class="rc-big">${esc(fill(t('x6_done'), { a: rc.ok, b: rc.order.length }))}</p>
      <div class="btns">${rc.bad.length ? `<button class="btn b" data-act="rcbad">${esc(fill(t('x6_only_bad'), { n: rc.bad.length }))}</button>` : ''}<button class="btn o" data-act="rcagain">${t('x6_again')}</button></div></div>`;
      return;
    }
    const w = W[rc.order[rc.i]];
    const hz = w.trad ? `<div class="rc-hz hl">${hzOf(w)} <span class="py">${esc(w.pinyin)}</span></div>` : '';
    e.innerHTML = `<div class="rc-card${rc.open ? ' open' : ''}">
      <small class="rc-l">${esc(fill(t('x6_lesson'), { n: w.l }))} · ${rc.i + 1} / ${rc.order.length}</small>
      <div class="rc-q">${esc(w.mean)}</div>${hz}
      <div class="rc-hint">${t('x6_q_ko')}</div>
      ${rc.open ? `<div class="rc-a"><span lang="ko">${esc(w.ko)}</span><button class="say" data-act="say" data-t="${esc(w.ko)}" aria-label="${esc(w.ko)}">🔊</button></div><div class="rom rc-r">${esc(w.rom)}</div>
      <div class="fbtns"><button class="btn no" data-act="rcno">${t('x6_forgot')}</button><button class="btn yes" data-act="rcyes">${t('x6_knew')}</button></div>`
      : `<div class="fbtns"><button class="btn b" data-act="rcopen">${t('x6_show')}</button></div>`}
    </div>`;
  };

  /* ---------- итоговый тест ---------- */
  const TQ: any[] = D.test;
  const ts = { ids: [] as number[], i: 0, order: [] as string[][], ans: {} as Record<number, string>, done: false };
  const newTest = (ids?: number[]) => { ts.ids = ids || TQ.map((_, i) => i); ts.i = 0; ts.ans = {}; ts.done = false; ts.order = TQ.map((q) => shuf(q.options)); };
  const lessonUrl = (n: number) => (D.lessons.find((l: any) => l.n === n) || {}).url || '#';
  const drawTest = () => {
    const e = $('#test'); if (!e) return;
    const n = ts.ids.length;
    const dots = `<div class="dots">${ts.ids.map((qi, k) => { const a = ts.ans[qi]; return `<i class="${a === undefined ? '' : a === TQ[qi].options[0] ? 'ok' : 'bad'}${k === ts.i && !ts.done ? ' cur' : ''}"></i>`; }).join('')}</div>`;
    if (ts.done) {
      const wrong = ts.ids.filter((qi) => ts.ans[qi] !== TQ[qi].options[0]);
      const score = n - wrong.length; const pct = score / n;
      const grade = pct >= 0.85 ? 'x6_g_hi' : pct >= 0.6 ? 'x6_g_mid' : 'x6_g_lo';
      e.innerHTML = `<div class="ts-res"><p class="rc-big">${esc(fill(t('x6_res'), { a: score, b: n }))}</p><p>${t(grade)}</p>${dots}</div>
      <h3>${t('x6_err_t')}</h3>
      ${wrong.length ? `<ol class="ts-err">${wrong.map((qi) => { const q = TQ[qi]; return `<li><b>${esc(q.prompt)}</b>${q.ko ? ` <span lang="ko" class="ko">${esc(q.ko)}</span>` : ''}
        <div><span class="bad">✗ ${t('x6_your')}: ${esc(ts.ans[qi])}</span> · <span class="ok">✓ ${t('x6_right')}: ${esc(q.options[0])}</span></div>
        <small>${esc(q.why)} · <a href="${lessonUrl(q.lesson)}">${esc(fill(t('x6_to_lesson'), { n: q.lesson }))} →</a></small></li>`; }).join('')}</ol>` : `<p class="fb ok">${t('x6_err_none')}</p>`}
      <div class="btns">${wrong.length ? `<button class="btn b" data-act="tbad">${t('x6_retry_bad')}</button>` : ''}<button class="btn o" data-act="tagain">${t('x6_retry')}</button></div>`;
      return;
    }
    const qi = ts.ids[ts.i]; const q = TQ[qi]; const a = ts.ans[qi]; const right = q.options[0];
    const isKo = typeof q.options[0] === 'string' && /[가-힣]/.test(q.options[0]);
    e.innerHTML = `<small class="rc-l">${esc(fill(t('x6_q'), { i: ts.i + 1, n }))} · ${esc(fill(t('x6_lesson'), { n: q.lesson }))}</small>
    <div class="qq"><b>${esc(q.prompt)}</b>${q.ko ? `<big class="ko">${esc(q.ko)}</big>` : ''}</div>
    <div class="opts">${ts.order[qi].map((o) => `<button class="opt${isKo ? ' ko ts-ko' : ''}${a !== undefined ? (o === right ? ' ok' : a === o ? ' bad' : '') : ''}" data-act="tans" data-v="${esc(o)}"${a !== undefined ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>
    <div class="fb ${a === undefined ? '' : a === right ? 'ok' : 'bad'}">${a === undefined ? '' : (a === right ? t('right') : t('wrong') + esc(right)) + ' · ' + esc(q.why)}</div>
    <div class="qnav">${dots}${a !== undefined ? `<button class="btn b" data-act="tnext">${t('next')}</button>` : ''}</div>`;
  };

  /* ---------- самопроверка ---------- */
  const selfS: boolean[] = get('self', []);
  const drawSelf = () => {
    $$('input[data-act=selfck]').forEach((i) => { (i as HTMLInputElement).checked = !!selfS[+i.dataset.i!]; });
    const r = $('#selfres'); if (r) r.textContent = fill(t('x6_self_res'), { a: selfS.filter(Boolean).length, b: D.self });
  };
  let selfH: any = null;
  const selfRun = () => {
    let s = 300; clearInterval(selfH); const c = $('#selfclk');
    selfH = setInterval(() => { s--; if (c) c.textContent = fmtT(Math.max(s, 0)); if (s <= 0) { clearInterval(selfH); markBlock('self'); toast('⏱ 5:00'); } }, 1000);
  };
  let restH: any = null;
  const restRun = () => {
    const rb = D.blocks.find((b: any) => b.id === 'rest'); let s = (rb ? rb.minutes : 5) * 60; clearInterval(restH); const c = $('#restclk');
    restH = setInterval(() => { s--; if (c) c.textContent = fmtT(Math.max(s, 0)); if (s <= 0) { clearInterval(restH); markBlock('rest'); } }, 1000);
  };

  /* ---------- события ---------- */
  document.addEventListener('change', (ev) => {
    const i = ev.target as HTMLInputElement; const a = i.dataset && i.dataset.act;
    if (a === 'opt') { (opt as any)[i.dataset.o!] = i.checked; set('opt', opt, true); setCls(); }
    if (a === 'selfck') { selfS[+i.dataset.i!] = i.checked; set('self', selfS); drawSelf(); if (selfS.filter(Boolean).length === D.self) markBlock('self'); }
  });
  document.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return; const a = b.dataset.act, d = b.dataset;
    if (a !== 'goto' && a !== 'say') markToday();
    switch (a) {
      case 'say': say(d.t || ''); break;
      case 'goto': goto(d.b!); break;
      case 'done': done[d.b!] = !done[d.b!]; set('done', done); refreshDone(); break;
      case 'rcl': rc.l = +d.l!; $$('#rcf [data-act=rcl]').forEach((x) => x.classList.toggle('on', x === b)); newRc(); drawRc(); break;
      case 'rcopen': rc.open = true; drawRc(); say(W[rc.order[rc.i]].ko); break;
      case 'rcyes': case 'rcno': {
        const w = W[rc.order[rc.i]]; const ok = a === 'rcyes';
        logAttempt(ID, 'words', ok, w.ko); if (ok) rc.ok++; else rc.bad.push(rc.order[rc.i]);
        rc.i++; rc.open = false; drawRc(); if (rc.i >= rc.order.length) markBlock('words'); break;
      }
      case 'rcbad': newRc(rc.bad.slice()); drawRc(); break;
      case 'rcagain': newRc(); drawRc(); break;
      case 'tans': {
        const qi = ts.ids[ts.i]; if (ts.ans[qi] !== undefined) break; ts.ans[qi] = d.v!;
        const q = TQ[qi]; logAttempt(ID, 'gram', d.v === q.options[0]); drawTest(); break;
      }
      case 'tnext': ts.i++; if (ts.i >= ts.ids.length) { ts.done = true; markBlock('test'); const best = get('best', 0); const sc = ts.ids.filter((qi) => ts.ans[qi] === TQ[qi].options[0]).length; if (ts.ids.length === TQ.length && sc > best) set('best', sc); } drawTest(); $('#test')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); break;
      case 'tbad': newTest(ts.ids.filter((qi) => ts.ans[qi] !== TQ[qi].options[0])); drawTest(); break;
      case 'tagain': newTest(); drawTest(); break;
      case 'playtxt': playList('#txt .sn'); break;
      case 'playdlg': playList('#dlgl .sn', (e) => (e.dataset.s === 'M' ? 0.85 : 1.2)); break;
      case 'stop': if (hasTTS) speechSynthesis.cancel(); stopQ(); break;
      case 'role': {
        const r = d.r || '';
        $$('#roles button').forEach((x) => x.classList.toggle('on', (x.dataset.r || '') === r));
        $$('#dlgl .sn').forEach((s) => { s.classList.toggle('me', !!r && s.dataset.s === r); s.classList.remove('rv'); });
        const h = $('#roleh'); if (h) h.hidden = !r; break;
      }
      case 'reveal': { const s = b.closest<HTMLElement>('.sn'); if (s && s.classList.contains('me')) { s.classList.add('rv'); logAttempt(ID, 'dlg', true); say(s.dataset.k || ''); } break; }
      case 'rest': restRun(); break;
      case 'selfgo': selfRun(); break;
      case 'finish': {
        set('finished', new Date().toISOString().slice(0, 10));
        D.blocks.forEach((x: any) => { done[x.id] = true; }); set('done', done); refreshDone();
        enrollWords(W.map((w) => w.ko)); confetti(); setTimeout(() => toast(t('fin_toast')), 2200); break;
      }
    }
  });

  /* активный раздел при прокрутке */
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { const id = (en.target as HTMLElement).id.slice(2); $$('#chips .chip').forEach((c) => c.classList.toggle('on', c.dataset.b === id)); } }), { rootMargin: '-40% 0px -55% 0px' });
  $$('.blk').forEach((x) => io.observe(x));

  setCls(); refreshDone(); newRc(); drawRc(); newTest(); drawTest(); drawSelf();
}
