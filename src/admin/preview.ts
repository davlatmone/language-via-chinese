/** Живой предпросмотр шага урока: упрощённая копия того, что увидит ученик. */
import { esc } from './ui';
import { BLOCK_NAMES } from './schema';

/** HTML из файлов урока: разрешаем только простое оформление (<b>, <em>, <mark>…), остальное экранируем. */
export function rich(s: unknown): string {
  return esc(s).replace(/&lt;(\/?)(b|i|em|strong|mark|u|br|small|sup|sub)&gt;/g, '<$1$2>');
}
const loc = (v: any, lang: string) => (v && typeof v === 'object' ? (v[lang] || v.ru || '') : (v || ''));
const ph = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => `[${({ name: 'имя', place: 'место', food: 'еда', num: 'число', country: 'страна', job: 'профессия' } as any)[k] || k}]`);

export function renderPreview(d: any, stepId: string, lang: string, kind: 'lesson' | 'review'): string {
  const L = (v: any) => rich(loc(v, lang));
  const blocks: any[] = Array.isArray(d.blocks) ? d.blocks : [];
  const idx = blocks.findIndex((b) => b.id === stepId);
  const b = blocks[idx];
  const head = (title: string, color = 'var(--pv-c)') => `<div class="pv-head" style="--pv-c:${color}">
    <small>${idx >= 0 ? `Шаг ${idx + 1} из ${blocks.length}` : ''}${b ? ` · ${b.minutes} мин${b.optional ? ' · необязательно' : ''}` : ''}</small>
    <h3>${title}</h3>${d.blockIntro?.[stepId] ? `<p>${L(d.blockIntro[stepId])}</p>` : ''}</div>`;
  const stepTitle = loc(d.blockTitles?.[stepId], lang) || BLOCK_NAMES[stepId] || '';
  const lines = (arr: any[], dlg = false) => (arr || []).map((x) => `<div class="pv-line ${dlg ? (x.speaker === 'W' ? 'w' : 'm') : ''}">
      ${dlg ? `<b class="pv-who">${esc(d.dialogue?.speakers?.[x.speaker]?.ko || x.speaker)}</b>` : ''}
      <div class="ko">${esc(x.ko)}</div><small>${esc(x.rom)}</small><div>${L(x.tr)}</div>${x.note ? `<p class="pv-note">${L(x.note)}</p>` : ''}</div>`).join('') || empty();
  const empty = () => '<p class="pv-empty">Здесь пока пусто</p>';

  switch (stepId) {
    case 'main': {
      const total = blocks.reduce((s, x) => s + (+x.minutes || 0), 0);
      return `<div class="pv-card pv-hero"><span class="pv-hz zhf">${esc(d.hz)}</span><small>${kind === 'review' ? 'Повторение и тест' : 'Урок'} ${esc(d.number)}</small>
        <h3>${L(d.title)}</h3><p>${L(d.subtitle)}</p><span class="pv-pill">⏱ ${total} мин</span>
        ${d.status === 'draft' ? '<span class="pv-pill dr">Черновик: на сайте не виден</span>' : ''}</div>
        <ol class="pv-steps">${blocks.map((x) => `<li><span>${esc(loc(d.blockTitles?.[x.id], lang) || BLOCK_NAMES[x.id] || x.id)}</span><small>${x.minutes} мин${x.optional ? ' · по желанию' : ''}</small></li>`).join('')}</ol>`;
    }
    case 'warm': {
      const rules = (d.soundRules || []).map((r: any) => `<div class="pv-card"><b>${esc(r.rule)}</b><div class="pv-ex">${(r.examples || []).map((e: any) => `<span><i class="zhf">${esc(e.hanja)}</i> ${esc(e.pinyin)} → <b class="ko">${esc(e.hangul)}</b></span>`).join('')}</div></div>`).join('');
      const rev = (d.review || []).map((q: any, i: number) => quiz(q, i, L)).join('');
      return head(esc(stepTitle), '#ff8a3c') + (rev || rules || empty()) + (rev && rules ? rules : '');
    }
    case 'words':
      return head(esc(stepTitle), '#2f62d8') + ((kind === 'review') ? '<p class="pv-empty">Слова собираются из уроков блока</p>' : (d.words || []).map((w: any) => `<div class="pv-word"><b class="ko">${esc(w.ko)}</b><i class="zhf">${esc(w.trad || '')}</i><small>${esc(w.rom)}</small><span>${L(w.meaning)}</span></div>`).join('') || empty());
    case 'text':
      return head(esc(stepTitle), '#ff6b5b') + lines(d.text);
    case 'gram': {
      if (kind === 'review') {
        return head(esc(stepTitle), '#7c4dff') + ((d.grammarTable || []).map((g: any) => `<div class="pv-card"><b class="ko">${esc(g.pattern)}</b> — ${L(g.meaning)}<div class="ko">${esc(g.example)}</div><small class="zhf">${esc(g.zh)}</small></div>`).join('') || empty());
      }
      const g = d.grammar || {};
      const secs = (g.sections || []).map((s: any) => `<div class="pv-card"><h4>${L(s.title)}</h4><p>${L(s.body)}</p>
        ${(s.rules || []).map((r: string) => (g.rules?.[r] || []).map((f: any) => `<div class="pv-rule"><small>${f.after === 'vowel' ? 'после гласной' : f.after === 'consonant' ? 'после согласной' : ''}</small><b class="ko">${esc(ph(f.form || ''))}</b><span class="ko">${esc(f.examples)}</span></div>`).join('')).join('')}</div>`).join('');
      // блок 0: группы букв, как их увидит ученик (карточки, потом вопросы)
      const abc = (d.letters || []).map((gr: any, i: number) => `<div class="pv-card"><small>Группа ${i + 1}</small>${gr.note ? `<p>${L(gr.note)}</p>` : ''}
        ${(gr.items || []).map((it: any) => `<div class="pv-rule"><b class="ko">${esc(it.ch)}</b><small>${esc(it.rom)} · ${L(it.hint)}</small><span>${L(it.img)}</span>${it.ex ? `<span class="ko">${esc(it.ex)}</span>` : ''}</div>`).join('')}
        ${(gr.tasks || []).map((q: any, j: number) => quiz(q, j, L)).join('') || '<p class="pv-empty">Два вопроса сайт составит сам</p>'}</div>`).join('');
      return head(esc(stepTitle), '#7c4dff') + abc + (secs || empty()) + (g.examples?.length ? `<h4 class="pv-sub">Примеры</h4>${lines(g.examples)}` : '')
        + (g.exercise?.length ? `<h4 class="pv-sub">Упражнение</h4>${g.exercise.map((x: any) => `<div class="pv-card ko">${esc(x.question).replace('__', '<u>&nbsp;?&nbsp;</u>')}<div class="pv-opts">${(x.options || []).map((o: string) => `<span class="${o === x.answer ? 'ok' : ''}">${esc(o)}</span>`).join('')}</div></div>`).join('')}` : '');
    }
    case 'rep':
      return head(esc(stepTitle), '#12b5a6') + '<p class="pv-empty">Карточки и тест по словам урока сайт соберёт сам</p>';
    case 'map':
      return head(esc(stepTitle), '#12b5a6') + '<p class="pv-empty">Карту блока сайт строит из уроков</p>';
    case 'rest':
      return head(esc(stepTitle), '#1f9d55') + `<div class="pv-card pv-rest"><small>${L(d.rest?.title)}</small><div class="pv-big zhf">${esc(d.rest?.headline)}</div><p>${L(d.rest?.fact)}</p></div>`;
    case 'dlg':
      return head(esc(stepTitle), '#2f62d8') + lines(d.dialogue?.lines, true);
    case 'wrap':
      return head(esc(stepTitle), '#ff8a3c') + `<div class="pv-card"><p>${rich(ph(loc(d.wrap?.prompt, lang)))}</p></div>
        ${(d.wrap?.summary || []).length ? `<ul class="pv-list">${d.wrap.summary.map((s: any) => `<li>✓ ${L(s)}</li>`).join('')}</ul>` : ''}`;
    case 'test':
      return head(esc(stepTitle), '#d8402f') + ((d.test || []).map((q: any, i: number) => quiz({ ...q, answer: q.options?.[0] ?? loc(q.optionsL?.[0], lang), options: q.options?.length ? q.options : (q.optionsL || []).map((o: any) => loc(o, lang)) }, i, L)).join('') || empty());
    case 'self':
      return head(esc(stepTitle), '#12b5a6') + ((d.selfcheck || []).map((s: any) => `<div class="pv-card"><b>☐ ${L(s.can)}</b><div class="ko">${esc(ph(s.say || ''))}</div>${s.ex ? `<small class="ko">${esc(s.ex)}</small>` : ''}</div>`).join('') || empty());
  }
  return empty();
}

function quiz(q: any, i: number, L: (v: any) => string) {
  return `<div class="pv-card"><small>Вопрос ${i + 1}</small><p>${L(q.prompt)}${q.ko ? ` <b class="ko">${esc(q.ko)}</b>` : ''}${q.hanja ? ` <b class="zhf">${esc(q.hanja)}</b>` : ''}</p>
    <div class="pv-opts">${(q.options || []).map((o: string) => `<span class="ko ${o === q.answer ? 'ok' : ''}">${esc(o)}</span>`).join('')}</div></div>`;
}
