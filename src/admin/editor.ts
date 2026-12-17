/**
 * Редактор урока или «Повторения и теста»: шаги слева, поля в середине, живой предпросмотр справа.
 *
 * Сохранение (решение владельца):
 *  - «Сохранить черновик» — коммит в отдельную ветку admin/…; сайт не меняется;
 *  - «Опубликовать» — один коммит в main (вместе с карточкой урока в course.json), ветка черновика удаляется.
 * Защита данных: без правок ничего не отправляется; если файл на GitHub изменился после открытия,
 * ничего не записывается и показывается предупреждение; уход с несохранёнными правками — с подтверждением.
 */
import {
  readFile, readJson, branchHead, createBranch, deleteBranch, commitFiles, blobSha, draftBranch, gh,
  ConflictError, MAIN, REPO, type FileChange,
} from './github';
import { LESSON_STEPS, REVIEW_STEPS, BLOCK_NAMES, type Step } from './schema';
import { Form } from './form';
import { renderPreview } from './preview';
import { esc, ago, ask, toast, setDirty, isDirty } from './ui';
import { LANGS, LANG_LABEL, PATHS, summary } from './data';

const fmt = (data: any) => JSON.stringify(data, null, 2) + '\n';
const norm = (text: string) => fmt(JSON.parse(text));
const clone = (x: any) => JSON.parse(JSON.stringify(x));

export interface EditorOpts { el: HTMLElement; path: string; kind: 'lesson' | 'review'; back: string; backTitle: string }

