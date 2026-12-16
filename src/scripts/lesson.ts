/* Интерактив урока: карточки, тесты, пары, набор хангылем, грамматика, озвучка, таймер, прогресс.
   Данные приходят из <script id="lesson-data"> (урок в JSON + строки интерфейса). */
import { hzOf } from '../lib/hz';
import { markToday, streak } from './progress';
import { confetti } from './confetti';
import { logAttempt, enrollWords, trackTime } from './stats';

export function initLesson() {
  const dataEl = document.getElementById('lesson-data');
  if (!dataEl) return;
  const D = JSON.parse(dataEl.textContent || '{}');
  const L: string = D.lang;
  const U: Record<string, any> = D.ui;
  const LES = D.lesson;
  const t = (k: string): string => U[k] ?? k;
  const A = (o: any): string => (o ? (o[L] ?? o.en ?? o.ru ?? '') : '');
  const W: any[] = LES.words;
  const LEARN: boolean = !!D.learn; // обычный курс: без иероглифов
  const SINO = LEARN ? W : W.filter((w) => w.trad);
  const badge = (w: any, st = '') => (w.loan ? `<span class="nat"${st}>${t('loan')}</span>` : LEARN ? '' : `<span class="nat"${st}>${t('native')}</span>`);
  const BLOCKS: any[] = LES.blocks;
  const bTitle = (id: string) => (LES.blockTitles?.[id] ? A(LES.blockTitles[id]) : t('b_' + id));

  /* ---------- storage ---------- */
  const P = `lvc_${LES.id}_`;
  const LS = {
    get(k: string, d: any, global = false) { try { const v = localStorage.getItem((global ? 'lvc_' : P) + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k: string, v: any, global = false) { try { localStorage.setItem((global ? 'lvc_' : P) + k, JSON.stringify(v)); } catch (e) {} if (!global && k !== 'blocks') window.dispatchEvent(new CustomEvent('lvc:progress')); },
  };
  const opt = Object.assign({ py: true, rom: true, tr: true, hz: false, script: 'both', slow: false }, LS.get('opt', {}, true));
  const saveOpt = () => LS.set('opt', opt, true);
  const known = new Set<string>(LS.get('known', []));
  const done: Record<string, boolean> = LS.get('done', {});
  let withGram: boolean = LS.get('gram', true);
  // результаты упражнений для страницы «Прогресс»
  const rec = (s: 'words' | 'gram' | 'read' | 'dlg' | 'snd', ok: boolean, w?: string) => logAttempt(LES.id, s, ok, w);
  trackTime();

  /* ---------- helpers ---------- */
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T | null;
  const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
  const shuf = <T,>(a: T[]) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  const SPK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  let toastT: any;
  const toast = (m: string) => { const e = $('#toast'); if (!e) return; e.textContent = m; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3800); };

  /* ---------- speech (Web Speech API, корейский голос) ---------- */
  let koVoice: SpeechSynthesisVoice | null = null, warned = false, playing = false;
  const hasTTS = 'speechSynthesis' in window;
  const pickVoice = () => { if (!hasTTS) return; const vs = speechSynthesis.getVoices(); koVoice = vs.find((v) => /^ko[-_]?/i.test(v.lang) && /google|natural|online/i.test(v.name)) || vs.find((v) => /^ko/i.test(v.lang)) || null; };
  if (hasTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  const stopQueue = () => { playing = false; $$('.sn.cur').forEach((e) => e.classList.remove('cur')); };
  const say = (text: string, o: { keep?: boolean; pitch?: number; end?: () => void } = {}) => {
    if (!hasTTS) { toast(t('noVoice')); return; }
    if (!o.keep) { speechSynthesis.cancel(); stopQueue(); }
    const u = new SpeechSynthesisUtterance(text.replace(/[○]/g, ''));
    u.lang = 'ko-KR'; if (koVoice) u.voice = koVoice;
    u.rate = opt.slow ? 0.6 : 0.88; u.pitch = o.pitch || 1; if (o.end) u.onend = o.end;
    if (!koVoice && !warned && speechSynthesis.getVoices().length) { warned = true; toast(t('noVoice')); }
    speechSynthesis.speak(u);
  };
  const playList = (sel: string, pitchOf?: (e: HTMLElement) => number) => {
    if (!hasTTS) { toast(t('noVoice')); return; }
    speechSynthesis.cancel(); stopQueue();
    const items = $$(sel); playing = true; let i = 0;
    const nx = () => {
      $$('.sn.cur').forEach((e) => e.classList.remove('cur'));
      if (!playing || i >= items.length) { playing = false; return; }
      const el = items[i++]; el.classList.add('cur'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      say(el.dataset.k || '', { keep: true, pitch: pitchOf ? pitchOf(el) : 1, end: () => setTimeout(nx, 450) });
    };
    nx();
  };

  /* ---------- display options ---------- */
  const setLesClass = () => {
    const l = $('#lesson'); if (!l) return;
    l.className = [opt.py ? '' : 'hide-py', opt.rom ? '' : 'hide-rom', opt.tr ? '' : 'hide-tr', opt.hz ? '' : 'hide-hz', opt.script === 'tc' ? 'only-tc' : opt.script === 'sc' ? 'only-sc' : ''].join(' ').trim();
  };
  const syncOptUI = () => {
    $$('input[data-act=opt]').forEach((i) => { (i as HTMLInputElement).checked = !!(opt as any)[i.dataset.o!]; });
    $$('[data-act=script]').forEach((b) => b.classList.toggle('on', b.dataset.s === opt.script));
  };

  /* ---------- word list ---------- */
  const drawList = () => $$('#wlist .wt').forEach((e) => e.classList.toggle('kn', known.has(e.dataset.k!)));

  /* ---------- flashcards ---------- */
  const deck = { mode: 'hz', only: false, order: [] as number[], pos: 0, flip: false, kn: 0 };
  const newDeck = (sh: boolean) => {
    let ws = W.map((_, i) => i); if (deck.only) ws = ws.filter((i) => !known.has(W[i].ko)); if (!ws.length) ws = W.map((_, i) => i);
    deck.order = sh ? shuf(ws) : ws; deck.pos = 0; deck.flip = false; deck.kn = 0;
  };
  const drawDeck = () => {
    const e = $('#deck'); if (!e) return;
    const bar = `<div class="deckbar"><span class="seg"><button data-act="dmode" data-m="hz" class="${deck.mode === 'hz' ? 'on' : ''}">${t(LEARN ? 'f_m1_l' : 'f_m1')}</button><button data-act="dmode" data-m="ko" class="${deck.mode === 'ko' ? 'on' : ''}">${t('f_m2')}</button></span>
    <span class="seg"><button data-act="donly" data-v="0" class="${!deck.only ? 'on' : ''}">${t('f_all')}</button><button data-act="donly" data-v="1" class="${deck.only ? 'on' : ''}">${t('f_unk')} (${W.length - W.filter((w) => known.has(w.ko)).length})</button></span>
    <button class="chip" data-act="dshuf">${t('f_shuf')}</button></div>`;
    if (deck.pos >= deck.order.length) { e.innerHTML = bar + `<div style="text-align:center;padding:30px"><p style="font-size:22px;font-weight:700">${t('f_end')}${deck.kn} / ${deck.order.length}</p><button class="btn b" data-act="dagain">${t('f_again')}</button></div>`; return; }
    const w = W[deck.order[deck.pos]];
    const front = deck.mode === 'hz' && w.trad ? `<div class="hz">${hzOf(w)}</div><div class="py">${w.pinyin}</div><div class="hint">${t('guess_ko')}</div>`
      : deck.mode === 'hz' ? `<div class="q">${esc(A(w.meaning))}</div>${badge(w, ' style="background:rgba(255,255,255,.18);color:#fff"')}`
      : `<div class="koq" lang="ko">${w.ko}</div><div class="hint">${t('f_tap')}</div>`;
    e.innerHTML = bar + `<div class="card3d"><div class="fc${deck.flip ? ' fl' : ''}" data-act="flip" role="button" tabindex="0" aria-label="${t('f_tap')}">
    <div class="face front">${front}</div>
    <div class="face back"><div class="kob" lang="ko">${w.ko}</div><div class="rom">${w.rom}</div>${w.trad ? `<div style="font-size:30px">${hzOf(w)} <span class="py">${w.pinyin}</span></div>` : badge(w)}
    <div class="mean">${esc(A(w.meaning))}</div>${w.warning ? `<div class="warn">⚠ ${esc(A(w.warning))}</div>` : ''}</div></div></div>
    <div class="fbtns"><button class="btn no" data-act="dno">${t('f_dont')}</button><button class="say" data-act="say" data-t="${w.ko}" aria-label="${w.ko}">${SPK}</button><button class="btn yes" data-act="dyes">${t('f_know')}</button></div>
    <div class="count">${deck.pos + 1} / ${deck.order.length} · ${t('f_tap')}</div>`;
  };

  /* ---------- multiple choice ---------- */
  type Q = { w: any; type: string; opts: any[]; pick?: number };
  const mkQuiz = (): Q[] => shuf(W).slice(0, 8).map((w) => {
    const type = w.trad ? ['hz', 'mean', 'ko'][Math.floor(Math.random() * 3)] : ['mean', 'ko'][Math.floor(Math.random() * 2)];
    return { w, type, opts: shuf([w, ...shuf(W.filter((x) => x !== w)).slice(0, 3)]) };
  });
  const quizzes: Record<string, { qs: Q[]; i: number; res: (boolean | undefined)[] }> = { quiz: { qs: mkQuiz(), i: 0, res: [] }, quiz2: { qs: mkQuiz(), i: 0, res: [] } };
  const drawQuiz = (id: string) => {
    const e = $('#' + id); if (!e) return; const Q = quizzes[id];
    const dots = `<div class="dots">${Q.qs.map((_, i) => `<i class="${Q.res[i] === true ? 'ok' : Q.res[i] === false ? 'bad' : ''}${i === Q.i ? ' cur' : ''}"></i>`).join('')}</div>`;
    if (Q.i >= Q.qs.length) { const sc = Q.res.filter(Boolean).length; e.innerHTML = `<p style="font-size:24px;font-weight:700">${t('res')}${sc} / ${Q.qs.length}</p>${dots}<div class="btns"><button class="btn b" data-act="qagain" data-q="${id}">${t('again')}</button></div>`; return; }
    const q = Q.qs[Q.i], w = q.w, ans = Q.res[Q.i];
    let head: string, lab: (o: any) => string;
    if (q.type === 'hz') { head = `${t('q_hz')}<big>${hzOf(w)}</big><span class="py">${w.pinyin}</span>`; lab = (o) => o.ko; }
    else if (q.type === 'mean') { head = `${t('q_mean')}<big class="ko">${w.ko}</big>`; lab = (o) => esc(A(o.meaning)); }
    else { head = `${t('q_ko')}<big style="font-size:30px">${esc(A(w.meaning))}</big>`; lab = (o) => o.ko; }
    const isKo = q.type !== 'mean';
    e.innerHTML = `<div class="qq">${head}</div><div class="opts">${q.opts.map((o, j) => `<button class="opt${isKo ? ' ko' : ''}${ans !== undefined ? (o === w ? ' ok' : q.pick === j ? ' bad' : '') : ''}" data-act="qans" data-q="${id}" data-j="${j}"${ans !== undefined ? ' disabled' : ''}>${lab(o)}</button>`).join('')}</div>
    <div class="fb ${ans === true ? 'ok' : ans === false ? 'bad' : ''}">${ans === true ? t('right') : ans === false ? t('wrong') + (isKo ? w.ko : esc(A(w.meaning))) + ' · ' + w.ko : ''}</div>
    <div class="qnav">${dots}${ans !== undefined ? `<button class="btn b" data-act="qnext" data-q="${id}">${t('next')}</button>` : ''}</div>`;
  };

  /* ---------- pairs 漢字 ↔ 한글 ---------- */
  const pairs = { items: [] as any[], right: [] as any[], sel: null as number | null, ok: new Set<string>() };
  const newPairs = () => { pairs.items = shuf(SINO).slice(0, 6); pairs.right = shuf(pairs.items); pairs.sel = null; pairs.ok = new Set(); };
  const drawPairs = () => {
    const e = $('#pairs'); if (!e) return;
    if (pairs.ok.size === pairs.items.length) { e.innerHTML = `<p style="font-size:22px;font-weight:700;color:var(--ok)">${t('p_done')}</p><button class="btn b" data-act="pagain">${t('again')}</button>`; return; }
    e.innerHTML = `<div class="pairs"><div>${pairs.items.map((w, i) => `<button class="pb ${LEARN ? 'pm' : 'tc'}${pairs.ok.has(w.ko) ? ' done' : ''}${pairs.sel === i ? ' sel' : ''}" data-act="pl" data-i="${i}"${pairs.ok.has(w.ko) ? ' disabled' : ''}>${LEARN ? esc(A(w.meaning)) : hzOf(w)}</button>`).join('')}</div>
    <div>${pairs.right.map((w, i) => `<button class="pb ko${pairs.ok.has(w.ko) ? ' done' : ''}" data-act="pr" data-i="${i}"${pairs.ok.has(w.ko) ? ' disabled' : ''}>${w.ko}</button>`).join('')}</div></div>`;
  };

  /* ---------- write in Hangul ---------- */
  const SYLX = ['수', '민', '가', '국', '한', '생', '사', '인', '원', '대', '리', '본'];
  const build = { items: [] as any[], i: 0, chips: [] as string[], used: [] as number[], st: null as string | null, score: 0 };
  const prepBuild = () => { const w = build.items[build.i]; if (!w) return; const sy = [...w.ko]; const ex = shuf(SYLX.filter((s) => !sy.includes(s))).slice(0, 3); build.chips = shuf([...sy, ...ex]); build.used = []; build.st = null; };
  const newBuild = () => { build.items = shuf(W.filter((w) => w.ko.length <= 3)).slice(0, 6); build.i = 0; build.score = 0; prepBuild(); };
  const drawBuild = () => {
    const e = $('#build'); if (!e) return;
    if (build.i >= build.items.length) { e.innerHTML = `<p style="font-size:24px;font-weight:700">${t('res')}${build.score} / ${build.items.length}</p><button class="btn b" data-act="bagain">${t('again')}</button>`; return; }
    const w = build.items[build.i];
    e.innerHTML = `<div class="qq">${w.trad ? `<big>${hzOf(w)}</big><span class="py">${w.pinyin}</span> · ` : ''}<b>${esc(A(w.meaning))}</b></div>
    <input class="inp" id="binp" lang="ko" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${t('b_t')}" value="">
    <div class="chips">${build.chips.map((c, i) => `<button class="sy" data-act="sy" data-i="${i}"${build.used.includes(i) ? ' disabled' : ''}>${c}</button>`).join('')}</div>
    <div class="btns" style="margin-top:4px"><button class="btn b" data-act="bchk">${t('chk')}</button><button class="btn o" data-act="bclr">${t('clr')}</button><button class="btn o" data-act="bskip">${t('skip')}</button></div>
    <div class="fb" id="bfb"></div><div class="dots" style="margin-top:8px">${build.items.map((_, i) => `<i class="${i < build.i ? 'ok' : ''}${i === build.i ? ' cur' : ''}"></i>`).join('')}</div>`;
  };
  const checkBuild = () => {
    const inp = $<HTMLInputElement>('#binp'); if (!inp || build.st) return; const w = build.items[build.i];
    const ok = inp.value.replace(/\s/g, '') === w.ko.replace(/\s/g, ''); const fb = $('#bfb')!;
    rec('words', ok, w.ko);
    if (ok) { build.score++; build.st = 'ok'; fb.className = 'fb ok'; fb.textContent = t('right') + ' ' + w.ko + ' · ' + w.rom; say(w.ko); setTimeout(() => { build.i++; prepBuild(); drawBuild(); }, 1300); }
    else { fb.className = 'fb bad'; fb.textContent = t('wrong') + w.ko + ' · ' + w.rom; }
  };

  /* ---------- grammar exercise ---------- */
  const FILL: any[] = LES.grammar?.exercise || [];
  const fill: { ans: Record<number, string> } = { ans: {} };
  const drawFill = () => {
    const e = $('#fill'); if (!e) return;
    e.innerHTML = `<div class="sents">${FILL.map((f, i) => {
      const a = fill.ans[i]; const [p1, p2] = f.question.split('__');
      return `<div class="sn" style="grid-template-columns:minmax(0,1fr)">${f.hint ? `<small class="fhint">${esc(A(f.hint))}</small>` : ''}<div class="kl" lang="ko">${p1}<span style="color:${a ? (a === f.answer ? 'var(--ok)' : 'var(--bad)') : 'var(--mute)'}">${a ? f.answer : '＿＿'}</span>${p2}</div>
      <div class="chips" style="margin:4px 0">${f.options.map((o: string) => `<button class="sy" style="padding:0 14px" data-act="fans" data-i="${i}" data-v="${o}"${a ? ' disabled' : ''}>${o}</button>`).join('')}</div>
      ${a ? `<div class="fb ${a === f.answer ? 'ok' : 'bad'}" style="margin:0">${a === f.answer ? t('right') : t('wrong') + f.answer} · ${esc(A(f.why))}</div>` : ''}</div>`;
    }).join('')}</div><div class="btns"><button class="btn o" data-act="fagain">${t('again')}</button></div>`;
  };

  /* ---------- повторение прошлого урока (разминка) ---------- */
  const RV: any[] = LES.review || [];
  const rvq = { order: RV.map((q) => shuf(q.options as string[])), ans: {} as Record<number, string> };
  const drawRev = () => {
    const e = $('#revq'); if (!e) return;
    e.innerHTML = `<div class="sents">${RV.map((q, i) => {
      const a = rvq.ans[i];
      return `<div class="sn rvq" style="grid-template-columns:minmax(0,1fr)"><b class="rvp">${esc(A(q.prompt))}</b>
      <div class="opts">${rvq.order[i].map((o: string) => `<button class="opt ko${a ? (o === q.answer ? ' ok' : a === o ? ' bad' : '') : ''}" data-act="rvans" data-i="${i}" data-v="${esc(o)}"${a ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>
      ${a ? `<div class="fb ${a === q.answer ? 'ok' : 'bad'}" style="margin:0">${a === q.answer ? t('right') : t('wrong') + esc(q.answer)}${q.why ? ' · ' + esc(A(q.why)) : ''}</div>` : ''}</div>`;
    }).join('')}</div><div class="btns"><button class="btn o" data-act="rvagain">${t('again')}</button></div>`;
  };

  /* ---------- sound quiz ---------- */
  const SQ: any[] = LES.soundQuiz || [];
  const snd: { ans: Record<number, string> } = { ans: {} };
  const drawSnd = () => {
    const e = $('#sndq'); if (!e) return;
    e.innerHTML = `<div class="opts" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">${SQ.map((q, i) => {
      const a = snd.ans[i];
      return `<div class="rule" style="text-align:center"><div style="font:600 46px var(--tc)">${q.hanja}</div><div class="py">${q.pinyin}</div>
      <div class="chips" style="justify-content:center">${q.options.map((o: string) => `<button class="sy" style="${a ? (o === q.answer ? 'background:var(--ok);color:#fff' : a === o ? 'background:var(--bad);color:#fff' : '') : ''}" data-act="sans" data-i="${i}" data-v="${o}"${a ? ' disabled' : ''}>${o}</button>`).join('')}</div></div>`;
    }).join('')}</div>`;
  };

  /* ---------- review schedule ---------- */
  const drawSched = () => {
    const e = $('#sched'); if (!e) return; const f = LS.get('finished', null); if (!f) { e.innerHTML = ''; return; }
    const [y, m, d] = f.split('-').map(Number); const fmt = new Intl.DateTimeFormat(D.locale || 'en', { day: 'numeric', month: 'short' });
    e.innerHTML = `<p class="fb ok">${t('w_saved')}</p><h3>${t('w_sched')}</h3><div class="sched">${[1, 3, 7, 14, 30].map((n) => `<div><b>${fmt.format(new Date(y, m - 1, d + n))}</b><small>+${n} ${t('day')}</small></div>`).join('')}</div>`;
  };

  /* ---------- progress marks ---------- */
  const activeBlocks = () => BLOCKS.filter((b) => withGram || !b.optional);
  const refreshDone = () => {
    $$('.markd').forEach((b) => { const d = !!done[b.dataset.b!]; b.classList.toggle('dn', d); b.textContent = d ? '✓ ' + t('marked') : t('mark'); });
    $$('#chips .chip').forEach((c) => c.classList.toggle('dn', !!done[c.dataset.b!]));
    LS.set('blocks', activeBlocks().length);
  };
  const saveDone = () => { LS.set('done', done); refreshDone(); };

  /* ---------- lesson timer 60/90 ---------- */
  const tm = { i: 0, left: 0, run: false, h: 0 as any };
  const fmtT = (s: number) => pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  const totalMin = () => activeBlocks().reduce((s, b) => s + b.minutes, 0);
  const goto = (id: string) => {
    const el = document.getElementById('b-' + id);
    if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $$('#chips .chip').forEach((c) => c.classList.toggle('on', c.dataset.b === id));
  };
  const drawTimer = () => {
    const e = $('#tbar'); if (!e) return; e.hidden = false; const bs = activeBlocks();
    if (tm.i >= bs.length) { e.innerHTML = `<div class="wrap"><div class="row"><span class="nm">${t('tm_end')}</span><button class="t pl" data-act="treset">${t('again')}</button></div></div>`; return; }
    const b = bs[tm.i];
    e.innerHTML = `<div class="segs">${bs.map((x, i) => `<button style="flex:${x.minutes}" class="${x.id === 'rest' ? 'rs' : ''}" data-act="tjump" data-i="${i}" aria-label="${esc(bTitle(x.id))}"><i style="width:${i < tm.i ? 100 : i === tm.i ? 100 * (1 - tm.left / (x.minutes * 60)) : 0}%"></i></button>`).join('')}</div>
    <div class="wrap"><div class="row"><span class="nm">${esc(bTitle(b.id).split(':')[0])}<small>${esc(D.title)} · ${tm.i + 1}/${bs.length}</small></span>
    ${BLOCKS.some((x) => x.optional) ? `<label><input type="checkbox" data-act="tgram"${withGram ? ' checked' : ''}>${t('tm_gram')}</label>` : ''}
    <span class="clk" id="tclk">${fmtT(tm.left)}</span>
    <button class="t pl" data-act="tplay">${tm.run ? t('tm_pause') : t('tm_start')}</button><button class="t nx" data-act="tnext">${t('tm_next')} ›</button></div></div>`;
  };
  let actx: AudioContext | undefined;
  const audio = () => { try { actx = actx || new (window.AudioContext || (window as any).webkitAudioContext)(); } catch (e) {} return actx; };
  const beep = () => { const a = audio(); if (!a) return; try { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.15, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.6); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.6); } catch (e) {} };
  const tick = () => {
    tm.left--;
    if (tm.left <= 0) {
      beep(); const bs = activeBlocks(); done[bs[tm.i].id] = true; tm.i++;
      if (tm.i >= bs.length) { tm.run = false; clearInterval(tm.h); } else { tm.left = bs[tm.i].minutes * 60; goto(bs[tm.i].id); }
      saveDone(); drawTimer(); return;
    }
    const c = $('#tclk'); if (c) c.textContent = fmtT(tm.left);
    const seg = $$('#tbar .segs i')[tm.i]; if (seg) seg.style.width = 100 * (1 - tm.left / (activeBlocks()[tm.i].minutes * 60)) + '%';
  };
  const tPlay = () => { if (tm.run) { tm.run = false; clearInterval(tm.h); } else { tm.run = true; clearInterval(tm.h); tm.h = setInterval(tick, 1000); audio(); } drawTimer(); };
  const tSet = (i: number) => { const bs = activeBlocks(); tm.i = Math.max(0, Math.min(i, bs.length)); if (tm.i < bs.length) { tm.left = bs[tm.i].minutes * 60; goto(bs[tm.i].id); } drawTimer(); };
  const setStartLabel = () => { const b = $('#startBtn'); if (b) b.textContent = `${t('tm_start')} · ${totalMin()} ${t('min')}`; };

  let restH: any = null;
  const restRun = () => {
    const rb = BLOCKS.find((b) => b.id === 'rest'); let s = (rb ? rb.minutes : 5) * 60; clearInterval(restH); const c = $('#restclk');
    restH = setInterval(() => { s--; if (c) c.textContent = fmtT(Math.max(s, 0)); if (s <= 0) { clearInterval(restH); beep(); } }, 1000);
  };

  /* ---------- events ---------- */
  document.addEventListener('change', (ev) => {
    const el = ev.target as HTMLInputElement; const a = el.dataset && el.dataset.act;
    if (a === 'opt') { (opt as any)[el.dataset.o!] = el.checked; saveOpt(); setLesClass(); }
    if (a === 'tgram') { withGram = el.checked; LS.set('gram', withGram); tm.i = 0; tm.left = activeBlocks()[0].minutes * 60; drawTimer(); setStartLabel(); refreshDone(); }
  });
  document.addEventListener('keydown', (ev) => {
    const el = ev.target as HTMLElement;
    if (ev.key === 'Enter' && el.id === 'binp') { ev.preventDefault(); checkBuild(); }
    if ((ev.key === 'Enter' || ev.key === ' ') && el.dataset && el.dataset.act === 'flip') { ev.preventDefault(); deck.flip = !deck.flip; el.classList.toggle('fl', deck.flip); }
  });
  document.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!el) return; const a = el.dataset.act, d = el.dataset;
    if (a !== 'goto' && a !== 'say' && markToday()) setTimeout(() => toast(t('streak_toast') + streak() + ' ' + t('streak_d')), 400);
    switch (a) {
      case 'say': say(d.t || ''); break;
      case 'goto': goto(d.b!); break;
      case 'done': done[d.b!] = !done[d.b!]; saveDone(); if (done[d.b!] && (d.b === 'text' || d.b === 'dlg')) rec(d.b === 'text' ? 'read' : 'dlg', true); break;
      case 'script': opt.script = d.s!; saveOpt(); setLesClass(); syncOptUI(); break;
      case 'flip': deck.flip = !deck.flip; el.classList.toggle('fl', deck.flip); break;
      case 'dmode': deck.mode = d.m!; deck.flip = false; drawDeck(); break;
      case 'donly': deck.only = d.v === '1'; newDeck(false); drawDeck(); break;
      case 'dshuf': case 'dagain': newDeck(true); drawDeck(); break;
      case 'dyes': case 'dno': { const w = W[deck.order[deck.pos]]; rec('words', a === 'dyes', w.ko); if (a === 'dyes') { known.add(w.ko); deck.kn++; } else known.delete(w.ko); LS.set('known', [...known]); deck.pos++; deck.flip = false; drawDeck(); drawList(); break; }
      case 'qans': { const Q = quizzes[d.q!]; const q = Q.qs[Q.i]; if (Q.res[Q.i] !== undefined) break; q.pick = +d.j!; Q.res[Q.i] = q.opts[+d.j!] === q.w; rec('words', Q.res[Q.i], q.w.ko); drawQuiz(d.q!); say(q.w.ko); break; }
      case 'qnext': quizzes[d.q!].i++; drawQuiz(d.q!); break;
      case 'qagain': quizzes[d.q!] = { qs: mkQuiz(), i: 0, res: [] }; drawQuiz(d.q!); break;
      case 'pl': pairs.sel = +d.i!; drawPairs(); break;
      case 'pr': {
        if (pairs.sel == null) break; const l1 = pairs.items[pairs.sel], r = pairs.right[+d.i!];
        rec('words', l1 === r, l1.ko);
        if (l1 === r) { pairs.ok.add(l1.ko); pairs.sel = null; say(l1.ko); drawPairs(); } else { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
        break;
      }
      case 'pagain': newPairs(); drawPairs(); break;
      case 'sy': { const inp = $<HTMLInputElement>('#binp'); if (!inp) break; inp.value += build.chips[+d.i!]; build.used.push(+d.i!); (el as HTMLButtonElement).disabled = true; break; }
      case 'bclr': { const inp = $<HTMLInputElement>('#binp'); if (inp) inp.value = ''; build.used = []; build.st = null; drawBuild(); break; }
      case 'bchk': checkBuild(); break;
      case 'bskip': build.i++; prepBuild(); drawBuild(); break;
      case 'bagain': newBuild(); drawBuild(); break;
      case 'fans': if (fill.ans[+d.i!] === undefined) rec('gram', d.v === FILL[+d.i!].answer); fill.ans[+d.i!] = d.v!; drawFill(); if (d.v === FILL[+d.i!].answer) say(FILL[+d.i!].question.replace('__', d.v)); break;
      case 'fagain': fill.ans = {}; drawFill(); break;
      case 'rvans': { const i = +d.i!; if (rvq.ans[i] !== undefined) break; rvq.ans[i] = d.v!; rec('gram', d.v === RV[i].answer); drawRev(); say(RV[i].answer); break; }
      case 'rvagain': rvq.ans = {}; rvq.order = RV.map((q) => shuf(q.options as string[])); drawRev(); break;
      case 'sans': if (snd.ans[+d.i!] === undefined) rec('snd', d.v === SQ[+d.i!].answer); snd.ans[+d.i!] = d.v!; drawSnd(); say(SQ[+d.i!].answer); break;
      case 'playtxt': rec('read', true); playList('#txt .sn'); break;
      case 'playdlg': playList('#dlgl .sn', (e) => (e.dataset.s === 'M' ? 0.85 : 1.2)); break;
      case 'stop': if (hasTTS) speechSynthesis.cancel(); stopQueue(); break;
      case 'role': {
        const r = d.r || '';
        $$('#roles button').forEach((b) => b.classList.toggle('on', (b.dataset.r || '') === r));
        $$('#dlgl .sn').forEach((s) => { s.classList.toggle('me', !!r && s.dataset.s === r); s.classList.remove('rv'); });
        const h = $('#roleh'); if (h) h.hidden = !r; break;
      }
      case 'reveal': { const s = el.closest<HTMLElement>('.sn'); if (s && s.classList.contains('me')) { s.classList.add('rv'); rec('dlg', true); say(s.dataset.k || ''); } break; }
      case 'rest': restRun(); break;
      case 'finish': { const n = $<HTMLTextAreaElement>('#notes'); if (n) LS.set('notes', n.value); LS.set('finished', ymd(new Date())); enrollWords(W.map((w) => w.ko)); done.wrap = true; saveDone(); drawSched(); confetti(); setTimeout(() => toast(t('fin_toast')), 2600); break; }
      case 'tplay': if (el.id === 'startBtn') { if (!tm.run) tPlay(); goto(activeBlocks()[tm.i] ? activeBlocks()[tm.i].id : BLOCKS[0].id); } else tPlay(); break;
      case 'tnext': { const bs = activeBlocks(); if (bs[tm.i]) { done[bs[tm.i].id] = true; saveDone(); } tSet(tm.i + 1); break; }
      case 'tjump': tSet(+d.i!); break;
      case 'treset': tm.run = false; clearInterval(tm.h); tSet(0); break;
    }
  });

  /* active chip on scroll */
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { const id = (en.target as HTMLElement).id.slice(2); $$('#chips .chip').forEach((c) => c.classList.toggle('on', c.dataset.b === id)); } }), { rootMargin: '-40% 0px -55% 0px' });
  $$('.blk').forEach((b) => io.observe(b));

  /* ---------- init ---------- */
  tm.left = activeBlocks()[0].minutes * 60;
  setLesClass(); syncOptUI(); drawList(); refreshDone(); setStartLabel();
  newDeck(false); newPairs(); newBuild();
  drawDeck(); drawQuiz('quiz'); drawQuiz('quiz2'); drawPairs(); drawBuild(); drawFill(); drawRev(); drawSnd(); drawSched(); drawTimer();
  const n = $<HTMLTextAreaElement>('#notes');
  if (n) { n.value = LS.get('notes', ''); n.addEventListener('input', () => LS.set('notes', n.value)); }

  /* после синхронизации с аккаунтом подтягиваем объединённый прогресс */
  window.addEventListener('lvc:synced', () => {
    Object.assign(done, LS.get('done', {}));
    LS.get('known', []).forEach((k: string) => known.add(k));
    if (n && !n.value) n.value = LS.get('notes', '');
    refreshDone(); drawList(); drawDeck(); drawSched();
  });
}
