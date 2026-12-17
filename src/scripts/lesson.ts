/* Интерактив урока: карточки, тесты, пары, набор хангылем, грамматика, озвучка, таймер, прогресс.
   Данные приходят из <script id="lesson-data"> (урок в JSON + строки интерфейса). */
import { hzOf } from '../lib/hz';
import { markToday, streak } from './progress';
import { confetti } from './confetti';
import { logAttempt, enrollWords, trackTime } from './stats';
import { getOpt } from './shell';
import { ph } from '../lib/ph';

export function initLesson() {
  const dataEl = document.getElementById('lesson-data');
  if (!dataEl) return;
  const D = JSON.parse(dataEl.textContent || '{}');
  const L: string = D.lang;
  const U: Record<string, any> = D.ui;
  const LES = D.lesson;
  const t = (k: string): string => U[k] ?? k;
  const A = (o: any): string => ph(o ? (o[L] ?? o.en ?? o.ru ?? '') : '', L as any);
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
  const opt = getOpt();
  const known = new Set<string>(LS.get('known', []));
  const done: Record<string, boolean> = LS.get('done', {});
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
  // язык курса для озвучки: data-voice у #lesson (ko-KR, ja-JP)
  const VOICE = (document.getElementById('lesson')?.dataset.voice || 'ko-KR');
  const LANGTAG = VOICE.slice(0, 2);
  const VRE = new RegExp('^' + VOICE.slice(0, 2), 'i');
  let koVoice: SpeechSynthesisVoice | null = null, warned = false, playing = false;
  const hasTTS = 'speechSynthesis' in window;
  const pickVoice = () => { if (!hasTTS) return; const vs = speechSynthesis.getVoices(); koVoice = vs.find((v) => VRE.test(v.lang) && /google|natural|online/i.test(v.name)) || vs.find((v) => VRE.test(v.lang)) || null; };
  if (hasTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  const stopQueue = () => { playing = false; $$('.sn.cur').forEach((e) => e.classList.remove('cur')); };
  const say = (text: string, o: { keep?: boolean; pitch?: number; end?: () => void } = {}) => {
    if (!hasTTS) { toast(t('noVoice')); return; }
    if (!o.keep) { speechSynthesis.cancel(); stopQueue(); }
    const u = new SpeechSynthesisUtterance(text.replace(/[○]/g, ''));
    u.lang = VOICE; if (koVoice) u.voice = koVoice;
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
    if (deck.pos >= deck.order.length) { e.innerHTML = bar + `<div style="text-align:center;padding:30px"><p style="font-size:22px;font-weight:700">${t('f_end')}${deck.kn} / ${deck.order.length}</p><button class="btn" data-act="dagain">${t('f_again')}</button></div>`; return; }
    const w = W[deck.order[deck.pos]];
    const front = deck.mode === 'hz' && w.trad ? `<div class="hz">${hzOf(w)}</div><div class="py">${w.pinyin}</div><div class="hint">${t('guess_ko')}</div>`
      : deck.mode === 'hz' ? `<div class="q">${esc(A(w.meaning))}</div>${badge(w, ' style="background:rgba(255,255,255,.18);color:#fff"')}`
      : `<div class="koq" lang="${LANGTAG}">${w.ko}</div><div class="hint">${t('f_tap')}</div>`;
    e.innerHTML = bar + `<div class="card3d"><div class="fc${deck.flip ? ' fl' : ''}" data-act="flip" role="button" tabindex="0" aria-label="${t('f_tap')}">
    <div class="face front">${front}</div>
    <div class="face back"><div class="kob" lang="${LANGTAG}">${w.ko}</div><div class="rom">${w.rom}</div>${w.trad ? `<div style="font-size:30px">${hzOf(w)} <span class="py">${w.pinyin}</span></div>` : badge(w)}
    <div class="mean">${esc(A(w.meaning))}</div>${w.warning ? `<div class="warn">⚠ ${esc(A(w.warning))}</div>` : ''}</div></div></div>
    <div class="fbtns"><button class="btn sec bad" data-act="dno">${t('f_dont')}</button><button class="say" data-act="say" data-t="${w.ko}" aria-label="${w.ko}">${SPK}</button><button class="btn ok" data-act="dyes">${t('f_know')}</button></div>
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
    if (Q.i >= Q.qs.length) { const sc = Q.res.filter(Boolean).length; e.innerHTML = `<p style="font-size:24px;font-weight:700">${t('res')}${sc} / ${Q.qs.length}</p>${dots}<div class="btns"><button class="btn" data-act="qagain" data-q="${id}">${t('again')}</button></div>`; return; }
    const q = Q.qs[Q.i], w = q.w, ans = Q.res[Q.i];
    let head: string, lab: (o: any) => string;
    if (q.type === 'hz') { head = `${t('q_hz')}<big>${hzOf(w)}</big><span class="py">${w.pinyin}</span>`; lab = (o) => o.ko; }
    else if (q.type === 'mean') { head = `${t('q_mean')}<big class="ko">${w.ko}</big>`; lab = (o) => esc(A(o.meaning)); }
    else { head = `${t('q_ko')}<big style="font-size:30px">${esc(A(w.meaning))}</big>`; lab = (o) => o.ko; }
    const isKo = q.type !== 'mean';
    e.innerHTML = `<div class="qq">${head}</div><div class="opts">${q.opts.map((o, j) => `<button class="opt${isKo ? ' ko' : ''}${ans !== undefined ? (o === w ? ' ok' : q.pick === j ? ' bad' : '') : ''}" data-act="qans" data-q="${id}" data-j="${j}"${ans !== undefined ? ' disabled' : ''}>${lab(o)}</button>`).join('')}</div>
    <div class="fb ${ans === true ? 'ok' : ans === false ? 'bad' : ''}">${ans === true ? t('right') : ans === false ? t('wrong') + (isKo ? w.ko : esc(A(w.meaning))) + ' · ' + w.ko : ''}</div>
    <div class="qnav">${dots}${ans !== undefined ? `<button class="btn" data-act="qnext" data-q="${id}">${t('next')}</button>` : ''}</div>`;
  };

  /* ---------- pairs 漢字 ↔ 한글 ---------- */
  const pairs = { items: [] as any[], right: [] as any[], sel: null as number | null, ok: new Set<string>() };
  const newPairs = () => { pairs.items = shuf(SINO).slice(0, 6); pairs.right = shuf(pairs.items); pairs.sel = null; pairs.ok = new Set(); };
  const drawPairs = () => {
    const e = $('#pairs'); if (!e) return;
    if (pairs.ok.size === pairs.items.length) { e.innerHTML = `<p style="font-size:22px;font-weight:700;color:var(--ok)">${t('p_done')}</p><button class="btn" data-act="pagain">${t('again')}</button>`; return; }
    e.innerHTML = `<div class="pairs"><div>${pairs.items.map((w, i) => `<button class="pb ${LEARN ? 'pm' : 'tc'}${pairs.ok.has(w.ko) ? ' done' : ''}${pairs.sel === i ? ' sel' : ''}" data-act="pl" data-i="${i}"${pairs.ok.has(w.ko) ? ' disabled' : ''}>${LEARN ? esc(A(w.meaning)) : hzOf(w)}</button>`).join('')}</div>
    <div>${pairs.right.map((w, i) => `<button class="pb ko${pairs.ok.has(w.ko) ? ' done' : ''}" data-act="pr" data-i="${i}"${pairs.ok.has(w.ko) ? ' disabled' : ''}>${w.ko}</button>`).join('')}</div></div>`;
  };

  /* ---------- write in Hangul ---------- */
  const SYLX = LANGTAG === 'ja' ? [...'あいうえおかきくけこさしすせそたてとなにのはまみもやよらりるわん'] : ['수', '민', '가', '국', '한', '생', '사', '인', '원', '대', '리', '본'];
  const build = { items: [] as any[], i: 0, chips: [] as string[], used: [] as number[], st: null as string | null, score: 0 };
  const prepBuild = () => { const w = build.items[build.i]; if (!w) return; const sy = [...w.ko]; const ex = shuf(SYLX.filter((s) => !sy.includes(s))).slice(0, 3); build.chips = shuf([...sy, ...ex]); build.used = []; build.st = null; };
  const newBuild = () => { build.items = shuf(W.filter((w) => [...w.ko].length <= (LANGTAG === 'ja' ? 4 : 3))).slice(0, 6); build.i = 0; build.score = 0; prepBuild(); };
  const drawBuild = () => {
    const e = $('#build'); if (!e) return;
    if (build.i >= build.items.length) { e.innerHTML = `<p style="font-size:24px;font-weight:700">${t('res')}${build.score} / ${build.items.length}</p><button class="btn" data-act="bagain">${t('again')}</button>`; return; }
    const w = build.items[build.i];
    e.innerHTML = `<div class="qq">${w.trad ? `<big>${hzOf(w)}</big><span class="py">${w.pinyin}</span> · ` : ''}<b>${esc(A(w.meaning))}</b></div>
    <input class="inp" id="binp" lang="${LANGTAG}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${t('b_t')}" value="">
    <div class="chips">${build.chips.map((c, i) => `<button class="sy" data-act="sy" data-i="${i}"${build.used.includes(i) ? ' disabled' : ''}>${c}</button>`).join('')}</div>
    <div class="btns" style="margin-top:4px"><button class="btn" data-act="bchk">${t('chk')}</button><button class="btn sec" data-act="bclr">${t('clr')}</button><button class="btn sec" data-act="bskip">${t('skip')}</button></div>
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
      return `<div class="sn" style="grid-template-columns:minmax(0,1fr)">${f.hint ? `<small class="fhint">${esc(A(f.hint))}</small>` : ''}<div class="kl" lang="${LANGTAG}">${p1}<span style="color:${a ? (a === f.answer ? 'var(--ok)' : 'var(--bad)') : 'var(--mute)'}">${a ? f.answer : '＿＿'}</span>${p2}</div>
      <div class="chips" style="margin:4px 0">${f.options.map((o: string) => `<button class="sy" style="padding:0 14px" data-act="fans" data-i="${i}" data-v="${o}"${a ? ' disabled' : ''}>${o}</button>`).join('')}</div>
      ${a ? `<div class="fb ${a === f.answer ? 'ok' : 'bad'}" style="margin:0">${a === f.answer ? t('right') : t('wrong') + f.answer} · ${esc(A(f.why))}</div>` : ''}</div>`;
    }).join('')}</div><div class="btns"><button class="btn sec" data-act="fagain">${t('again')}</button></div>`;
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
    }).join('')}</div><div class="btns"><button class="btn sec" data-act="rvagain">${t('again')}</button></div>`;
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

  /* ---------- буквы блока 0: показ по 2–3 → два вопроса только по показанному → «знаю / ещё нет» ---------- */
  const LG: any[] = LES.letters || [];
  const LI: any[] = LG.flatMap((g) => g.items);
  const isKo = (s: string) => /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u3040-\u30ff\u4e00-\u9fff]/.test(s);
  const lkey = (it: any) => 'abc:' + it.ch + ':' + it.rom;
  // вопросы группы: из данных урока или собираем сами (варианты только из уже показанных букв)
  const autoTasks = (gi: number) => {
    const items: any[] = LG[gi].items; const seen: any[] = LG.slice(0, gi).flatMap((g) => g.items);
    const chs = new Set(items.map((x) => x.ch));
    const extra = shuf(seen.filter((x) => !chs.has(x.ch) && !items.some((y) => y.rom === x.rom)));
    const pad3 = (own: string[], more: string[]) => shuf([...own, ...more.filter((x) => !own.includes(x))].slice(0, Math.max(3, own.length)));
    const [a, b] = shuf(items); const b2 = b || a;
    return [
      { prompt: t('abc_q1').replace('{r}', a.rom), say: a.say, options: pad3(items.map((x) => x.ch), [...new Set(extra.map((x) => x.ch))]), answer: a.ch, why: `${a.rom} — ${A(a.hint)}` },
      { prompt: t('abc_q2').replace('{c}', b2.ch), options: pad3(items.map((x) => x.rom), extra.map((x) => x.rom)), answer: b2.rom, sayAfter: b2.say, why: `${b2.ch} — ${A(b2.hint)}` },
    ];
  };
  const abc = {
    p: 0, tasks: LG.map((g, i) => (g.tasks?.length ? g.tasks.map((q: any) => ({ ...q, prompt: A(q.prompt), why: A(q.why), options: shuf(q.options) })) : autoTasks(i))),
    ans: LG.map(() => ({} as Record<number, string>)),
    deck: [] as any[], pos: 0, flip: false, res: {} as Record<string, boolean>,
  };
  const newAbcDeck = (only = false) => { const ls = only ? LI.filter((x) => !known.has(lkey(x))) : LI; abc.deck = ls.length ? ls : LI; abc.pos = 0; abc.flip = false; abc.res = {}; };
  const abcCard = (it: any, i: number) => `<div class="abc-card" style="--i:${i}">
      <div class="abc-top"><span class="abc-ch ko${[...it.ch].length > 1 ? ' w' : ''}">${esc(it.ch)}</span><button class="say" data-act="say" data-t="${esc(it.say || it.ch)}" aria-label="${t('abc_listen')} ${esc(it.ch)}">${SPK}</button></div>
      <div class="abc-rom">${esc(it.rom)}</div>
      ${it.hint ? `<p class="abc-hint">${esc(A(it.hint))}</p>` : ''}
      ${it.img ? `<p class="abc-img">${esc(A(it.img))}</p>` : ''}
      ${it.ex ? `<div class="abc-ex"><span class="ko">${esc(it.ex)}</span>${it.exRom ? ` <span class="rom">${esc(it.exRom)}</span>` : ''}${it.exTr ? ` · ${esc(A(it.exTr))}` : ''}</div>` : ''}
    </div>`;
  const abcLabel = (g: any) => g.items.map((x: any) => x.ch).join(' ');
  const drawAbc = (anim = false) => {
    const e = $('#abc'); if (!e || !LG.length) return;
    const last = abc.p >= LG.length;
    const doneG = (i: number) => abc.tasks[i].every((_: any, j: number) => abc.ans[i][j] !== undefined);
    const nav = `<div class="abc-nav" role="tablist">${LG.map((g, i) => `<button class="chip${i === abc.p ? ' on' : ''}${doneG(i) ? ' dn' : ''}" data-act="abcgo" data-p="${i}" role="tab" aria-selected="${i === abc.p}"><span class="ko">${esc(abcLabel(g))}</span></button>`).join('')}<button class="chip${last ? ' on' : ''}" data-act="abcgo" data-p="${LG.length}" role="tab" aria-selected="${last}">${t('abc_kn_tab')}</button></div>`;
    let body = '';
    if (!last) {
      const g = LG[abc.p], T = abc.tasks[abc.p], ans = abc.ans[abc.p];
      const next = LG[abc.p + 1];
      body = `<p class="abc-step">${t('abc_part').replace('{n}', String(abc.p + 1)).replace('{m}', String(LG.length))}</p>
      ${g.note ? `<p class="abc-note">${esc(A(g.note))}</p>` : ''}
      <div class="abc-cards">${g.items.map(abcCard).join('')}</div>
      <h3 class="abc-h">${t('abc_check')}</h3>
      <div class="sents">${T.map((q: any, j: number) => {
        const a = ans[j];
        return `<div class="sn rvq abc-q" style="grid-template-columns:minmax(0,1fr)"><div class="abc-qh"><b class="rvp">${esc(q.prompt)}</b>${q.say ? `<button class="say" data-act="say" data-t="${esc(q.say)}" aria-label="${t('abc_listen')}">${SPK}</button>` : ''}</div>
        <div class="opts">${q.options.map((o: string) => `<button class="opt${isKo(o) ? ' ko' : ''}${a !== undefined ? (o === q.answer ? ' ok' : a === o ? ' bad' : '') : ''}" data-act="abcans" data-j="${j}" data-v="${esc(o)}"${a !== undefined ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>
        ${a !== undefined ? `<div class="fb ${a === q.answer ? 'ok' : 'bad'}" style="margin:0">${a === q.answer ? t('right') : t('wrong') + esc(q.answer)}${q.why ? ' · ' + esc(q.why) : ''}</div>` : ''}</div>`;
      }).join('')}</div>
      <div class="btns abc-go">${abc.p > 0 ? `<button class="btn sec" data-act="abcgo" data-p="${abc.p - 1}">← ${esc(abcLabel(LG[abc.p - 1]))}</button>` : ''}<button class="btn${doneG(abc.p) ? ' pulse' : ''}" data-act="abcgo" data-p="${abc.p + 1}">${next ? `${t('next')}: <span class="ko">${esc(abcLabel(next))}</span>` : t('abc_kn_tab')} →</button></div>`;
    } else if (abc.pos < abc.deck.length) {
      const it = abc.deck[abc.pos];
      body = `<h3 class="abc-h">${t('abc_kt')}</h3><p class="sub">${t('abc_kp')}</p>
      <div class="card3d abc-fc"><div class="fc${abc.flip ? ' fl' : ''}" data-act="abcflip" role="button" tabindex="0" aria-label="${t('f_tap')}">
        <div class="face front"><div class="abc-big ko${[...it.ch].length > 1 ? ' w' : ''}">${esc(it.ch)}</div><div class="hint">${t('abc_tap')}</div></div>
        <div class="face back"><div class="kob">${esc(it.ch)}</div><div class="abc-rom">${esc(it.rom)}</div>${it.hint ? `<div class="mean">${esc(A(it.hint))}</div>` : ''}${it.ex ? `<div class="rom"><span class="ko">${esc(it.ex)}</span>${it.exTr ? ' · ' + esc(A(it.exTr)) : ''}</div>` : ''}</div>
      </div></div>
      <div class="fbtns"><button class="btn sec bad" data-act="abcno">${t('abc_no')}</button><button class="say" data-act="say" data-t="${esc(it.say || it.ch)}" aria-label="${t('abc_listen')}">${SPK}</button><button class="btn ok" data-act="abcyes">${t('abc_yes')}</button></div>
      <div class="count">${abc.pos + 1} / ${abc.deck.length}</div>`;
    } else {
      const no = abc.deck.filter((x) => !abc.res[lkey(x)]); const k = abc.deck.length - no.length;
      body = `<div class="abc-end"><p class="abc-score">${t('abc_res').replace('{k}', String(k)).replace('{n}', String(abc.deck.length))}</p>
      ${no.length ? `<p class="sub">${t('abc_rest')}</p><div class="abc-chips">${no.map((x) => `<button class="chip ko" data-act="abcgo" data-p="${LG.findIndex((g) => g.items.includes(x))}">${esc(x.ch)} <span class="rom">${esc(x.rom)}</span></button>`).join('')}</div>` : `<p class="fb ok">${t('abc_all')}</p>`}
      <div class="btns">${no.length ? `<button class="btn" data-act="abcrep">${t('abc_rep')}</button>` : ''}<button class="btn sec" data-act="abcdeck">${t('again')}</button></div></div>`;
    }
    e.innerHTML = nav + `<div class="abc-body${anim ? ' abc-in' : ''}">${body}</div>`;
  };
  const abcGo = (p: number) => {
    const goingDeck = p >= LG.length && abc.p < LG.length;
    abc.p = Math.max(0, Math.min(p, LG.length)); if (goingDeck) newAbcDeck();
    drawAbc(true); const e = $('#abc'); if (e && e.getBoundingClientRect().top < 120) e.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const abcMark = (yes: boolean) => {
    const it = abc.deck[abc.pos]; if (!it) return; abc.res[lkey(it)] = yes;
    if (yes) known.add(lkey(it)); else known.delete(lkey(it)); LS.set('known', [...known]); rec('snd', yes, it.ch);
    abc.pos++; abc.flip = false; drawAbc(true); if (abc.pos >= abc.deck.length && abc.deck.every((x) => abc.res[lkey(x)])) confetti();
  };

  /* ---------- review schedule ---------- */
  const drawSched = () => {
    const e = $('#sched'); if (!e) return; const f = LS.get('finished', null); if (!f) { e.innerHTML = ''; return; }
    const [y, m, d] = f.split('-').map(Number); const fmt = new Intl.DateTimeFormat(D.locale || 'en', { day: 'numeric', month: 'short' });
    e.innerHTML = `<p class="fb ok">${t('w_saved')}</p><h3>${t('w_sched')}</h3><div class="sched">${[1, 3, 7, 14, 30].map((n) => `<div><b>${fmt.format(new Date(y, m - 1, d + n))}</b><small>+${n} ${t('day')}</small></div>`).join('')}</div>`;
  };

  /* ---------- шаги урока: оболочка (shell.ts) отмечает пройденное ---------- */
  let actx: AudioContext | undefined;
  const beep = () => { try { actx = actx || new (window.AudioContext || (window as any).webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.15, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.6); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.6); } catch (e) {} };
  const fmtT = (s: number) => pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  window.addEventListener('lvc:stepdone', (e) => { const id = (e as CustomEvent).detail; done[id] = true; if (id === 'text') rec('read', true); if (id === 'dlg') rec('dlg', true); });
  window.addEventListener('lvc:step', () => { if (hasTTS) speechSynthesis.cancel(); stopQueue(); });
  window.addEventListener('lvc:opt', (e) => Object.assign(opt, (e as CustomEvent).detail));

  let restH: any = null;
  const restRun = () => {
    const rb = BLOCKS.find((b) => b.id === 'rest'); let s = (rb ? rb.minutes : 5) * 60; clearInterval(restH); const c = $('#restclk');
    restH = setInterval(() => { s--; if (c) c.textContent = fmtT(Math.max(s, 0)); if (s <= 0) { clearInterval(restH); beep(); } }, 1000);
  };

  const finish = () => { const n = $<HTMLTextAreaElement>('#notes'); if (n) LS.set('notes', n.value); LS.set('finished', ymd(new Date())); enrollWords(W.map((w) => w.ko)); window.dispatchEvent(new CustomEvent('lvc:mark', { detail: 'wrap' })); window.dispatchEvent(new CustomEvent('lvc:finished')); drawSched(); confetti(); setTimeout(() => toast(t('fin_toast')), 2600); };

  /* ---------- events ---------- */
  document.addEventListener('keydown', (ev) => {
    const el = ev.target as HTMLElement;
    if (ev.key === 'Enter' && el.id === 'binp') { ev.preventDefault(); checkBuild(); }
    if ((ev.key === 'Enter' || ev.key === ' ') && el.dataset && el.dataset.act === 'flip') { ev.preventDefault(); deck.flip = !deck.flip; el.classList.toggle('fl', deck.flip); }
    if ((ev.key === 'Enter' || ev.key === ' ') && el.dataset && el.dataset.act === 'abcflip') { ev.preventDefault(); el.click(); }
  });
  document.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!el) return; const a = el.dataset.act, d = el.dataset;
    if (a !== 'say' && markToday()) setTimeout(() => toast(t('streak_toast') + streak() + ' ' + t('streak_d')), 400);
    switch (a) {
      case 'say': say(d.t || ''); break;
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
      case 'abcgo': abcGo(+d.p!); break;
      case 'abcans': { const j = +d.j!, A2 = abc.ans[abc.p]; if (A2[j] !== undefined) break; const q = abc.tasks[abc.p][j]; A2[j] = d.v!; rec('snd', d.v === q.answer); drawAbc(); const s2 = q.say || q.sayAfter || (isKo(q.answer) ? q.answer.replace(/[\[\]…]/g, '') : ''); if (s2) say(s2); break; }
      case 'abcflip': abc.flip = !abc.flip; el.classList.toggle('fl', abc.flip); if (abc.flip) say(abc.deck[abc.pos]?.say || ''); break;
      case 'abcyes': abcMark(true); break;
      case 'abcno': abcMark(false); break;
      case 'abcrep': newAbcDeck(true); drawAbc(true); break;
      case 'abcdeck': newAbcDeck(); drawAbc(true); break;
      case 'rest': restRun(); break;
      case 'finish': finish(); break;
    }
  });

  /* «Завершить» в оболочке = сохранить итог урока */
  window.addEventListener('lvc:finish', () => finish());
  /* ---------- init ---------- */
  drawList();
  newDeck(false); newPairs(); newBuild();
  drawDeck(); drawQuiz('quiz'); drawQuiz('quiz2'); drawPairs(); drawBuild(); drawFill(); drawRev(); drawSnd(); drawSched(); drawAbc();
  const n = $<HTMLTextAreaElement>('#notes');
  if (n) { n.value = LS.get('notes', ''); n.addEventListener('input', () => LS.set('notes', n.value)); }

  /* после синхронизации с аккаунтом подтягиваем объединённый прогресс */
  window.addEventListener('lvc:synced', () => {
    Object.assign(done, LS.get('done', {}));
    LS.get('known', []).forEach((k: string) => known.add(k));
    if (n && !n.value) n.value = LS.get('notes', '');
    drawList(); drawDeck(); drawSched();
  });
}
