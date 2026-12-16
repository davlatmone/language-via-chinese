/** Плашка черновика и полоса «Отменить · Сохранить черновик · Опубликовать» для переводов и страниц. */
import type { FileSet, Snapshot } from './session';
import { ConflictError } from './github';
import { esc, ago, ask, toast, setDirty } from './ui';
import { summary } from './data';

export interface SaveBarOpts {
  set: FileSet;
  current: () => Snapshot;
  reload: (s: Snapshot) => void;
  what: string;            // «переводы», «страница „О проекте“»
  reopen: () => void;      // открыть экран заново (после конфликта)
  check?: () => string;
}

export function mountSaveBar(host: HTMLElement, o: SaveBarOpts) {
  const banner = document.createElement('div');
  banner.className = 'am-banner';
  banner.dataset.banner = '';
  banner.hidden = true;
  const bar = document.createElement('div');
  bar.className = 'am-savebar';
  bar.innerHTML = `<span class="am-save-note" data-note aria-live="polite"></span><span class="am-sp"></span>
    <button type="button" class="btn txt sm" data-undo>Отменить</button>
    <button type="button" class="btn sec" data-save><span class="am-long">Сохранить черновик</span><span class="am-short">Черновик</span></button>
    <button type="button" class="btn" data-pub>Опубликовать</button>`;
  host.prepend(banner);
  host.append(bar);
  let busy = false;
  const $ = (s: string) => bar.querySelector<HTMLButtonElement>(s)!;

  function refresh() {
    const cur = o.current();
    const dirty = o.set.diff(cur).length > 0;
    const same = o.set.diff(cur, o.set.main).length === 0;
    setDirty(dirty ? o.what : null);
    const note = bar.querySelector('[data-note]')!;
    if (!busy) {
      note.innerHTML = dirty ? `<b class="ch">Есть несохранённые правки</b>`
        : o.set.draft ? '<span class="dr">Черновик сохранён. На сайте пока прежняя версия.</span>'
        : '<span class="ok">Всё сохранено. На сайте эта же версия.</span>';
    }
    $('[data-undo]').disabled = busy || !dirty;
    $('[data-save]').disabled = busy || !dirty;
    $('[data-pub]').disabled = busy || same;
    banner.hidden = !o.set.draft;
    if (o.set.draft) {
      banner.innerHTML = `<span>✏️ Открыт <b>черновик</b>, сохранённый ${esc(ago(o.set.draftDate))}. На сайте пока прежняя версия.</span><span class="am-sp"></span><button type="button" class="btn txt sm bad" data-dropdraft>Удалить черновик</button>`;
      banner.querySelector('[data-dropdraft]')!.addEventListener('click', drop);
    }
  }

  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    busy = true; refresh();
    bar.querySelector('[data-note]')!.innerHTML = `<span class="am-spin"></span> ${esc(label)}`;
    try { await fn(); } catch (e) {
      if (e instanceof ConflictError) {
        const fresh = await ask({
          title: 'Файл изменился на GitHub',
          text: `${e.message} Ничего не записано, ваши правки пока на экране. Можно скопировать нужное и открыть свежую версию.`,
          ok: 'Открыть свежую версию', cancel: 'Остаться и скопировать',
        });
        if (fresh) { setDirty(null); o.reopen(); }
      } else toast(e instanceof Error ? e.message : String(e), 'bad');
    } finally { busy = false; if (document.body.contains(bar)) refresh(); }
  }

  async function save() {
    const cur = o.current();
    if (!o.set.diff(cur).length) { toast('Правок нет, сохранять нечего'); return; }
    const err = o.check?.(); if (err) { toast(err, 'bad'); return; }
    await run('Сохраняю черновик…', async () => {
      await o.set.saveDraft(cur, `Админка: черновик — ${o.what}`);
      toast('Черновик сохранён. На сайте пока прежняя версия.', 'ok');
      summary(true);
    });
  }
  async function publish() {
    const cur = o.current();
    const err = o.check?.(); if (err) { toast(err, 'bad'); return; }
    if (!(await ask({ title: 'Опубликовать на сайте?', text: 'Правки появятся на сайте примерно через 2 минуты.', ok: 'Опубликовать' }))) return;
    await run('Публикую…', async () => {
      await o.set.publish(cur, `Админка: опубликовано — ${o.what}`);
      toast('Опубликовано! Сайт обновится примерно через 2 минуты.', 'ok');
      summary(true);
    });
  }
  async function drop() {
    if (!(await ask({ title: 'Удалить черновик правок?', text: 'Правки из черновика пропадут, вернётся версия с сайта.', ok: 'Удалить черновик', danger: true }))) return;
    await run('Удаляю черновик…', async () => {
      await o.set.dropDraft();
      o.reload({ ...o.set.main });
      toast('Черновик удалён');
      summary(true);
    });
  }

  $('[data-undo]').addEventListener('click', async () => {
    if (!(await ask({ title: 'Отменить правки?', text: 'Вернётся последняя сохранённая версия.', ok: 'Отменить правки', cancel: 'Оставить', danger: true }))) return;
    o.reload({ ...o.set.base() });
  });
  $('[data-save]').addEventListener('click', save);
  $('[data-pub]').addEventListener('click', publish);
  const onKey = (e: KeyboardEvent) => {
    if (!document.body.contains(bar)) { removeEventListener('keydown', onKey); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  };
  addEventListener('keydown', onKey);
  refresh();
  return { refresh };
}
