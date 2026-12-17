/**
 * Файлы и материалы: загрузка PDF, картинок и аудио в public/uploads (сразу в main, на сайте файл
 * виден только по ссылке), список материалов страницы «Материалы» (src/data/materials.json, черновик
 * и публикация как у уроков) и настройки сайта (src/data/site.json).
 */
import { FileSet, type Snapshot } from './session';
import { mountSaveBar } from './savebar';
import { Form } from './form';
import { emptyLoc, type Field } from './schema';
import { listDir, commitFiles, blobSha, MAIN, type DirEntry } from './github';
import { esc, ask, toast, plural } from './ui';
import { LANGS, LANG_LABEL, PATHS, COURSE, summary } from './data';

type Head = (t: string, crumb?: string, actions?: string) => string;
const fmt = (d: any) => JSON.stringify(d, null, 2) + '\n';
const norm = (t: string) => fmt(JSON.parse(t));
const UPLOADS = PATHS.uploads;
const PUBLIC = '/uploads/';
/** Cloudflare отдаёт статические файлы до 25 МБ */
export const MAX_SIZE = 25 * 1024 * 1024;

/* ---------- имена файлов ---------- */
const TR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
  я: 'ya', ғ: 'g', қ: 'q', ҳ: 'h', ҷ: 'j', ӣ: 'i', ӯ: 'u', ў: 'o',
};
/** «Карточки урока 1.PDF» → «kartochki-uroka-1.pdf»: латиница, цифры и дефисы, чтобы адрес работал везде */
export function safeName(name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const base = (dot > 0 ? name.slice(0, dot) : name).toLowerCase()
    .replace(/[а-яёғқҳҷӣӯў]/g, (c) => TR[c] ?? '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file';
  return ext ? `${base}.${ext}` : base;
}
const kind = (n: string) => (/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(n) ? 'img' : /\.(mp3|m4a|ogg|wav|aac|opus)$/i.test(n) ? 'audio' : /\.pdf$/i.test(n) ? 'pdf' : 'file');
const ICONS: Record<string, string> = { img: '🖼', audio: '🎧', pdf: '📄', file: '📎' };
export function size(n: number) {
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}
function readB64(f: File): Promise<{ b64: string; bytes: Uint8Array }> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const bytes = new Uint8Array(r.result as ArrayBuffer);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      res({ b64: btoa(bin), bytes });
    };
    r.onerror = () => rej(new Error(`Не удалось прочитать файл ${f.name}`));
    r.readAsArrayBuffer(f);
  });
}

/* ---------- материалы ---------- */
const ITEM_ORDER = ['id', 'type', 'course', 'format', 'file', 'page', 'price', 'payUrl', 'title', 'description'];
const ordered = (x: any) => Object.fromEntries([...ITEM_ORDER.filter((k) => k in x), ...Object.keys(x).filter((k) => !ITEM_ORDER.includes(k))].map((k) => [k, x[k]]));

