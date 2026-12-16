/**
 * Форма по описанию полей (schema.ts). Правит объект данных на месте, ничего лишнего не добавляет:
 * если поле было пустым и в исходном файле его не было, ключ не появляется.
 */
import type { Field } from './schema';
import { emptyLoc } from './schema';
import { esc, ask } from './ui';
import { LANG_LABEL } from './data';
import { wordsGrid } from './grid';

type Path = (string | number)[];

export function getPath(obj: any, path: Path): any {
  let o = obj;
  for (const k of path) { if (o == null) return undefined; o = o[k as any]; }
  return o;
}
const isEmpty = (v: any) => v === '' || v === undefined || v === null || (Array.isArray(v) && v.length === 0)
  || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(isEmpty));

export class Form {
  lang = 'ru';
  constructor(public data: any, public orig: any, public onChange: () => void) {}

  set(path: Path, value: any) {
    const wasAbsent = getPath(this.orig, path) === undefined;
    if (isEmpty(value) && wasAbsent) { this.remove(path); this.onChange(); return; }
    let o = this.data;
    for (let i = 0; i < path.length - 1; i++) {
      const k = path[i];
      if (o[k] == null || typeof o[k] !== 'object') o[k] = typeof path[i + 1] === 'number' ? [] : {};
      o = o[k];
    }
    o[path[path.length - 1]] = value;
    this.onChange();
  }
  /** удалить ключ и пустых родителей, которых не было в исходном файле */
  private remove(path: Path) {
    for (let n = path.length; n > 0; n--) {
      const parent = getPath(this.data, path.slice(0, n - 1));
      if (!parent || typeof parent !== 'object') return;
      const key = path[n - 1];
      if (Array.isArray(parent)) return;
      if (n === path.length || (isEmpty(parent[key]) && getPath(this.orig, path.slice(0, n)) === undefined)) delete parent[key];
      else return;
    }
  }

  /* ---------- отрисовка ---------- */
  render(el: HTMLElement, fields: Field[], base: Path = []) {
    el.innerHTML = '';
    for (const f of fields) el.append(this.field(f, f.k ? [...base, ...splitKey(f.k)] : base));
  }

  private field(f: Field, path: Path): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = `am-f am-f-${f.t}${f.wide ? ' wide' : ''}`;
    const id = 'f' + Math.random().toString(36).slice(2, 9);
    const label = (extra = '') => `<label for="${id}">${esc(f.label)}${extra}</label>${f.hint ? `<small class="am-hint">${esc(f.hint)}</small>` : ''}`;
    const cls = `am-input${f.ko ? ' ko' : ''}${f.zh ? ' zhf' : ''}`;
    const v = getPath(this.data, path);