export async function openEditor(o: EditorOpts) {
  const { el, path, kind } = o;
  const branch = draftBranch(path);
  const stepsAll = kind === 'lesson' ? LESSON_STEPS : REVIEW_STEPS;

  // ---------- загрузка ----------
  const [mainFile, draftHead] = await Promise.all([readFile(path, MAIN), branchHead(branch)]);
  let main = { sha: mainFile.sha, text: norm(mainFile.text) };
  let draft: { sha: string; text: string; date: string } | null = null;
  if (draftHead) {
    const [f, c] = await Promise.all([readFile(path, branch), gh<any>(`/repos/${REPO}/git/commits/${draftHead}`)]);
    draft = { sha: f.sha, text: norm(f.text), date: c.committer?.date || c.author?.date };
    if (draft.text === main.text) { draft = null; deleteBranch(branch).catch(() => {}); } // пустой черновик
  }
  let base = draft ? draft.text : main.text;      // то, с чем сравниваем правки
  let data = JSON.parse(base);
  let form = new Form(data, clone(data), onChange);
  let stepId = 'main';
  let busy = false;
  if (document.getElementById('amMain') !== el) return;

  // ---------- разметка ----------
  el.innerHTML = `
    <header class="am-head">
      <div><div class="am-crumb"><a href="${o.back}">${esc(o.backTitle)}</a> › ${kind === 'review' ? 'Повторение и тест' : 'Урок'} <span data-num></span></div><h1 data-title></h1></div>
      <span class="am-sp"></span>
      <label class="am-switch am-pubsw" title="Черновик урока не виден на сайте"><input type="checkbox" data-status><i></i><span>Виден на сайте</span></label>
      <a class="btn sec sm" data-site target="_blank" rel="noopener">На сайте ↗</a>
    </header>
    <div class="am-banner" data-banner hidden></div>
    <div class="am-ed">
      <nav class="am-card am-steps" aria-label="Шаги урока"></nav>
      <section class="am-card am-form">
        <header class="am-form-h"><h2 data-step></h2><span class="am-sp"></span>
          <div class="am-tabs" role="tablist" aria-label="Язык перевода">${LANGS.map((l) => `<button type="button" role="tab" data-lang="${l}">${LANG_LABEL[l]}</button>`).join('')}</div></header>
        <div class="am-fields"></div>
      </section>
      <aside class="am-card am-prev" aria-label="Предпросмотр">
        <div class="am-prev-h">👁 Как увидит ученик<span class="am-sp"></span><button type="button" class="ibtn am-ibtn am-prev-x" aria-label="Закрыть">✕</button></div>
        <div class="am-prev-b"></div>
      </aside>
    </div>
    <div class="am-savebar">
      <span class="am-save-note" data-note aria-live="polite"></span><span class="am-sp"></span>
      <button type="button" class="btn sec sm am-prev-btn" data-prevbtn aria-label="Предпросмотр">👁<span class="am-long"> Предпросмотр</span></button>
      <button type="button" class="btn txt sm" data-undo>Отменить</button>
      <button type="button" class="btn sec" data-save><span class="am-long">Сохранить черновик</span><span class="am-short">Черновик</span></button>
      <button type="button" class="btn" data-pub>Опубликовать</button>
    </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const fieldsEl = $('.am-fields'), prevEl = $('.am-prev-b'), stepsEl = $('.am-steps');
  const statusSw = $<HTMLInputElement>('[data-status]');

  // ---------- шаги ----------
  const steps = (): Step[] => {
    const ids: string[] = (data.blocks || []).map((b: any) => b.id);
    const byId = new Map(stepsAll.map((s) => [s.block || s.id, s]));
    return [stepsAll[0], ...ids.map((id) => byId.get(id)).filter((s): s is Step => !!s && s.id !== 'main')];
  };
  function drawSteps() {
    const list = steps();
    if (!list.some((s) => s.id === stepId)) stepId = 'main';
    stepsEl.innerHTML = list.map((s, i) => {
      const b = (data.blocks || []).find((x: any) => x.id === s.block);
      return `<button type="button" class="${s.id === stepId ? 'on' : ''}" data-step-id="${s.id}"><i>${i || '★'}</i><span>${esc(s.title)}</span>${b ? `<small>${b.minutes} мин</small>` : ''}</button>`;
    }).join('');
    stepsEl.querySelectorAll<HTMLElement>('[data-step-id]').forEach((b) => b.addEventListener('click', () => {
      stepId = b.dataset.stepId!; drawSteps(); drawForm();
      if (matchMedia('(max-width:1100px)').matches) el.querySelector('.am-form')!.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }));
  }
  function drawForm() {
    const s = steps().find((x) => x.id === stepId)!;
    $('[data-step]').textContent = s.title;
    el.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => { b.classList.toggle('on', b.dataset.lang === form.lang); b.setAttribute('aria-selected', String(b.dataset.lang === form.lang)); });
    form.render(fieldsEl, s.fields);
    // таблице слов нужна вся ширина: предпросмотр на этом шаге прячем (он доступен кнопкой 👁)
    el.querySelector('.am-ed')!.classList.toggle('am-wide', s.fields.some((f) => f.t === 'grid'));
    fieldsEl.classList.remove('am-in'); void fieldsEl.offsetWidth; fieldsEl.classList.add('am-in');
    drawPreview();
  }
  el.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => { form.lang = b.dataset.lang!; drawForm(); }));

  // ---------- предпросмотр ----------
  let pt = 0;
  function drawPreview() { prevEl.innerHTML = renderPreview(data, stepId, form.lang, kind); }
  const togglePrev = (on: boolean) => el.classList.toggle('am-prev-on', on);
  $('[data-prevbtn]').addEventListener('click', () => togglePrev(!el.classList.contains('am-prev-on')));
  $('.am-prev-x').addEventListener('click', () => togglePrev(false));

  // ---------- состояние ----------
  function changed() { return fmt(data) !== base; }
  function onChange() {
    clearTimeout(pt); pt = window.setTimeout(drawPreview, 120);
    refresh();
  }
  function refresh() {
    const dirty = changed();
    setDirty(dirty ? 'правки урока' : null);
    const t = (data.title && (data.title.ru || data.title.en)) || data.id;
    $('[data-title]').textContent = String(t).replace(/^Урок\s*\d+(?:\.\d+)?\.\s*/, '');
    $('[data-num]').textContent = String(data.number ?? '');
    statusSw.checked = data.status !== 'draft';
    ($('[data-site]') as HTMLAnchorElement).href = `/ru/learn/korean/${data.slug}/`;
    const note = $('[data-note]');
    const sameAsSite = fmt(data) === main.text;
    note.innerHTML = dirty ? '<b class="ch">Есть несохранённые правки</b>'
      : draft ? '<span class="dr">Черновик сохранён. На сайте пока прежняя версия.</span>'
      : '<span class="ok">Всё сохранено. На сайте эта же версия.</span>';
    ($('[data-undo]') as HTMLButtonElement).disabled = busy || !dirty;
    ($('[data-save]') as HTMLButtonElement).disabled = busy || !dirty;
    ($('[data-pub]') as HTMLButtonElement).disabled = busy || sameAsSite;
    const ban = $('[data-banner]');
    ban.hidden = !draft;
    if (draft) {
      ban.innerHTML = `<span>✏️ Вы правите <b>черновик</b>, сохранённый ${esc(ago(draft.date))}. Ученики пока видят прежнюю версию.</span><span class="am-sp"></span><button type="button" class="btn txt sm bad" data-dropdraft>Удалить черновик</button>`;
      ban.querySelector('[data-dropdraft]')!.addEventListener('click', dropDraft);
    }
    // точка «есть правки» у шагов не нужна: правки видны по полосе снизу
  }
  statusSw.addEventListener('change', () => {
    data.status = statusSw.checked ? 'ready' : 'draft';
    if (stepId === 'main') drawPreview();
    refresh();
  });

  function reloadFrom(text: string) {
    data = JSON.parse(text);
    const lang = form.lang;
    form = new Form(data, clone(data), onChange);
    form.lang = lang;
    drawSteps(); drawForm(); refresh();
  }

  // ---------- кнопки ----------
  $('[data-undo]').addEventListener('click', async () => {
    if (!(await ask({ title: 'Отменить правки?', text: 'Вернётся последняя сохранённая версия.', ok: 'Отменить правки', cancel: 'Оставить', danger: true }))) return;
    reloadFrom(base);
  });
  $('[data-save]').addEventListener('click', saveDraft);
  $('[data-pub]').addEventListener('click', publish);
  const onKey = (e: KeyboardEvent) => {
    if (!document.body.contains(el)) { removeEventListener('keydown', onKey); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (changed()) saveDraft(); }
  };
  addEventListener('keydown', onKey);

  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    busy = true; refresh();
    $('[data-note]').innerHTML = `<span class="am-spin"></span> ${esc(label)}`;
    try { await fn(); } catch (e) {
      if (e instanceof ConflictError) await conflict(e);
      else toast(e instanceof Error ? e.message : String(e), 'bad');
    } finally { busy = false; refresh(); }
  }

  async function saveDraft() {
    if (!changed()) { toast('Правок нет, сохранять нечего'); return; }
    const err = check(); if (err) { toast(err, 'bad'); return; }
    await run('Сохраняю черновик…', async () => {
      const text = fmt(data);
      let expect = draft ? draft.sha : main.sha;
      if (!(await branchHead(branch))) {
        const head = await branchHead(MAIN);
        await createBranch(branch, head!);
        expect = main.sha; // в новой ветке файл такой же, как в main сейчас — проверим, что он не менялся
      }
      await commitFiles(branch, [{ path, text, expect }], `Админка: черновик — ${title()}`);
      draft = { sha: await blobSha(text), text, date: new Date().toISOString() };
      base = text;
      form.orig = clone(data);
      setDirty(null);
      toast('Черновик сохранён. На сайте пока прежняя версия.', 'ok');
      summary(true);
    });
  }

  async function publish() {
    const text = fmt(data);
    if (text === main.text) { toast('На сайте уже эта версия'); return; }
    const err = check(); if (err) { toast(err, 'bad'); return; }
    const hidden = data.status === 'draft';
    if (!(await ask({
      title: 'Опубликовать на сайте?',
      text: hidden ? 'Урок отмечен как черновик: файл обновится, но ученики его не увидят, пока не включите «Виден на сайте».'
        : 'Правки появятся на сайте примерно через 2 минуты.',
      ok: 'Опубликовать',
    }))) return;
    await run('Публикую…', async () => {
      const changes: FileChange[] = [{ path, text, expect: main.sha }];
      const course = await courseChange(data, kind);
      if (course) changes.push(course);
      await commitFiles(MAIN, changes, `Админка: опубликовано — ${title()}`);
      main = { sha: await blobSha(text), text };
      if (draft) { await deleteBranch(branch); draft = null; }
      base = text;
      form.orig = clone(data);
      setDirty(null);
      toast(hidden ? 'Сохранено на сайте как черновик (ученики не видят)' : 'Опубликовано! Сайт обновится примерно через 2 минуты.', 'ok');
      summary(true);
    });
  }

  async function dropDraft() {
    if (!(await ask({ title: 'Удалить черновик правок?', text: 'Сохранённые в черновике правки пропадут. Урок вернётся к версии, которая на сайте.', ok: 'Удалить черновик', danger: true }))) return;
    await run('Удаляю черновик…', async () => {
      await deleteBranch(branch);
      draft = null;
      base = main.text;
      setDirty(null);
      reloadFrom(main.text);
      toast('Черновик удалён');
      summary(true);
    });
  }

  async function conflict(e: ConflictError) {
    const fresh = await ask({
      title: 'Файл изменился на GitHub',
      text: `${e.message} Возможно, его правили в другой вкладке или в старой админке. Ничего не записано, ваши правки пока на экране. Можно скопировать нужное и открыть свежую версию.`,
      ok: 'Открыть свежую версию', cancel: 'Остаться и скопировать',
    });
    if (!fresh) return;
    setDirty(null);
    await openEditor(o);
  }

  function title() { return `${kind === 'review' ? 'повторение и тест' : 'урок'} ${data.number} «${String(data.title?.ru || data.id).replace(/^Урок\s*\d+(?:\.\d+)?\.\s*/, '')}»`; }
  function check(): string {
    if (!data.title?.ru?.trim()) return 'Заполните название урока (RU)';
    if (!validNumber(data.number)) return 'Номер урока: целое число от 1 или урок блока 0 вида 0.1–0.9';
    for (const q of [...(data.review || []), ...(kind === 'lesson' ? (data.grammar?.exercise || []) : [])]) {
      if (q.answer && Array.isArray(q.options) && q.options.length && !q.options.includes(q.answer)) return `Правильный ответ «${q.answer}» не совпадает ни с одним вариантом`;
    }
    return '';
  }

  drawSteps(); drawForm(); refresh();
}

/**
 * Карточка урока в программе курса (course.json): ссылка на урок и «готово / скоро».
 * Возвращает правку файла или null, если менять нечего.
 */
async function courseChange(d: any, kind: 'lesson' | 'review'): Promise<FileChange | null> {
  const path = 'src/data/korean/course.json';
  const f = await readJson<any>(path, MAIN);
  const c = f.data;
  const want = d.status === 'draft' ? 'soon' : 'ready';
  let t = (c.topics || []).find((x: any) => x.lesson === d.slug) || (c.topics || []).find((x: any) => x.number === d.number);
  if (!t) {
    if (want !== 'ready') return null;
    // «Урок 7. Погода», «7-dars. …», «第7课 · …» → «Погода»
    const title = Object.fromEntries(Object.entries(d.title || {}).map(([k, v]) => [k, String(v).replace(/^(第\s*\d+\s*课|\d+-dars|[^\s\d]+\s+\d+)\s*[.·:]?\s*/u, '').trim()]));
    t = { number: d.number, lesson: d.slug, hz: d.hz || '', status: 'ready', title, ...(kind === 'review' ? { kind: 'review' } : {}), ...(d.track ? { track: d.track } : {}) };
    c.topics.push(t);
    c.topics.sort((a: any, b: any) => a.number - b.number);
  } else {
    if (t.lesson === d.slug && t.status === want) return null;
    t.lesson = d.slug;
    t.status = want;
  }
  return { path, text: fmt(c), expect: f.sha };
}

/** Новый урок: файл-заготовка в main со статусом «черновик» (на сайте не виден). */
export async function createLesson(number: number, lesson: any): Promise<string> {
  const path = `${PATHS.lessons}/${lesson.id}.json`;
  await commitFiles(MAIN, [{ path, text: fmt(lesson), expect: null }], `Админка: новый урок ${number} «${lesson.title.ru.replace(/^Урок\s*\d+(?:\.\d+)?\.\s*/, '')}» (черновик)`);
  return path;
}

/** Номер урока: 1, 2, 3… или 0.1–0.9 для блока 0 «Хангыль и звуки» (идёт перед уроком 1) */
export function validNumber(n: unknown): boolean {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return false;
  if (Number.isInteger(n)) return true;
  const d = Math.round(n * 10);
  return n < 1 && Math.abs(n * 10 - d) < 1e-9;
}

export const editorDirty = () => !!isDirty();
export { BLOCK_NAMES };