function materialFields(uploads: () => string[]): Field[] {
  return [{
    k: 'items', t: 'list', label: 'Материалы на странице «Материалы»', add: 'Материал',
    hint: 'Порядок здесь = порядок на сайте. Бесплатные показываются в разделе «Бесплатно», платные — в «Платные материалы».',
    sum: (x: any) => `${x?.title?.ru || x?.id || 'Новый материал'}  ·  ${x?.type === 'paid' ? `платно${x.price ? ', ' + x.price : ''}` : 'бесплатно'}`,
    blank: () => ({ id: '', type: 'free', course: 'korean', format: 'PDF', title: emptyLoc(), description: emptyLoc() }),
    of: [
      { k: 'title', t: 'loc', label: 'Название' },
      { k: 'description', t: 'locTxt', label: 'Описание' },
      { k: 'type', t: 'sel', label: 'Доступ', opts: [['free', 'Бесплатно'], ['paid', 'Платно']] },
      { k: 'format', t: 'str', label: 'Формат', hint: 'Подпись на карточке, например «PDF · A4».' },
      { k: 'file', t: 'str', label: 'Файл для скачивания', hint: 'Начните вводить /uploads/… и выберите загруженный файл. Пусто — кнопка ведёт на страницу ниже.', suggest: uploads },
      { k: 'page', t: 'str', label: 'Или страница сайта', hint: 'Например materials/korean-lesson-1-cards/' },
      { k: 'price', t: 'str', label: 'Цена', hint: 'Только для платных, например «5 USD».' },
      { k: 'payUrl', t: 'str', label: 'Платёжная ссылка', hint: 'Ссылка на оплату. Пока пусто, на сайте кнопка «Скоро».' },
      { k: 'id', t: 'str', label: 'Короткое имя (латиницей)', hint: 'Без пробелов, например korean-lesson-2-cards. Должно быть разным у всех материалов.' },
      { k: 'course', t: 'str', label: 'Курс', hint: 'korean' },
    ],
  }];
}