    switch (f.t) {
      case 'note':
        wrap.innerHTML = `<p class="am-note">${esc(f.label)}</p>`;
        return wrap;
      case 'str': case 'int': case 'num': {
        const opts = f.suggest?.() || [];
        const dl = opts.length ? `<datalist id="${id}l">${opts.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
        wrap.innerHTML = `${label()}<input id="${id}" class="${cls}" ${f.t === 'int' ? 'type="number" inputmode="numeric" step="1"' : f.t === 'num' ? 'type="number" inputmode="decimal" step="any"' : 'type="text"'}${dl ? ` list="${id}l"` : ''} value="${esc(v ?? '')}">${dl}`;
        const inp = wrap.querySelector('input')!;
        inp.addEventListener('input', () => this.set(path, f.t === 'int' ? (inp.value === '' ? '' : parseInt(inp.value, 10)) : f.t === 'num' ? (inp.value === '' ? '' : Number(inp.value)) : inp.value));
        return wrap;
      }
      case 'txt': {
        wrap.innerHTML = `${label()}<textarea id="${id}" class="${cls}" rows="2">${esc(v ?? '')}</textarea>`;
        const ta = wrap.querySelector('textarea')!;
        autoGrow(ta);
        ta.addEventListener('input', () => this.set(path, ta.value));
        return wrap;
      }
      case 'loc': case 'locTxt': {
        const cur = v?.[this.lang] ?? '';
        const ruText = this.lang !== 'ru' ? (v?.ru ?? '') : '';
        const tag = `<span class="am-lang">${LANG_LABEL[this.lang]}</span>`;
        const ph = ruText ? ` placeholder="RU: ${esc(ruText.replace(/<[^>]+>/g, ''))}"` : '';
        wrap.innerHTML = f.t === 'loc'
          ? `${label(tag)}<input id="${id}" class="${cls}" type="text" value="${esc(cur)}"${ph}>`
          : `${label(tag)}<textarea id="${id}" class="${cls}" rows="2"${ph}>${esc(cur)}</textarea>`;
        const inp = wrap.querySelector<HTMLInputElement | HTMLTextAreaElement>('input,textarea')!;
        if (inp instanceof HTMLTextAreaElement) autoGrow(inp);
        if (v && !cur && this.lang !== 'ru' && v.ru) wrap.classList.add('missing');
        inp.addEventListener('input', () => {
          wrap.classList.remove('missing');
          const obj = getPath(this.data, path);
          if (obj && typeof obj === 'object') { this.set([...path, this.lang], inp.value); }
          else if (inp.value) { this.set(path, { ...emptyLoc(), [this.lang]: inp.value }); }
        });
        return wrap;
      }
      case 'bool': {
        wrap.innerHTML = `<label class="am-switch"><input id="${id}" type="checkbox" ${v ? 'checked' : ''}><i></i><span>${esc(f.label)}</span></label>`;
        const inp = wrap.querySelector('input')!;
        inp.addEventListener('change', () => this.set(path, inp.checked));
        return wrap;
      }
      case 'sel': {
        wrap.innerHTML = `${label()}<select id="${id}" class="am-input">${f.opts!.map(([val, l]) => `<option value="${esc(val)}" ${String(v ?? '') === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
        const s = wrap.querySelector('select')!;
        s.addEventListener('change', () => this.set(path, s.value));
        return wrap;
      }
      case 'lines': {
        const arr: string[] = Array.isArray(v) ? v : [];
        wrap.innerHTML = `${label()}<textarea id="${id}" class="${cls}" rows="${Math.max(2, arr.length)}">${esc(arr.join('\n'))}</textarea>`;
        const ta = wrap.querySelector('textarea')!;
        autoGrow(ta);
        ta.addEventListener('input', () => this.set(path, ta.value.split('\n').map((s) => s.trim()).filter(Boolean)));
        return wrap;
      }
      case 'obj': {
        const d = document.createElement('details');
        d.className = 'am-obj';
        d.open = !isEmpty(v);
        d.innerHTML = `<summary>${esc(f.label)}</summary><div class="am-obj-in"></div>`;
        this.render(d.querySelector('.am-obj-in')!, f.of!, path);
        wrap.append(d);
        return wrap;
      }
      case 'grid':
        if (matchMedia('(max-width:760px)').matches) {
          // на телефоне таблица неудобна: слова карточками
          return this.list({ ...f, t: 'list', label: 'Слова', add: 'Слово', blank: () => ({ ko: '', rom: '', meaning: emptyLoc() }),
            sum: (x: any) => `${x.ko || '…'}${x.trad ? '  ' + x.trad : ''}  ·  ${x.meaning?.[this.lang] || x.meaning?.ru || ''}` }, path, wrap);
        }
        wrap.append(wordsGrid(this, path));
        return wrap;
      case 'list': case 'locList':
        return this.list(f, path, wrap);
    }
  }

  private list(f: Field, path: Path, wrap: HTMLElement): HTMLElement {
    const draw = (openIdx = -1) => {
      const arr: any[] = Array.isArray(getPath(this.data, path)) ? getPath(this.data, path) : [];
      wrap.innerHTML = `<div class="am-list-h"><b>${esc(f.label)}</b><span class="am-count">${arr.length || ''}</span></div>${f.hint ? `<small class="am-hint">${esc(f.hint)}</small>` : ''}<div class="am-items"></div>
        <button type="button" class="btn sec sm am-add">+ ${esc(f.add || 'Добавить')}</button>`;
      const box = wrap.querySelector('.am-items')!;
      arr.forEach((item, i) => {
        const ip = [...path, i];
        const ctl = `<span class="am-ctl"><button type="button" data-up title="Выше" ${i ? '' : 'disabled'}>↑</button><button type="button" data-down title="Ниже" ${i < arr.length - 1 ? '' : 'disabled'}>↓</button><button type="button" data-del title="Удалить">✕</button></span>`;
        let card: HTMLElement;
        if (f.t === 'locList') {
          card = document.createElement('div');
          card.className = 'am-item am-item-loc';
          card.innerHTML = `<span class="am-ix">${i + 1}</span><div class="am-item-body"></div>${ctl}`;
          this.render(card.querySelector('.am-item-body')!, [{ k: '', t: 'loc', label: '' }], ip);
        } else if (f.inline) {
          card = document.createElement('div');
          card.className = 'am-item am-item-inline';
          card.innerHTML = `<span class="am-ix">${i + 1}</span><div class="am-item-body am-row-fields"></div>${ctl}`;
          this.render(card.querySelector('.am-item-body')!, f.of!, ip);
        } else {
          const d = document.createElement('details');
          d.className = 'am-item';
          d.open = !!f.open || i === openIdx;
          const sum = () => esc(f.sum ? f.sum(getPath(this.data, ip)) : `${i + 1}`);
          d.innerHTML = `<summary><span class="am-ix">${i + 1}</span><span class="am-sum">${sum()}</span>${ctl}</summary><div class="am-item-body"></div>`;
          this.render(d.querySelector('.am-item-body')!, f.of!, ip);
          d.addEventListener('input', () => { d.querySelector('.am-sum')!.innerHTML = sum(); });
          card = d;
        }
        card.querySelector('[data-up]')!.addEventListener('click', (e) => { e.preventDefault(); move(i, -1); });
        card.querySelector('[data-down]')!.addEventListener('click', (e) => { e.preventDefault(); move(i, 1); });
        card.querySelector('[data-del]')!.addEventListener('click', async (e) => {
          e.preventDefault();
          const it = getPath(this.data, ip);
          if (!isEmpty(it) && !(await ask({ title: 'Удалить элемент?', text: f.sum ? f.sum(it).slice(0, 120) : undefined, ok: 'Удалить', danger: true }))) return;
          const a = getPath(this.data, path) as any[];
          a.splice(i, 1);
          this.onChange();
          draw();
        });
        box.append(card);
      });
      wrap.querySelector('.am-add')!.addEventListener('click', () => {
        const cur = getPath(this.data, path);
        const item = f.t === 'locList' ? emptyLoc() : (f.blank ? f.blank() : {});
        const at = Array.isArray(cur) ? cur.length : 0;
        if (Array.isArray(cur)) cur.push(item); else this.set(path, [item]);
        this.onChange();
        draw(at);
        const items = wrap.querySelectorAll<HTMLElement>('.am-item');
        const last = items[items.length - 1];
        last?.querySelector<HTMLElement>('input,textarea,select')?.focus();
        last?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    };
    const move = (i: number, d: number) => {
      const a = getPath(this.data, path) as any[];
      const j = i + d;
      if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]];
      this.onChange();
      draw();
    };
    draw();
    return wrap;
  }
}

function splitKey(k: string): Path { return k.split('.').filter(Boolean); }
function autoGrow(ta: HTMLTextAreaElement) {
  const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };
  ta.addEventListener('input', fit);
  requestAnimationFrame(fit);
}
