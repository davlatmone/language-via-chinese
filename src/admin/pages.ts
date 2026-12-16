/**
 * Страницы сайта (src/content/pages/<язык>/<страница>.md): заголовок, описание и текст на 5 языках,
 * панель форматирования и предпросмотр. Неизменённые части файла сохраняются байт в байт.
 */
import { FileSet, type Snapshot } from './session';
import { mountSaveBar } from './savebar';
import { esc } from './ui';
import { LANGS, LANG_LABEL, PATHS } from './data';

export const PAGE_NAMES: Record<string, string> = { about: 'О проекте', contacts: 'Контакты', privacy: 'Конфиденциальность' };
const FILE_LANGS = ['ru', 'en', 'zh', 'uz', 'tg'];
const pathOf = (l: string, page: string) => `${PATHS.pages}/${l}/${page}.md`;

/* ---------- frontmatter: читаем простые поля, пишем только изменённые ---------- */
interface Doc { fm: { key: string; raw: string; value: string }[]; body: string; hadFm: boolean }

function unquote(v: string): string {
  v = v.trim();
  if (v.startsWith('"') && v.endsWith('"')) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}
export function parseMd(text: string | null): Doc {
  if (!text) return { fm: [], body: '', hadFm: false };
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n'));
  if (!m) return { fm: [], body: text, hadFm: false };
  const fm: Doc['fm'] = [];
  for (const line of m[1].split('\n')) {
    const km = /^([A-Za-z_][\w-]*):(.*)$/.exec(line);
    if (km) fm.push({ key: km[1], raw: line, value: km[2] });
    else if (fm.length) { const last = fm[fm.length - 1]; last.raw += '\n' + line; last.value += '\n' + line; }
  }
  // значения YAML с переносом (продолжение строки с отступом) склеиваем через пробел
  for (const f of fm) f.value = unquote(f.value.split('\n').map((s) => s.trim()).join(' '));
  return { fm, body: m[2], hadFm: true };
}
function yamlScalar(v: string): string {
  const plain = /^[^\s\-?:,[\]{}#&*!|>'"%@`]/.test(v) && !/: |\s#|:$|\s$|\n/.test(v) && !/^(true|false|null|yes|no|on|off|~|[-+]?[\d.]+|\d{4}-\d\d-\d\d.*)$/i.test(v);
  return plain ? v : JSON.stringify(v);
}
export function buildMd(doc: Doc, fields: Record<string, string>, body: string): string {
  const fm = doc.fm.map((f) => {
    if (!(f.key in fields) || fields[f.key] === f.value) return f.raw;
    return fields[f.key] === '' && f.key !== 'title' ? null : `${f.key}: ${yamlScalar(fields[f.key])}`;
  }).filter((x): x is string => x !== null);
  for (const [k, v] of Object.entries(fields)) if (v && !doc.fm.some((f) => f.key === k)) fm.push(`${k}: ${yamlScalar(v)}`);
  if (!fm.length && !doc.hadFm) return body;
  return `---\n${fm.join('\n')}\n---\n${body}`;
}

/* ---------- небольшой Markdown для предпросмотра ---------- */
export function md(src: string): string {
  const inline = (s: string) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${/^(https?:|mailto:|\/|#)/.test(u) ? u : '#'}" target="_blank" rel="noopener">${t}</a>`);
  const out: string[] = [];
  let list: string[] | null = null, para: string[] = [];
  const flush = () => {
    if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
    if (list) { out.push(`<ul>${list.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`); list = null; }
  };
  for (const line of src.split('\n')) {
    const h = /^(#{1,4})\s+(.*)$/.exec(line), li = /^\s*[-*]\s+(.*)$/.exec(line);
    if (h) { flush(); out.push(`<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`); }
    else if (li) { if (para.length) flush(); (list ||= []).push(li[1]); }
    else if (!line.trim()) flush();
    else { if (list) flush(); para.push(line.trim()); }
  }
  flush();
  return out.join('\n');
}

export async function openPage(el: HTMLElement, page: string, head: (t: string, crumb?: string, actions?: string) => string) {
  const set = new FileSet(`pages-${page}`, FILE_LANGS.map((l) => pathOf(l, page)));
  let docs: Record<string, Doc> = {};
  let state: Record<string, { title: string; description: string; body: string }> = {};
  const load = (snap: Snapshot) => {
    docs = Object.fromEntries(FILE_LANGS.map((l) => [l, parseMd(snap[pathOf(l, page)])]));
    state = Object.fromEntries(FILE_LANGS.map((l) => {
      const d = docs[l], get = (k: string) => d.fm.find((f) => f.key === k)?.value ?? '';
      return [l, { title: get('title'), description: get('description'), body: d.body }];
    }));
  };
  const snapNow = (): Snapshot => Object.fromEntries(FILE_LANGS.map((l) => {
    const p = pathOf(l, page), d = docs[l], s = state[l];
    const base = set.base()[p];
    const untouched = parseMd(base);
    const same = base !== null && base !== undefined
      && s.body === untouched.body
      && s.title === (untouched.fm.find((f) => f.key === 'title')?.value ?? '')
      && s.description === (untouched.fm.find((f) => f.key === 'description')?.value ?? '');
    if (same) return [p, base];
    if (base == null && !s.title && !s.description && !s.body) return [p, null];
    return [p, buildMd(d, { title: s.title, description: s.description }, s.body)];
  }));
  load(await set.load());
  if (document.getElementById('amMain') !== el) return;
  let lang = 'ru';

  const title = PAGE_NAMES[page] || page;
  el.innerHTML = `${head(title, '<a href="#/pages">Страницы</a>', `<a class="btn sec sm" href="/ru/${esc(page)}/" target="_blank" rel="noopener" data-site>На сайте ↗</a>`)}
    <div class="am-ed am-ed-page">
      <section class="am-card am-form">
        <header class="am-form-h"><h2>Текст страницы</h2><span class="am-sp"></span>
          <div class="am-tabs" role="tablist" aria-label="Язык">${LANGS.map((l) => `<button type="button" role="tab" data-lang="${l}">${LANG_LABEL[l]}</button>`).join('')}</div></header>
        <div class="am-fields"></div>
      </section>
      <aside class="am-card am-prev"><div class="am-prev-h">👁 Как увидит читатель<span class="am-sp"></span><button type="button" class="ibtn am-ibtn am-prev-x" aria-label="Закрыть">✕</button></div><div class="am-prev-b am-md"></div></aside>
    </div>`;
  const fields = el.querySelector<HTMLElement>('.am-fields')!, prev = el.querySelector<HTMLElement>('.am-prev-b')!;
  const bar = mountSaveBar(el, {
    set, what: `страница «${title}»`, current: snapNow,
    reload: (s) => { load(s); draw(); bar.refresh(); },
    reopen: () => openPage(el, page, head),
    check: () => (state.ru.title.trim() ? '' : 'Заполните заголовок страницы (RU)'),
  });
  // кнопка предпросмотра для телефона
  const pb = document.createElement('button');
  pb.type = 'button'; pb.className = 'btn sec sm am-prev-btn'; pb.setAttribute('aria-label', 'Предпросмотр');
  pb.innerHTML = '👁<span class="am-long"> Предпросмотр</span>';
  el.querySelector('.am-savebar .am-sp')!.after(pb);
  pb.addEventListener('click', () => el.classList.toggle('am-prev-on'));
  el.querySelector('.am-prev-x')!.addEventListener('click', () => el.classList.remove('am-prev-on'));

  function drawPrev() {
    const s = state[lang];
    prev.innerHTML = `<h2 class="am-md-h">${esc(s.title || '…')}</h2>${s.description ? `<p class="am-md-d">${esc(s.description)}</p>` : ''}${md(s.body)}`;
  }
  function draw() {
    el.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
    (el.querySelector('[data-site]') as HTMLAnchorElement).href = `/${lang}/${page}/`;
    const s = state[lang], ru = state.ru;
    const ph = (v: string) => (lang !== 'ru' && v ? ` placeholder="RU: ${esc(v.slice(0, 120))}"` : '');
    fields.innerHTML = `
      <div class="am-f"><label for="pgT">Заголовок <span class="am-lang">${LANG_LABEL[lang]}</span></label><input id="pgT" class="am-input" value="${esc(s.title)}"${ph(ru.title)}></div>
      <div class="am-f"><label for="pgD">Описание для поиска <span class="am-lang">${LANG_LABEL[lang]}</span></label><small class="am-hint">1–2 предложения: их показывают Google и Яндекс под ссылкой.</small><input id="pgD" class="am-input" value="${esc(s.description)}"${ph(ru.description)}></div>
      <div class="am-f"><label for="pgB">Текст <span class="am-lang">${LANG_LABEL[lang]}</span></label>
        <div class="am-mdbar" role="toolbar" aria-label="Оформление">
          <button type="button" data-md="b" title="Жирный (Ctrl+B)"><b>Ж</b></button><button type="button" data-md="i" title="Курсив (Ctrl+I)"><i>К</i></button>
          <button type="button" data-md="h" title="Подзаголовок">H</button><button type="button" data-md="ul" title="Список">• Список</button><button type="button" data-md="a" title="Ссылка">🔗 Ссылка</button>
        </div>
        <textarea id="pgB" class="am-input am-mdta" rows="16">${esc(s.body)}</textarea>
        <small class="am-hint">**жирный**, *курсив*, «## Подзаголовок», «- пункт списка», [текст](https://адрес)</small></div>`;
    const t = fields.querySelector<HTMLInputElement>('#pgT')!, d = fields.querySelector<HTMLInputElement>('#pgD')!, b = fields.querySelector<HTMLTextAreaElement>('#pgB')!;
    const changed = () => { drawPrev(); bar.refresh(); };
    t.addEventListener('input', () => { s.title = t.value; changed(); });
    d.addEventListener('input', () => { s.description = d.value; changed(); });
    b.addEventListener('input', () => { s.body = b.value; changed(); });
    const wrap = (before: string, after = before, linePrefix = false) => {
      const a = b.selectionStart, z = b.selectionEnd, v = b.value;
      if (linePrefix) {
        const ls = v.lastIndexOf('\n', a - 1) + 1;
        b.setRangeText(before, ls, ls, 'end');
      } else {
        const sel = v.slice(a, z) || 'текст';
        b.setRangeText(before + sel + after, a, z, 'select');
        b.setSelectionRange(a + before.length, a + before.length + sel.length);
      }
      b.focus(); s.body = b.value; changed();
    };
    fields.querySelectorAll<HTMLElement>('[data-md]').forEach((btn) => btn.addEventListener('click', () => {
      const k = btn.dataset.md;
      if (k === 'b') wrap('**'); else if (k === 'i') wrap('*'); else if (k === 'h') wrap('## ', '', true); else if (k === 'ul') wrap('- ', '', true);
      else if (k === 'a') wrap('[', '](https://)');
    }));
    b.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); wrap('**'); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); wrap('*'); }
    });
    drawPrev();
  }
  el.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang!; draw(); }));
  draw();
}