export async function openFiles(el: HTMLElement, head: Head) {
  const MAT = PATHS.materials;
  const set = new FileSet('materials', [MAT], norm);
  const [snap, list] = await Promise.all([set.load(), listDir(UPLOADS)]);
  if (document.getElementById('amMain') !== el) return;
  let files: DirEntry[] = list.filter((f) => f.type === 'file' && f.name !== '.gitkeep');
  let data: any, orig: any;
  const load = (s: Snapshot) => { data = JSON.parse(s[MAT] || '{"items":[]}'); orig = JSON.parse(JSON.stringify(data)); };
  load(snap);
  const current = (): Snapshot => ({ [MAT]: fmt({ ...data, items: (data.items || []).map(ordered) }) });

  el.innerHTML = `${head('Файлы', 'PDF, картинки и аудио', `<a class="btn sec sm" href="/ru/materials/" target="_blank" rel="noopener">«Материалы» на сайте ↗</a>`)}
    <section class="am-card am-files">
      <header class="am-form-h"><h2>Загруженные файлы</h2><span class="am-count" data-fcount></span><span class="am-sp"></span>
        <label class="btn sm am-upbtn">+ Загрузить<input type="file" multiple data-up hidden accept=".pdf,.csv,.zip,.apkg,image/*,audio/*"></label></header>
      <div class="am-drop" data-drop tabindex="0"><b>Перетащите файлы сюда</b><span>PDF, картинки, аудио, до 25 МБ. Файл сразу попадает на сайт по адресу /uploads/имя и виден только тем, у кого есть ссылка.</span></div>
      <ul class="am-flist" data-flist></ul>
    </section>
    <section class="am-card am-form am-mats">
      <header class="am-form-h"><h2>Материалы</h2><span class="am-sp"></span>
        <div class="am-tabs" role="tablist" aria-label="Язык">${LANGS.map((l) => `<button type="button" role="tab" data-lang="${l}">${LANG_LABEL[l]}</button>`).join('')}</div></header>
      <div class="am-fields"></div>
    </section>`;

  const flist = el.querySelector<HTMLElement>('[data-flist]')!;
  const fieldsEl = el.querySelector<HTMLElement>('.am-mats .am-fields')!;
  const urls = () => files.map((f) => PUBLIC + f.name);
  const form = new Form(data, orig, () => bar.refresh());
  const drawForm = () => {
    form.data = data; form.orig = orig;
    el.querySelectorAll<HTMLElement>('.am-mats [data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === form.lang));
    form.render(fieldsEl, materialFields(urls));
  };
  const bar = mountSaveBar(el, {
    set, what: 'материалы', current,
    reload: (s) => { load(s); drawForm(); bar.refresh(); },
    reopen: () => openFiles(el, head),
    check: () => {
      const items: any[] = data.items || [];
      const seen = new Set<string>();
      for (const [i, x] of items.entries()) {
        const n = `Материал ${i + 1}`;
        if (!String(x.title?.ru || '').trim()) return `${n}: заполните название (RU)`;
        if (!/^[a-z0-9][a-z0-9-]*$/.test(x.id || '')) return `${n}: короткое имя — латиница, цифры и дефисы`;
        if (seen.has(x.id)) return `${n}: короткое имя «${x.id}» уже занято`;
        seen.add(x.id);
        if (!x.file && !x.page && x.type !== 'paid') return `${n}: укажите файл или страницу сайта`;
      }
      return '';
    },
  });
  el.querySelectorAll<HTMLElement>('.am-mats [data-lang]').forEach((b) => b.addEventListener('click', () => { form.lang = b.dataset.lang!; drawForm(); }));

  /** где используется файл (материалы на экране + опубликованные) */
  const usedIn = (name: string) => {
    const u = PUBLIC + name;
    return (data.items || []).filter((x: any) => x.file === u).map((x: any) => x.title?.ru || x.id);
  };
  function drawFiles() {
    el.querySelector('[data-fcount]')!.textContent = files.length ? String(files.length) : '';
    files.sort((a, b) => a.name.localeCompare(b.name));
    flist.innerHTML = files.length ? files.map((f, i) => {
      const k = kind(f.name), used = usedIn(f.name);
      return `<li data-i="${i}">
        <span class="am-fic">${k === 'img' ? `<img src="${PUBLIC}${esc(f.name)}" alt="" loading="lazy" onerror="this.replaceWith('${ICONS.img}')">` : ICONS[k]}</span>
        <span class="am-fname"><b>${esc(f.name)}</b><small>${size(f.size)}${used.length ? ` · в материале «${esc(used.join('», «'))}»` : ''}</small></span>
        <span class="am-sp"></span>
        <button type="button" class="btn txt sm" data-copy>Копировать адрес</button>
        <a class="btn txt sm" href="${PUBLIC}${esc(f.name)}" target="_blank" rel="noopener">Открыть ↗</a>
        <button type="button" class="btn txt sm bad" data-del aria-label="Удалить ${esc(f.name)}">Удалить</button></li>`;
    }).join('') : '<li class="am-empty">Пока ни одного файла.</li>';
    flist.querySelectorAll<HTMLElement>('li[data-i]').forEach((li) => {
      const f = files[+li.dataset.i!];
      li.querySelector('[data-copy]')!.addEventListener('click', async () => {
        const url = location.origin + PUBLIC + f.name;
        try { await navigator.clipboard.writeText(url); toast('Адрес скопирован', 'ok'); } catch { toast(url); }
      });
      li.querySelector('[data-del]')!.addEventListener('click', () => remove(f));
    });
  }

  let busy = false;
  async function upload(list: File[]) {
    if (busy || !list.length) return;
    busy = true;
    el.querySelector('.am-files')!.classList.add('busy');
    let done = 0;
    try {
      for (const file of list) {
        if (file.size > MAX_SIZE) { toast(`${file.name}: больше 25 МБ, сайт такой файл не отдаст. Сожмите его или разделите.`, 'bad'); continue; }
        const name = safeName(file.name);
        const old = files.find((f) => f.name === name);
        if (old && !(await ask({ title: `Заменить ${name}?`, text: 'Файл с таким именем уже есть. Старый будет заменён новым, ссылки на него останутся рабочими.', ok: 'Заменить', danger: true }))) continue;
        toast(`Загружаю ${name}…`);
        const { b64, bytes } = await readB64(file);
        await commitFiles(MAIN, [{ path: `${UPLOADS}/${name}`, text: '', b64, expect: old ? old.sha : null }], `Админка: загружен файл ${name}`);
        const entry = { name, path: `${UPLOADS}/${name}`, sha: await blobSha(bytes), size: file.size, type: 'file' as const };
        files = [...files.filter((f) => f.name !== name), entry];
        done++;
      }
      if (done) {
        toast(`${done === 1 ? 'Файл загружен' : `Загружено ${done} ${plural(done, 'файл', 'файла', 'файлов')}`}. На сайте появится примерно через 2 минуты.`, 'ok');
        summary(true);
      }
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'bad'); }
    finally { busy = false; el.querySelector('.am-files')?.classList.remove('busy'); drawFiles(); drawForm(); }
  }
  async function remove(f: DirEntry) {
    const used = usedIn(f.name);
    const text = used.length
      ? `Файл указан в материале «${used.join('», «')}». После удаления кнопка «Скачать» там перестанет работать.`
      : 'Файл пропадёт с сайта примерно через 2 минуты. Ссылки на него перестанут работать.';
    if (!(await ask({ title: `Удалить ${f.name}?`, text, ok: 'Удалить файл', danger: true }))) return;
    try {
      await commitFiles(MAIN, [{ path: f.path, text: null, expect: f.sha }], `Админка: удалён файл ${f.name}`);
      files = files.filter((x) => x !== f);
      toast('Файл удалён', 'ok');
      summary(true);
      drawFiles(); drawForm();
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'bad'); }
  }

  const inp = el.querySelector<HTMLInputElement>('[data-up]')!;
  inp.addEventListener('change', () => { upload([...(inp.files || [])]); inp.value = ''; });
  const drop = el.querySelector<HTMLElement>('[data-drop]')!;
  drop.addEventListener('click', () => inp.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('on'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('on'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('on'); upload([...(e.dataTransfer?.files || [])]); });

  drawFiles();
  drawForm();
}

