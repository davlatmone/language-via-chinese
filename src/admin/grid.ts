/**
 * Таблица слов урока «как в Excel»: выделение клеток, стрелки, Tab, Enter, F2, Delete,
 * Ctrl+C / Ctrl+V (в том числе блоком строк из Google Таблиц или Excel), Ctrl+Z / Ctrl+Y,
 * перетаскивание строк за номер. Правки идут в тот же объект урока, что и форма.
 */
import { esc, ask, toast } from './ui';
import { LANG_LABEL } from './data';
import type { Form } from './form';

type Col = { k: string; label: string; loc?: string; ko?: boolean; zh?: boolean; bool?: boolean; req?: boolean; opt?: boolean; w: number };
const LANGS = ['ru', 'en', 'zh', 'uz', 'tg'];

function columns(lang: string, allLangs: boolean): Col[] {
  const base: Col[] = [
    { k: 'ko', label: 'Хангыль', ko: true, req: true, w: 120 },
    { k: 'rom', label: 'Латиница', w: 130 },
    { k: 'trad', label: '繁 Иероглифы', zh: true, opt: true, w: 100 },
    { k: 'simp', label: '简', zh: true, opt: true, w: 90 },
    { k: 'pinyin', label: 'Пиньинь', opt: true, w: 120 },
  ];
  if (allLangs) return [...base, ...LANGS.map((l): Col => ({ k: 'meaning', loc: l, label: `Перевод ${LANG_LABEL[l]}`, req: true, w: 180 }))];
  return [...base,
    { k: 'meaning', loc: lang, label: `Перевод ${LANG_LABEL[lang]}`, req: true, w: 200 },
    { k: 'warning', loc: lang, label: `⚠ Ложный друг ${LANG_LABEL[lang]}`, opt: true, w: 220 },
    { k: 'note', loc: lang, label: `Заметка ${LANG_LABEL[lang]}`, opt: true, w: 200 },
    { k: 'suffix', label: 'Окончание', opt: true, ko: true, w: 100 },
    { k: 'loan', label: 'Заимств.', bool: true, opt: true, w: 80 },
  ];
}

/** Названия столбцов в таблице, которую вставляют (первая строка), → наш столбец */
const HEADER_ALIASES: [RegExp, string, string?][] = [
  [/^(хангыль|корейский|по-корейски|korean|hangul|ko|한글|韩文|韓文)$/i, 'ko'],
  [/^(латиница|романизация|rom|romanization|транскрипция)$/i, 'rom'],
  [/^(繁|繁體|繁体|trad|traditional|иероглифы|漢字|汉字|hanja)$/i, 'trad'],
  [/^(简|簡|简体|simp|simplified)$/i, 'simp'],
  [/^(пиньинь|pinyin|拼音)$/i, 'pinyin'],
  [/^(перевод|ru|русский|значение)$/i, 'meaning', 'ru'],
  [/^(en|english|английский|translation|meaning)$/i, 'meaning', 'en'],
  [/^(zh|中|中文|китайский|chinese)$/i, 'meaning', 'zh'],
  [/^(uz|узбекский|oʻzbekcha|uzbek)$/i, 'meaning', 'uz'],
  [/^(tj|tg|таджикский|тоҷикӣ|tajik)$/i, 'meaning', 'tg'],
  [/^(⚠|ложный друг|warning)$/i, 'warning'],
  [/^(заметка|note)$/i, 'note'],
  [/^(окончание|suffix)$/i, 'suffix'],
];

