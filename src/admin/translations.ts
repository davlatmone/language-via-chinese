/**
 * Переводы: все надписи сайта (src/i18n/<язык>.json) одной таблицей «фраза · RU · EN · UZ · TJ · 中».
 * Поиск, фильтр «Не хватает», вставка блока клеток из Google Таблиц, черновик и публикация.
 */
import { FileSet, type Snapshot } from './session';
import { mountSaveBar } from './savebar';
import { parseTSV } from './grid';
import { esc } from './ui';
import { LANG_LABEL } from './data';

const COLS = ['ru', 'en', 'uz', 'tg', 'zh']; // порядок столбцов, как в макете
const FILE_ORDER = ['ru', 'en', 'zh', 'uz', 'tg'];
const path = (l: string) => `src/i18n/${l}.json`;
const fmt = (d: any) => JSON.stringify(d, null, 2) + '\n';
const norm = (t: string) => fmt(JSON.parse(t));

interface Row { key: string; form?: string }

export async function openTranslations(el: HTMLElement, head: (t: string, crumb?: string, actions?: string) => string) {
  const set = new FileSet('i18n', FILE_ORDER.map(path), norm);
  let data: Record<string, any> = {};
  let orig: Record<string, any> = {};
  const load = (snap: Snapshot) => {
    data = Object.fromEntries(FILE_ORDER.map((l) => [l, JSON.parse(snap[path(l)] || '{}')]));
    orig = JSON.parse(JSON.stringify(data));
  };
  load(await set.load());
  if (document.getElementById('amMain') !== el) return;

  // строки таблицы: ключи в порядке русского файла, формы слова (объекты) — отдельными строками
  function rows(): Row[] {
    const keys: string[] = [];
    for (const l of FILE_ORDER) for (const k of Object.keys(data[l])) if (!keys.includes(k)) keys.push(k);
    const out: Row[] = [];
    for (const k of keys) {
      const obj = FILE_ORDER.map((l) => data[l][k]).find((v) => v && typeof v === 'object');
      if (obj) {
        const forms: string[] = [];
        for (const l of FILE_ORDER) for (const f of Object.keys(data[l][k] || {})) if (!forms.includes(f)) forms.push(f);
        forms.forEach((f) => out.push({ key: k, form: f }));
      } else out.push({ key: k });
    }
    return out;
  }
  const val = (l: string, r: Row): string => {
    const v = data[l][r.key];
    return r.form ? (v && typeof v === 'object' ? v[r.form] ?? '' : '') : (typeof v === 'string' ? v : '');
  };
  const origVal = (l: string, r: Row): string | undefined => {
    const v = orig[l][r.key];
    return r.form ? (v && typeof v === 'object' ? v[r.form] : undefined) : (typeof v === 'string' ? v : undefined);
  };
  function setVal(l: string, r: Row, v: string) {
    if (r.form) {
      if (!data[l][r.key] || typeof data[l][r.key] !== 'object') { if (!v) return; data[l][r.key] = {}; }
      if (!v && origVal(l, r) === undefined) delete data[l][r.key][r.form]; else data[l][r.key][r.form] = v;
      if (!Object.keys(data[l][r.key]).length && orig[l][r.key] === undefined) delete data[l][r.key];
    } else if (!v && origVal(l, r) === undefined) delete data[l][r.key];
    else data[l][r.key] = v;
  }
  const missing = (r: Row) => COLS.filter((l) => !val(l, r).trim());

  let filter: 'all' | 'missing' | 'changed' = 'all';
  let q = '';
  let limit = 120;

  el.innerHTML = `${head('Переводы', 'Все надписи сайта', '<input class="am-input am-search" type="search" placeholder="🔍 Найти фразу" aria-label="Найти фразу">')}
    <div class="am-head am-head-s am-tr-filters"><div class="am-tabs" role="tablist"></div><span class="am-sp"></span><span class="am-small">Клик по клетке — править. Можно вставить блок клеток из Google Таблиц (Ctrl+V).</span></div>
    <div class="am-tr"></div>`;
  const table = el.querySelector<HTMLElement>('.am-tr')!;
  const tabs = el.querySelector<HTMLElement>('.am-tabs')!;
  const bar = mountSaveBar(el, {
    set, what: 'переводы',
    current: () => Object.fromEntries(FILE_ORDER.map((l) => [path(l), fmt(data[l])])),
    reload: (s) => { load(s); draw(); bar.refresh(); },
    reopen: () => openTranslations(el, head),
  });

  function visible(): Row[] {
    const all = rows();
    const ql = q.trim().toLowerCase();
    return all.filter((r) => {
      if (filter === 'missing' && !missing(r).length) return false;
      if (filter === 'changed' && COLS.every((l) => val(l, r) === (origVal(l, r) ?? ''))) return false;
      if (ql && !(`${r.key} ${r.form || ''}`.toLowerCase().includes(ql) || COLS.some((l) => val(l, r).toLowerCase().includes(ql)))) return false;
      return true;
    });
  }

  // кнопки фильтров создаём один раз и дальше меняем только подписи:
  // иначе перерисовка при потере фокуса «съедает» клик по фильтру
  tabs.innerHTML = ['all', 'missing', 'changed'].map((id) => `<button type="button" role="tab" data-f="${id}"></button>`).join('');
  tabs.querySelectorAll<HTMLElement>('[data-f]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f as any; limit = 120; draw(); }));
  function drawTabs() {
    const all = rows();
    const miss = all.filter((r) => missing(r).length).length;
    const ch = all.filter((r) => COLS.some((l) => val(l, r) !== (origVal(l, r) ?? ''))).length;
    const text: Record<string, string> = { all: `Все · ${all.length}`, missing: `Не хватает · ${miss}`, changed: `Изменено · ${ch}` };
    tabs.querySelectorAll<HTMLElement>('[data-f]').forEach((b) => { b.textContent = text[b.dataset.f!]; b.classList.toggle('on', b.dataset.f === filter); });
  }

  function draw() {
    drawTabs();
    const list = visible();
    const shown = list.slice(0, limit);
    table.innerHTML = `<div class="am-grid am-trg"><table>
      <colgroup><col style="width:200px">${COLS.map(() => '<col>').join('')}</colgroup>
      <thead><tr><th>Фраза</th>${COLS.map((l) => `<th>${LANG_LABEL[l]}</th>`).join('')}</tr></thead>
      <tbody>${shown.map((r, i) => `<tr data-i="${i}"><td class="k" title="${esc(r.key)}">${esc(r.key)}${r.form ? ` <small>· ${esc(r.form)}</small>` : ''}</td>${COLS.map((l) => {
        const v = val(l, r), ch = v !== (origVal(l, r) ?? '');
        return `<td class="${!v.trim() ? 'empty' : ''}${ch ? ' ch' : ''}"><textarea rows="1" data-l="${l}" class="${l === 'zh' ? 'zhf' : ''}" aria-label="${esc(r.key)} ${LANG_LABEL[l]}" placeholder="${!v.trim() ? 'нет перевода' : ''}">${esc(v)}</textarea></td>`;
      }).join('')}</tr>`).join('')}
      ${shown.length ? '' : `<tr><td colspan="${COLS.length + 1}" class="am-grid-empty">${filter === 'missing' ? 'Все переводы на месте 🎉' : 'Ничего не найдено'}</td></tr>`}</tbody></table></div>
      ${list.length > limit ? `<button type="button" class="btn sec sm am-more">Показать ещё ${Math.min(120, list.length - limit)} из ${list.length - limit}</button>` : ''}`;
    table.querySelector('.am-more')?.addEventListener('click', () => { limit += 120; draw(); });
    const fit = (ta: HTMLTextAreaElement) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    table.querySelectorAll<HTMLTextAreaElement>('textarea').forEach((ta) => {
      const tr = ta.closest('tr')!, r = shown[+tr.dataset.i!], l = ta.dataset.l!;
      if (ta.value.length > 40 || ta.value.includes('\n')) requestAnimationFrame(() => fit(ta));
      ta.addEventListener('input', () => {
        fit(ta);
        setVal(l, r, ta.value);
        const td = ta.parentElement!;
        td.classList.toggle('empty', !ta.value.trim());
        td.classList.toggle('ch', ta.value !== (origVal(l, r) ?? ''));
        bar.refresh();
      });
      ta.addEventListener('blur', () => drawTabs());
      ta.addEventListener('keydown', (e) => {
        // Enter — вниз, как в таблице; перенос строки — Shift+Enter
        const move = (dr: number, dc: number) => {
          e.preventDefault();
          const ci = COLS.indexOf(l) + dc, ri = +tr.dataset.i! + dr;
          table.querySelector<HTMLTextAreaElement>(`tr[data-i="${ri}"] textarea[data-l="${COLS[ci]}"]`)?.focus();
        };
        if (e.key === 'Enter' && !e.shiftKey) move(e.altKey ? -1 : 1, 0);
        else if (e.key === 'ArrowDown' && ta.selectionStart === ta.value.length) move(1, 0);
        else if (e.key === 'ArrowUp' && ta.selectionStart === 0) move(-1, 0);
      });
      ta.addEventListener('paste', (e) => {
        const text = e.clipboardData?.getData('text/plain') || '';
        if (!/[\t\n]/.test(text.replace(/\n$/, ''))) return; // одна клетка — обычная вставка
        e.preventDefault();
        const grid = parseTSV(text);
        const r0 = +tr.dataset.i!, c0 = COLS.indexOf(l);
        let n = 0;
        grid.forEach((cells, dr) => cells.forEach((v, dc) => {
          const rr = shown[r0 + dr], ll = COLS[c0 + dc];
          if (rr && ll) { setVal(ll, rr, v.trim()); n++; }
        }));
        draw(); bar.refresh();
        table.querySelector<HTMLTextAreaElement>(`tr[data-i="${r0}"] textarea[data-l="${l}"]`)?.focus();
        import('./ui').then(({ toast }) => toast(`Вставлено клеток: ${n}`, 'ok'));
      });
    });
  }

  const search = el.querySelector<HTMLInputElement>('.am-search')!;
  let st = 0;
  search.addEventListener('input', () => { clearTimeout(st); st = window.setTimeout(() => { q = search.value; limit = 120; draw(); }, 150); });
  draw();
}