/* ---------- настройки сайта ---------- */
const SITE_FIELDS: Field[] = [
  { k: 'name', t: 'str', label: 'Название сайта', hint: 'В шапке, во вкладке браузера и в письмах.' },
  { k: 'email', t: 'str', label: 'Почта для связи', hint: 'Показывается на странице «Контакты».' },
  { k: 'telegram', t: 'str', label: 'Telegram', hint: '@имя. Пусто — строка на странице «Контакты» не показывается.' },
  { k: 'adsense.enabled', t: 'bool', label: 'Показывать рекламу AdSense' },
  { k: 'adsense.client', t: 'str', label: 'ID клиента AdSense', hint: 'ca-pub-… из кабинета AdSense. Пока реклама выключена, на её месте серые заглушки.' },
];

/** Форма по схеме над одним JSON-файлом: черновик в ветке admin/<name>, «Опубликовать» — в main. */
export async function openJsonForm(host: HTMLElement, o: {
  name: string; path: string; title: string; what: string; fields: Field[]; langs?: boolean;
  reopen: () => void; check?: (d: any) => string; slot?: string;
}) {
  const set = new FileSet(o.name, [o.path], norm);
  const snap = await set.load();
  let data: any, orig: any;
  const load = (s: Snapshot) => { data = JSON.parse(s[o.path] || '{}'); orig = JSON.parse(JSON.stringify(data)); };
  load(snap);
  const box = document.createElement('section');
  box.className = 'am-card am-set am-form';
  box.innerHTML = `<header class="am-form-h"><h2>${esc(o.title)}</h2><span class="am-sp"></span>${o.langs
    ? `<div class="am-tabs" role="tablist" aria-label="Язык">${LANGS.map((l) => `<button type="button" role="tab" data-lang="${l}">${LANG_LABEL[l]}</button>`).join('')}</div>` : ''}</header><div class="am-fields"></div>`;
  const slot = host.querySelector(o.slot || '[data-slot]');
  if (slot) slot.replaceWith(box); else host.append(box);
  const form = new Form(data, orig, () => bar.refresh());
  const draw = () => {
    form.data = data; form.orig = orig;
    box.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === form.lang));
    form.render(box.querySelector('.am-fields')!, o.fields);
  };
  box.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => { form.lang = b.dataset.lang!; draw(); }));
  const bar = mountSaveBar(host, {
    set, what: o.what, current: () => ({ [o.path]: fmt(data) }),
    reload: (s) => { load(s); draw(); bar.refresh(); },
    reopen: o.reopen,
    check: o.check && (() => o.check!(data)),
  });
  draw();
}

