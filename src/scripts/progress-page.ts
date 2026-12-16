/* Страница «Мой прогресс»: сводка, совет «что улучшить», слова по интервалам, список уроков, повторение. */
import { countUp } from './motion';
import { streak, studyDays } from './progress';
import { getLog, getSrs, getTime, wordState, dueWords, skillStats, logAttempt, type Skill } from './stats';

type Topic = { n: number; ko: string; title: string; ready: boolean; id?: string; url?: string; blocks?: number; hasGram?: boolean };
type Data = { lang: string; ui: Record<string, string>; course: Topic[]; words: Record<string, { rom: string; hz: string; mean: string; l: string }> };

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const fill = (s: string, o: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));

// какой блок урока тренирует навык
const BLOCK: Record<Skill, string> = { words: 'words', gram: 'gram', read: 'text', dlg: 'dlg', snd: 'warm' };
// навыки с проверкой ответа (у чтения и диалогов считаем только практику)
const SCORED: Skill[] = ['words', 'gram', 'snd'];
const ORDER: Skill[] = ['snd', 'words', 'gram', 'read', 'dlg'];

export function initProgressPage() {
  const el = document.getElementById('pg-data'); if (!el) return;
  const D: Data = JSON.parse(el.textContent || '{}');
  const t = (k: string) => D.ui[k] ?? k;
  const $ = <T extends HTMLElement = HTMLElement>(k: string) => document.querySelector<T>(`[data-k="${k}"]`)!;
  const ready = D.course.filter((x) => x.ready);

  const lessonState = (tp: Topic) => {
    const done = read<Record<string, boolean>>(`lvc_${tp.id}_done`, {});
    const total = +read<number>(`lvc_${tp.id}_blocks`, tp.blocks || 8) || tp.blocks || 8;
    const n = Object.values(done).filter(Boolean).length;
    return { n: Math.min(n, total), total, finished: read<string | null>(`lvc_${tp.id}_finished`, null) };
  };
  const fmtTime = (sec: number) => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} ${t('t_h')} ${m % 60} ${t('min')}` : `${m} ${t('min')}`; };

  function render() {
    const log = getLog(); const srs = getSrs();
    const started = ready.some((tp) => lessonState(tp).n > 0);
    const empty = !log.length && !studyDays().length && !started && !Object.keys(srs).length;
    document.getElementById('pgEmpty')!.hidden = !empty;
    document.getElementById('pgMain')!.hidden = empty;
    if (empty) return;

    // 1. сводка
    const M = D.course.length;
    const states = ready.map((tp) => ({ tp, ...lessonState(tp) }));
    const fin = states.filter((s) => s.finished).length;
    const part = states.reduce((a, s) => a + (s.finished ? 1 : s.n / s.total), 0);
    const pct = Math.round((100 * part) / M);
    const ring = document.querySelector<HTMLElement>('.pg-ring')!;
    requestAnimationFrame(() => ring.style.setProperty('--p', String(pct)));
    countUp($('pct'), pct, (n) => n + '%', 1100);
    $('done').textContent = fill(t('pg_done'), { n: fin, m: M });
    $('left').textContent = fill(t('pg_left'), { k: M - fin });
    countUp($('streak'), streak());
    $('time').textContent = fmtTime(getTime());
    const next = states.find((s) => !s.finished) || states[states.length - 1];
    const cont = $<HTMLAnchorElement>('cont');
    cont.href = next.tp.url!; cont.textContent = fill(t('pg_continue'), { n: next.tp.n }) + ' →';

    // 2. что улучшить: самый слабый навык с проверкой (≥3 ответа, <80%), иначе ещё не тронутый навык
    const st = skillStats(next.tp.id);
    const stAll = skillStats();
    let tip = '', link = next.tp.url!, btn = t('tip_next');
    const weak = SCORED.map((s) => ({ s, ...(stAll[s] || { n: 0, ok: 0 }) })).filter((x) => x.n >= 3).map((x) => ({ ...x, p: Math.round((100 * x.ok) / x.n) })).sort((a, b) => a.p - b.p)[0];
    const untried = ORDER.find((s) => !(st[s]?.n) && (s !== 'gram' || next.tp.hasGram));
    if (weak && weak.p < 80) { tip = fill(t('tip_low'), { skill: t('sk_' + weak.s), p: weak.p, n: next.tp.n }); link = next.tp.url + '#b-' + BLOCK[weak.s]; btn = t('tip_go'); }
    else if (untried) { tip = fill(t('tip_new'), { skill: t('sk_' + untried), n: next.tp.n }); link = next.tp.url + '#b-' + BLOCK[untried]; btn = t('tip_go'); }
    else tip = t('tip_ok');
    $('tip').textContent = tip;
    const tb = $<HTMLAnchorElement>('tipbtn'); tb.href = link; tb.textContent = btn + ' →';

    // 3. слова
    const cnt = { good: 0, learning: 0, forget: 0 };
    for (const it of Object.values(srs)) cnt[wordState(it)]++;
    const all = cnt.good + cnt.learning + cnt.forget || 1;
    (Object.keys(cnt) as (keyof typeof cnt)[]).forEach((k) => { $(k).textContent = String(cnt[k]); });
    $('bg').style.width = (100 * cnt.good) / all + '%'; $('bl').style.width = (100 * cnt.learning) / all + '%'; $('bf').style.width = (100 * cnt.forget) / all + '%';
    const due = dueWords(srs).filter((w) => D.words[w]);
    const rv = $<HTMLButtonElement>('rv');
    rv.disabled = !due.length;
    rv.textContent = due.length ? t('rv_btn') : t('rv_none');
    $('rvnote').textContent = !Object.keys(srs).length ? t('rv_nowords') : due.length ? fill(t('rv_today'), { n: due.length }) : '';

    // 4. уроки
    $('lessons').innerHTML = D.course.map((tp) => {
      if (!tp.ready) return `<div class="ls-row locked"><span class="ls-n">${tp.n}</span><span class="ls-ko" lang="ko">${esc(tp.ko)}</span><span class="ls-tt">${esc(tp.title)}</span><span class="ls-lock" title="${esc(t('locked'))}">🔒</span></div>`;
      const s = lessonState(tp); const sk = skillStats(tp.id);
      let n = 0, ok = 0; for (const k of SCORED) { n += sk[k]?.n || 0; ok += sk[k]?.ok || 0; }
      const acc = n ? Math.round((100 * ok) / n) : null;
      const rows = ORDER.filter((k) => k !== 'gram' || tp.hasGram).map((k) => {
        const v = sk[k]; const p = v && SCORED.includes(k) ? Math.round((100 * v.ok) / v.n) + '%' : v ? '✓ ' + v.n : '—';
        return `<a href="${tp.url}#b-${BLOCK[k]}"><span>${esc(t('sk_' + k))}</span><b>${p}</b></a>`;
      }).join('');
      return `<details class="ls-row"${tp.id === next.tp.id ? ' open' : ''}><summary><span class="ls-n${s.finished ? ' fin' : ''}">${s.finished ? '✓' : tp.n}</span><span class="ls-ko" lang="ko">${esc(tp.ko)}</span><span class="ls-tt">${esc(tp.title)}</span>
        <span class="ls-acc ${acc == null ? '' : acc >= 80 ? 'hi' : acc >= 60 ? 'mid' : 'lo'}">${acc == null ? esc(t('acc_none')) : acc + '% · ' + esc(t('acc'))}</span></summary>
        <div class="ls-body"><div class="ls-bar"><i style="width:${(100 * s.n) / s.total}%"></i></div><small>${esc(fill(t('blocks_n'), { a: s.n, b: s.total }))}</small><div class="ls-sk">${rows}</div><a class="hb line" href="${tp.url}">${esc(fill(t('pg_continue'), { n: tp.n }))} →</a></div></details>`;
    }).join('');
  }

  /* ---------- повторение слов, сроки которых наступили ---------- */
  const dlg = document.getElementById('rv') as HTMLDialogElement;
  const R = { list: [] as string[], i: 0, shown: false, n: 0 };
  const drawRv = () => {
    const card = $('rvcard'), acts = $('rvacts');
    $('rvpos').textContent = R.i < R.list.length ? `${R.i + 1} / ${R.list.length}` : '';
    if (R.i >= R.list.length) {
      card.innerHTML = `<div class="rv-fin">🎉<b>${esc(fill(t('rv_done'), { n: R.n }))}</b></div>`;
      acts.innerHTML = `<button type="button" class="hb main" data-rv="close">${esc(t('rv_close'))}</button>`; return;
    }
    const ko = R.list[R.i]; const w = D.words[ko];
    card.innerHTML = `<b class="rv-ko" lang="ko">${esc(ko)}</b>${R.shown ? `<span class="rv-hz">${esc(w.hz)}</span><span class="rv-rom">${esc(w.rom)}</span><span class="rv-mean">${esc(w.mean)}</span>` : ''}`;
    acts.innerHTML = R.shown
      ? `<button type="button" class="hb line no" data-rv="no">${esc(t('rv_no'))}</button><button type="button" class="hb main" data-rv="yes">${esc(t('rv_yes'))}</button>`
      : `<button type="button" class="hb main" data-rv="show">${esc(t('rv_show'))}</button>`;
  };
  $('rv').addEventListener('click', () => {
    R.list = dueWords().filter((w) => D.words[w]).slice(0, 20); R.i = 0; R.shown = false; R.n = 0;
    drawRv(); dlg.showModal();
  });
  dlg.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rv]'); if (!b) { if (e.target === dlg) dlg.close(); return; }
    const a = b.dataset.rv;
    if (a === 'close') { dlg.close(); return; }
    if (a === 'show') R.shown = true;
    if (a === 'yes' || a === 'no') {
      const ko = R.list[R.i]; const lesson = D.words[ko]?.l || '';
      // logAttempt обновит и интервал слова
      logAttempt(lesson, 'words', a === 'yes', ko);
      R.n++; R.i++; R.shown = false;
    }
    drawRv();
  });
  dlg.addEventListener('close', render);

  render();
  window.addEventListener('lvc:synced', render);
}