/** TSV из буфера обмена; Google Таблицы берут в кавычки клетки с переносами строк */
export function parseTSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  const t = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === '\t') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
const toTSV = (rows: string[][]) => rows.map((r) => r.map((c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n');

export function wordsGrid(form: Form, path: (string | number)[]): HTMLElement {
  const root = document.createElement('div');
  root.className = 'am-grid-wrap';
  let allLangs = false;
  let sel = { r: 0, c: 0, r2: 0, c2: 0 };
  let editing: { r: number; c: number; input: HTMLInputElement; before: string } | null = null;
  const undo: string[] = [], redo: string[] = [];
  let fresh = new Set<any>(); // строки, только что вставленные (подсветка)

  const words = (): any[] => {
    let w = path.reduce((o: any, k) => o?.[k], form.data);
    if (!Array.isArray(w)) { form.set(path, []); w = path.reduce((o: any, k) => o?.[k], form.data); }
    return w;
  };
  const cols = () => columns(form.lang, allLangs);
  const get = (w: any, c: Col): string => (c.loc ? (w?.[c.k]?.[c.loc] ?? '') : c.bool ? (w?.[c.k] ? '✓' : '') : (w?.[c.k] ?? ''));
  const ORDER = ['ko', 'rom', 'trad', 'simp', 'pinyin', 'meaning', 'warning', 'note', 'suffix', 'loan'];
  const created = new WeakSet<any>(); // новые строки: ключи в том же порядке, что у слов в файлах
  function put(w: any, c: Col, v: string) {
    putRaw(w, c, v);
    if (created.has(w)) {
      const keys = Object.keys(w).sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
      const copy = { ...w };
      for (const k of Object.keys(w)) delete w[k];
      for (const k of keys) w[k] = copy[k];
    }
  }
  function putRaw(w: any, c: Col, v: string) {
    v = v.trim();
    if (c.bool) { if (/^(1|да|yes|true|✓|x|\+)$/i.test(v)) w[c.k] = true; else delete w[c.k]; return; }
    if (c.loc) {
      if (!w[c.k] || typeof w[c.k] !== 'object') { if (!v) return; w[c.k] = Object.fromEntries(LANGS.map((l) => [l, ''])); }
      w[c.k][c.loc] = v;
      if (c.opt && Object.values(w[c.k]).every((x) => !String(x ?? '').trim())) delete w[c.k];
      return;
    }
    if (!v && c.opt) delete w[c.k]; else w[c.k] = v;
  }
  // у исконно корейских слов нет иероглифов: эти ключи появляются, только когда их заполнят
  const blank = () => { const w = { ko: '', rom: '', meaning: Object.fromEntries(LANGS.map((l) => [l, ''])) }; created.add(w); return w; };

  function snapshot() { undo.push(JSON.stringify(words())); if (undo.length > 100) undo.shift(); redo.length = 0; }
  function restore(json: string) {
    const arr = words();
    arr.splice(0, arr.length, ...JSON.parse(json));
    fresh = new Set();
    changed(); draw();
  }
  function changed() { form.onChange(); }

  /* ---------- отрисовка ---------- */
  function draw() {
    const hadFocus = root.contains(document.activeElement);
    const w = words(), cs = cols();
    const missing = w.filter((x) => !String(x.meaning?.[form.lang] ?? '').trim()).length;
    root.innerHTML = `
      <div class="am-grid-bar">
        <b>Слова · ${w.length}</b>${missing ? `<span class="am-pill dr" title="Без перевода на ${LANG_LABEL[form.lang]}">${missing} без перевода ${LANG_LABEL[form.lang]}</span>` : ''}
        <span class="am-sp"></span>
        <label class="am-switch am-sw-sm"><input type="checkbox" data-all ${allLangs ? 'checked' : ''}><i></i><span>Перевод на всех языках</span></label>
        <button type="button" class="btn sec sm" data-addrow>+ Слово</button>
      </div>
      ${fresh.size ? `<div class="am-grid-note"><b>📋 Вставлено строк: ${fresh.size}.</b> Они подсвечены жёлтым. Красные клетки нужно заполнить. <span class="am-sp"></span><button type="button" class="btn sm" data-keep>Оставить</button><button type="button" class="btn txt sm" data-unpaste>Отменить вставку</button></div>` : ''}
      <div class="am-grid" tabindex="0" role="grid" aria-label="Таблица слов" aria-rowcount="${w.length}">
        <table><colgroup><col style="width:44px">${cs.map((c) => `<col style="width:${c.w}px">`).join('')}</colgroup>
        <thead><tr><th></th>${cs.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>
        <tbody>${w.map((x, r) => `<tr class="${fresh.has(x) ? 'new' : ''}" data-r="${r}"><td class="n" draggable="true" title="Перетащите, чтобы переставить">${r + 1}</td>${cs.map((c, ci) => {
          const v = get(x, c), empty = !v && c.req;
          return `<td data-c="${ci}" class="${c.ko ? 'ko' : ''}${c.zh ? ' zhf' : ''}${empty ? ' empty' : ''}"><div>${empty ? (c.k === 'ko' ? 'нет хангыля' : 'нет перевода') : esc(v)}</div></td>`;
        }).join('')}</tr>`).join('')}
        ${w.length ? '' : `<tr><td></td><td colspan="${cs.length}" class="am-grid-empty">Слов пока нет. Нажмите «+ Слово» или вставьте таблицу из Google Таблиц (Ctrl+V).</td></tr>`}</tbody></table>
      </div>
      <div class="am-grid-tools">
        <button type="button" class="btn txt sm" data-up title="Выше (Alt+↑)">↑ Выше</button>
        <button type="button" class="btn txt sm" data-down title="Ниже (Alt+↓)">↓ Ниже</button>
        <button type="button" class="btn txt sm bad" data-delrows>Удалить строки</button>
        <span class="am-sp"></span>
        <button type="button" class="btn txt sm" data-undo2 ${undo.length ? '' : 'disabled'}>↶ Вернуть</button>
        <button type="button" class="btn txt sm" data-redo2 ${redo.length ? '' : 'disabled'}>↷ Повторить</button>
      </div>
      <p class="am-hint">Как в Excel: стрелки и Tab — переход, Enter или двойной клик — править, Delete — очистить, Ctrl+C / Ctrl+V — копировать и вставить (можно сразу много строк из Google Таблиц; если первая строка — заголовки «Хангыль», «Перевод»…, столбцы разложатся сами), Ctrl+Z — вернуть. Порядок строк — перетаскиванием номера.</p>`;
    bind();
    paintSel();
    // таблица перерисована целиком — возвращаем фокус, чтобы клавиши работали дальше
    if (hadFocus) root.querySelector<HTMLElement>('.am-grid')!.focus({ preventScroll: true });
  }

  function paintSel() {
    const g = root.querySelector('.am-grid')!;
    g.querySelectorAll('.sel,.in').forEach((td) => td.classList.remove('sel', 'in'));
    const [r1, r2] = [Math.min(sel.r, sel.r2), Math.max(sel.r, sel.r2)], [c1, c2] = [Math.min(sel.c, sel.c2), Math.max(sel.c, sel.c2)];
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) g.querySelector(`tr[data-r="${r}"] td[data-c="${c}"]`)?.classList.add('in');
    const td = g.querySelector<HTMLElement>(`tr[data-r="${sel.r}"] td[data-c="${sel.c}"]`);
    td?.classList.add('sel');
    td?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const clampSel = () => {
    const R = Math.max(0, words().length - 1), C = cols().length - 1;
    sel.r = Math.min(Math.max(0, sel.r), R); sel.r2 = Math.min(Math.max(0, sel.r2), R);
    sel.c = Math.min(Math.max(0, sel.c), C); sel.c2 = Math.min(Math.max(0, sel.c2), C);
  };

  /* ---------- правка клетки ---------- */
  function startEdit(initial?: string) {
    const w = words()[sel.r]; if (!w) return;
    const c = cols()[sel.c];
    if (c.bool) { snapshot(); put(w, c, w[c.k] ? '' : '1'); changed(); draw(); return; }
    const td = root.querySelector<HTMLElement>(`tr[data-r="${sel.r}"] td[data-c="${sel.c}"]`)!;
    const before = get(w, c);
    td.classList.add('editing');
    td.innerHTML = `<input class="${c.ko ? 'ko' : ''}${c.zh ? ' zhf' : ''}" value="${esc(initial ?? before)}" aria-label="${esc(c.label)}">`;
    const input = td.querySelector('input')!;
    input.focus();
    if (initial === undefined) input.select(); else input.setSelectionRange(input.value.length, input.value.length);
    editing = { r: sel.r, c: sel.c, input, before };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); move(e.shiftKey ? -1 : 1, 0); }
      else if (e.key === 'Tab') { e.preventDefault(); finish(true); move(0, e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey) { e.preventDefault(); finish(true); move(e.key === 'ArrowUp' ? -1 : 1, 0); }
      e.stopPropagation();
    });
    input.addEventListener('blur', () => { if (editing?.input === input) finish(true, false); });
  }
  function finish(save: boolean, refocus = true) {
    if (!editing) return;
    const { r, c, input, before } = editing;
    editing = null;
    const w = words()[r];
    if (save && w && input.value.trim() !== before) {
      snapshot();
      put(w, cols()[c], input.value);
      changed();
    }
    draw();
    if (refocus) root.querySelector<HTMLElement>('.am-grid')!.focus({ preventScroll: true });
  }
  function move(dr: number, dc: number, extend = false) {
    if (extend) { sel.r2 += dr; sel.c2 += dc; } else { sel.r = (sel.r2 = sel.r + dr); sel.c = (sel.c2 = sel.c + dc); }
    if (!extend) { sel.r2 = sel.r; sel.c2 = sel.c; }
    clampSel(); paintSel();
  }

  /* ---------- строки ---------- */
  const rowRange = (): [number, number] => [Math.min(sel.r, sel.r2), Math.max(sel.r, sel.r2)];
  function addRow() {
    snapshot();
    const arr = words();
    const at = arr.length ? Math.max(sel.r, sel.r2) + 1 : 0;
    arr.splice(at, 0, blank());
    changed();
    sel = { r: at, c: 0, r2: at, c2: 0 };
    draw();
    startEdit('');
  }
  async function delRows() {
    const [a, b] = rowRange();
    const arr = words();
    if (!arr.length) return;
    const n = b - a + 1;
    if (!(await ask({ title: n > 1 ? `Удалить ${n} строки?` : 'Удалить строку?', text: arr.slice(a, b + 1).map((w) => w.ko).filter(Boolean).join(', ').slice(0, 140), ok: 'Удалить', danger: true }))) return;
    snapshot();
    arr.splice(a, n);
    changed();
    sel = { r: a, c: sel.c, r2: a, c2: sel.c }; clampSel();
    draw();
    root.querySelector<HTMLElement>('.am-grid')!.focus();
  }
  function moveRows(d: number) {
    const [a, b] = rowRange(), arr = words();
    if (a + d < 0 || b + d >= arr.length) return;
    snapshot();
    const chunk = arr.splice(a, b - a + 1);
    arr.splice(a + d, 0, ...chunk);
    sel.r += d; sel.r2 += d;
    changed(); draw();
    root.querySelector<HTMLElement>('.am-grid')!.focus();
  }

  /* ---------- буфер обмена ---------- */
  function copy(e: ClipboardEvent) {
    if (editing) return;
    const [a, b] = rowRange(), cs = cols();
    const [c1, c2] = [Math.min(sel.c, sel.c2), Math.max(sel.c, sel.c2)];
    const rows = words().slice(a, b + 1).map((w) => cs.slice(c1, c2 + 1).map((c) => get(w, c)));
    e.clipboardData?.setData('text/plain', toTSV(rows));
    e.preventDefault();
    toast(rows.length * (c2 - c1 + 1) > 1 ? `Скопировано: ${rows.length} × ${c2 - c1 + 1}` : 'Скопировано');
  }
  function paste(e: ClipboardEvent) {
    if (editing) return;
    const text = e.clipboardData?.getData('text/plain') || '';
    e.preventDefault();
    let rows = parseTSV(text);
    if (!rows.length) return;
    let cs = cols();
    let startC = Math.min(sel.c, sel.c2);
    // первая строка — заголовки? раскладываем по названиям
    const map = rows[0].map((h) => HEADER_ALIASES.find(([re]) => re.test(h.trim())));
    if (rows.length > 1 && map.filter(Boolean).length >= 2) {
      cs = map.map((m, i) => (m ? { k: m[1], loc: m[1] === 'meaning' || m[1] === 'warning' || m[1] === 'note' ? (m[2] || form.lang) : undefined, label: rows[0][i], w: 0, opt: !['ko', 'meaning'].includes(m[1]) } as Col : null)) as Col[];
      rows = rows.slice(1);
      startC = 0;
    } else {
      cs = cs.slice(startC);
    }
    snapshot();
    const arr = words();
    const startR = rows.length === 1 && rows[0].length === 1 ? sel.r : Math.min(sel.r, sel.r2);
    const added = new Set<any>();
    rows.forEach((cells, i) => {
      let w = arr[startR + i];
      if (!w || (rows.length > 1 && map.filter(Boolean).length >= 2)) {
        // вставка таблицы с заголовками всегда добавляет новые строки после выделенной
        w = blank();
        arr.splice(Math.min(arr.length, startR + i + (arr.length ? 1 : 0)), 0, w);
        added.add(w);
      }
      cells.forEach((v, j) => { const c = cs[j]; if (c) put(w, c, v); });
    });
    fresh = added;
    changed(); draw();
    root.querySelector<HTMLElement>('.am-grid')!.focus();
    if (!added.size) toast(`Вставлено: ${rows.length} × ${Math.max(...rows.map((r) => r.length))}`);
  }

  /* ---------- события ---------- */
  function bind() {
    const g = root.querySelector<HTMLElement>('.am-grid')!;
    g.addEventListener('mousedown', (e) => {
      const td = (e.target as HTMLElement).closest<HTMLElement>('td[data-c]');
      if (!td || td.classList.contains('editing')) return;
      const r = +td.parentElement!.dataset.r!, c = +td.dataset.c!;
      if (e.shiftKey) { sel.r2 = r; sel.c2 = c; } else sel = { r, c, r2: r, c2: c };
      paintSel();
      g.focus({ preventScroll: true });
      e.preventDefault();
    });
    g.addEventListener('dblclick', (e) => { if ((e.target as HTMLElement).closest('td[data-c]')) startEdit(); });
    g.addEventListener('keydown', (e) => {
      if (editing) return;
      const k = e.key, mod = e.ctrlKey || e.metaKey;
      if (mod && k.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); return; }
      if (mod && k.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
      if (mod && k.toLowerCase() === 'a') { e.preventDefault(); sel = { r: 0, c: 0, r2: words().length - 1, c2: cols().length - 1 }; paintSel(); return; }
      if (mod) return; // Ctrl+C / Ctrl+V — через события copy/paste
      if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); moveRows(k === 'ArrowUp' ? -1 : 1); return; }
      const dirs: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (dirs[k]) { e.preventDefault(); move(...dirs[k], e.shiftKey); return; }
      if (k === 'Tab') { e.preventDefault(); move(0, e.shiftKey ? -1 : 1); return; }
      if (k === 'Enter' || k === 'F2') { e.preventDefault(); startEdit(); return; }
      if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault();
        const [a, b] = rowRange(), cs = cols(), [c1, c2] = [Math.min(sel.c, sel.c2), Math.max(sel.c, sel.c2)];
        snapshot();
        for (let r = a; r <= b; r++) for (let c = c1; c <= c2; c++) put(words()[r], cs[c], '');
        changed(); draw();
        root.querySelector<HTMLElement>('.am-grid')!.focus();
        return;
      }
      if (k.length === 1 && !e.altKey) { e.preventDefault(); startEdit(k); return; }
      // корейский, китайский и другие раскладки с IME: начинаем правку, набор продолжится в поле
      if (k === 'Process' || e.keyCode === 229) startEdit('');
    });
    g.addEventListener('copy', copy);
    g.addEventListener('paste', paste);

    // перетаскивание строк за номер
    let dragFrom = -1;
    g.querySelectorAll<HTMLElement>('td.n').forEach((td) => {
      const r = +td.parentElement!.dataset.r!;
      td.addEventListener('dragstart', (e) => { dragFrom = r; e.dataTransfer!.effectAllowed = 'move'; e.dataTransfer!.setData('text/plain', String(r)); td.parentElement!.classList.add('drag'); });
      td.addEventListener('dragend', () => td.parentElement!.classList.remove('drag'));
      td.addEventListener('click', () => { sel = { r, c: 0, r2: r, c2: cols().length - 1 }; paintSel(); g.focus({ preventScroll: true }); });
    });
    g.querySelectorAll<HTMLElement>('tbody tr[data-r]').forEach((tr) => {
      tr.addEventListener('dragover', (e) => { if (dragFrom >= 0) { e.preventDefault(); tr.classList.add('over'); } });
      tr.addEventListener('dragleave', () => tr.classList.remove('over'));
      tr.addEventListener('drop', (e) => {
        e.preventDefault();
        const to = +tr.dataset.r!;
        if (dragFrom < 0 || to === dragFrom) return;
        snapshot();
        const arr = words();
        const [x] = arr.splice(dragFrom, 1);
        arr.splice(to, 0, x);
        sel = { r: to, c: sel.c, r2: to, c2: sel.c };
        dragFrom = -1;
        changed(); draw();
      });
    });

    root.querySelector('[data-addrow]')!.addEventListener('click', addRow);
    root.querySelector('[data-delrows]')!.addEventListener('click', delRows);
    root.querySelector('[data-up]')!.addEventListener('click', () => moveRows(-1));
    root.querySelector('[data-down]')!.addEventListener('click', () => moveRows(1));
    root.querySelector('[data-undo2]')!.addEventListener('click', doUndo);
    root.querySelector('[data-redo2]')!.addEventListener('click', doRedo);
    root.querySelector<HTMLInputElement>('[data-all]')!.addEventListener('change', (e) => { allLangs = (e.target as HTMLInputElement).checked; clampSel(); draw(); });
    root.querySelector('[data-keep]')?.addEventListener('click', () => { fresh = new Set(); draw(); });
    root.querySelector('[data-unpaste]')?.addEventListener('click', () => doUndo());
  }
  function doUndo() { const s = undo.pop(); if (!s) return; redo.push(JSON.stringify(words())); restore(s); toast('Вернул'); }
  function doRedo() { const s = redo.pop(); if (!s) return; undo.push(JSON.stringify(words())); restore(s); }

  draw();
  return root;
}