export function openSiteSettings(host: HTMLElement, reopen: () => void) {
  return openJsonForm(host, {
    name: 'site', path: 'src/data/site.json', title: 'Сайт и контакты', what: 'настройки сайта', fields: SITE_FIELDS, reopen, slot: '[data-siteset]',
    check: (data) => {
      if (!String(data.name || '').trim()) return 'Заполните название сайта';
      if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return 'Почта для связи выглядит неправильно';
      if (data.adsense?.enabled && !/^ca-pub-\d+$/.test(data.adsense.client || '')) return 'Чтобы включить рекламу, укажите ID клиента вида ca-pub-1234567890';
      return '';
    },
  });
}

/* ---------- темы курса ---------- */
const COURSE_FIELDS: Field[] = [
  { k: 'title', t: 'loc', label: 'Название курса' },
  { k: 'ko', t: 'str', label: 'По-корейски', ko: true },
  { k: 'hz', t: 'str', label: 'Иероглифами', zh: true },
  {
    k: 'blocks', t: 'list', label: 'Блоки курса', add: 'Блок',
    hint: 'Сворачиваемые разделы на странице курса. Блок 0 — уроки 0.1–0.6, дальше каждые 6 уроков (5 уроков и «Повторение и тест»). Цвет — полоса, кружок и номера уроков блока.',
    sum: (x: any) => `${x?.number ?? '?'}. ${x?.title?.ru || '…'}`,
    blank: () => ({ number: 0, title: emptyLoc(), color: '#2bb3a3' }),
    of: [
      { k: 'number', t: 'num', label: 'Номер' },
      { k: 'title', t: 'loc', label: 'Название' },
      { k: 'color', t: 'str', label: 'Цвет', hint: 'Например #9466f7' },
    ],
  },
  {
    k: 'topics', t: 'list', label: 'Темы курса', add: 'Тема',
    hint: 'Карточки на странице курса. Ссылка на урок и «готово / скоро» обновляются сами, когда вы публикуете урок.',
    sum: (x: any) => `${x?.number ?? '?'}. ${x?.title?.ru || '…'}  ·  ${x?.status === 'ready' ? 'готово' : 'скоро'}`,
    blank: () => ({ number: 0, hz: '', status: 'soon', ko: '', title: emptyLoc() }),
    of: [
      { k: 'number', t: 'num', label: 'Номер' },
      { k: 'title', t: 'loc', label: 'Тема' },
      { k: 'ko', t: 'str', label: 'По-корейски', ko: true },
      { k: 'hz', t: 'str', label: 'Иероглифами', zh: true },
      { k: 'status', t: 'sel', label: 'Статус', opts: [['ready', 'Готово'], ['soon', 'Скоро']] },
      { k: 'track', t: 'sel', label: 'В каких курсах', opts: [['', 'В обоих курсах'], ['learn', 'Только в обычном курсе (без китайского)']] },
      { k: 'lesson', t: 'str', label: 'Урок (адрес)', hint: 'Например lesson-7. Пусто — карточка без ссылки.' },
    ],
  },
];
export function openCourse(host: HTMLElement, reopen: () => void) {
  return openJsonForm(host, {
    name: `${COURSE}-course`, path: PATHS.course, title: COURSE === 'japanese' ? 'Японский' : 'Корейский', what: 'темы курса', fields: COURSE_FIELDS, langs: true, reopen,
    check: (d) => ((d.topics || []).some((t: any) => t.status === 'ready' && !t.lesson) ? 'У темы со статусом «Готово» должен быть указан урок' : ''),
  });
}
