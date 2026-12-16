/**
 * Админка UniLing: вход через GitHub, каркас (боковое меню, нижнее меню на телефоне) и экраны.
 * Адреса экранов — в части после #: #/, #/lessons, #/translations …
 */
import { me, token, GitHubError, REPO, type GhUser } from './github';
import { loginWithPopup, logout } from './auth';
import { summary, LANGS, LANG_LABEL, type Summary, type LessonInfo } from './data';
import { esc, ago, plural, ask, askText, toast, canLeave, isDirty } from './ui';
import { openEditor, createLesson } from './editor';
import { newLesson } from './schema';

/* ---------- иконки ---------- */
const P = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON: Record<string, string> = {
  home: P('M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'),
  lessons: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7'),
  reviews: P('M4 4h16v16H4zM8 9l2 2 4-4M8 15h8'),
  pages: P('M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6'),
  files: P('M21 12l-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8'),
  translations: P('M3 5h10M8 3v2M5 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 8M13 21l4-9 4 9M14.5 18h5'),
  settings: P('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1'),
  more: P('M5 12h.01M12 12h.01M19 12h.01'),
  out: P('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9'),
  ext: P('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'),
  refresh: P('M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7'),
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13.2A8.5 8.5 0 1 1 10.8 3a6.6 6.6 0 0 0 10.2 10.2z" fill="currentColor"/></svg>',
};
const GH_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5a3.9 3.9 0 0 1 1-2.7 3.6 3.6 0 0 1 .1-2.7s.8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .4 1 .2 1.9.1 2.7a3.9 3.9 0 0 1 1 2.7c0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9V21c0 .3.2.6.7.5A10 10 0 0 0 12 2z"/></svg>';
const LOGO = (s = 36) => `<svg class="am-mark" width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="amg${s}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3cc9b8"/><stop offset="1" stop-color="#1e9c8e"/></linearGradient></defs><path d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H30l-12 9v-9h-4A10 10 0 0 1 4 40V16A10 10 0 0 1 14 6z" fill="url(#amg${s})"/><path d="M14 10h20" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/><text x="32" y="39" text-anchor="middle" font-family="'Noto Serif TC','PMingLiU',serif" font-weight="600" font-size="28" fill="#fff">語</text></svg>`;

/* ---------- разделы ---------- */
interface Section { id: string; title: string; stage?: string }
const SECTIONS: Section[] = [
  { id: 'home', title: 'Главная' },
  { id: 'lessons', title: 'Уроки' },
  { id: 'reviews', title: 'Выжимки' },
  { id: 'pages', title: 'Страницы', stage: 'Редактор страниц появится на этапе «Переводы и страницы».' },
  { id: 'files', title: 'Файлы', stage: 'Загрузка PDF, картинок и аудио — на этапе «Файлы».' },
  { id: 'translations', title: 'Переводы', stage: 'Таблица «фраза · RU · EN · UZ · TJ · 中» — на этапе «Переводы и страницы».' },
  { id: 'settings', title: 'Настройки' },
];
const MOBILE_NAV = ['home', 'lessons', 'translations', 'files'];

let user: GhUser | null = null;
const app = () => document.getElementById('admin')!;

/* ---------- запуск ---------- */
export async function start() {
  if (!token.get()) return showLogin();
  try {
    user = await me();
  } catch (e) {
    if (e instanceof GitHubError && e.status === 401) { token.clear(); return showLogin('Вход устарел, войдите ещё раз.'); }
    return showLogin(e instanceof Error ? e.message : String(e));
  }
  renderShell();
  addEventListener('hashchange', onHash);
  route();
}

/* ---------- вход ---------- */
function showLogin(error = '') {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  document.title = 'Вход · Админка UniLing';
  app().innerHTML = `<div class="am-login"><div class="am-card am-lbox">
    ${LOGO(64)}
    <h1>Админка UniLing</h1>
    <p class="am-mute">Уроки, страницы и переводы сайта. Вход только для владельца, через аккаунт GitHub.</p>
    <button class="btn am-gh" id="amLogin" type="button">${GH_MARK}Войти через GitHub</button>
    <p class="am-err" id="amErr" role="alert" ${error ? '' : 'hidden'}>${esc(error)}</p>
    <p class="am-small">Откроется окно GitHub. Пароль на этом сайте не хранится.</p>
    ${local ? `<details class="am-dev"><summary>Локальный запуск: вход по токену</summary>
      <p class="am-small">На компьютере без Cloudflare окно входа не работает. Вставьте личный токен GitHub с доступом к репозиторию ${esc(REPO)}.</p>
      <form id="amTok"><input class="am-input" name="t" type="password" autocomplete="off" placeholder="github_pat_…" required><button class="btn sec sm">Войти по токену</button></form></details>` : ''}
  </div></div>`;
  const err = document.getElementById('amErr')!;
  const btn = document.getElementById('amLogin') as HTMLButtonElement;
  btn.addEventListener('click', async () => {
    btn.disabled = true; err.hidden = true;
    try {
      await loginWithPopup();
      await start();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (m) { err.textContent = m; err.hidden = false; }
      btn.disabled = false;
    }
  });
  document.getElementById('amTok')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = String(new FormData(e.target as HTMLFormElement).get('t') || '').trim();
    if (v) { token.set(v); start(); }
  });
}

/* ---------- каркас ---------- */
function renderShell() {
  const name = user?.name || user?.login || '';
  app().innerHTML = `<div class="am-app">
    <aside class="am-side">
      <a class="am-brand" href="#/">${LOGO()}<span><b>Uni</b><em>Ling</em></span><small>админка</small></a>
      <nav class="am-nav" aria-label="Разделы">
        ${SECTIONS.map((s) => `<a href="#/${s.id === 'home' ? '' : s.id}" data-sec="${s.id}">${ICON[s.id]}<span>${s.title}</span><i class="am-n" data-count="${s.id}"></i></a>`).join('')}
      </nav>
      <div class="am-me">
        ${user?.avatar_url ? `<img src="${esc(user.avatar_url)}&s=72" alt="" width="34" height="34">` : `<span class="am-av">${esc(name.slice(0, 1).toUpperCase())}</span>`}
        <div><b>${esc(user?.login)}</b><span>через GitHub</span></div>
        <button class="ibtn am-ibtn" type="button" data-theme title="Тема">${ICON.moon}</button>
        <button class="ibtn am-ibtn" type="button" data-logout title="Выйти">${ICON.out}</button>
      </div>
    </aside>
    <main class="am-main" id="amMain" tabindex="-1"></main>
    <nav class="am-tabbar" aria-label="Разделы">
      ${MOBILE_NAV.map((id) => `<a href="#/${id === 'home' ? '' : id}" data-sec="${id}">${ICON[id]}<span>${SECTIONS.find((s) => s.id === id)!.title}</span></a>`).join('')}
      <button type="button" data-more>${ICON.more}<span>Ещё</span></button>
    </nav>
    <div class="am-sheet" hidden><div class="am-sheet-in">
      ${SECTIONS.filter((s) => !MOBILE_NAV.includes(s.id)).map((s) => `<a href="#/${s.id}" data-sec="${s.id}">${ICON[s.id]}${s.title}</a>`).join('')}
      <button type="button" data-theme>${ICON.moon}Тема</button>
      <button type="button" data-logout>${ICON.out}Выйти (${esc(user?.login)})</button>
    </div></div>
  </div>`;

  const sheet = app().querySelector<HTMLElement>('.am-sheet')!;
  const toggleSheet = (on: boolean) => { sheet.hidden = !on; requestAnimationFrame(() => sheet.classList.toggle('on', on)); };
  app().querySelector('[data-more]')!.addEventListener('click', () => toggleSheet(Boolean(sheet.hidden)));
  sheet.addEventListener('click', (e) => { if (e.target === sheet || (e.target as HTMLElement).closest('a,button')) toggleSheet(false); });

  app().querySelectorAll('[data-logout]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await canLeave())) return;
    if (!(await ask({ title: 'Выйти из админки?', text: 'Чтобы вернуться, снова нажмите «Войти через GitHub».', ok: 'Выйти' }))) return;
    logout(); removeEventListener('hashchange', onHash); user = null; location.hash = ''; showLogin();
  }));
  app().querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
    const root = document.documentElement;
    const cur = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const nx = cur === 'dark' ? 'light' : 'dark';
    root.dataset.theme = nx;
    try { localStorage.setItem('lvc_theme', nx); } catch { /* ничего */ }
  }));

  // уход с экрана с несохранёнными правками — по клику на пункт меню спрашиваем заранее
  app().addEventListener('click', async (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || !isDirty() || a.getAttribute('href') === location.hash) return;
    e.preventDefault();
    if (await canLeave()) location.hash = a.getAttribute('href')!;
  }, true);

  summary().then(fillCounts).catch(() => { /* счётчики не обязательны */ });
}

function fillCounts(s: Summary) {
  const counts: Record<string, number> = {
    lessons: s.lessons.length, reviews: s.reviews.length, pages: s.pages.length,
    files: s.files.uploads + s.files.materials, translations: s.strings.total,
  };
  app().querySelectorAll<HTMLElement>('[data-count]').forEach((el) => { el.textContent = counts[el.dataset.count!] ? String(counts[el.dataset.count!]) : ''; });
}

/* ---------- маршруты ---------- */
let current = location.hash;
async function onHash() {
  // назад/вперёд в браузере при несохранённых правках: возвращаем адрес, если пользователь передумал
  if (isDirty() && location.hash !== current) {
    const want = location.hash;
    history.replaceState(null, '', current || '#/');
    if (!(await canLeave())) return;
    history.replaceState(null, '', want);
  }
  route();
}

function route() {
  current = location.hash;
  const [sec = '', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const id = SECTIONS.some((s) => s.id === sec) ? sec : 'home';
  app().querySelectorAll<HTMLElement>('[data-sec]').forEach((a) => a.classList.toggle('on', a.dataset.sec === id));
  const more = app().querySelector('[data-more]');
  more?.classList.toggle('on', !MOBILE_NAV.includes(id));
  const sectTitle = SECTIONS.find((s) => s.id === id)!.title;
  document.title = `${sectTitle} · Админка UniLing`;
  const main = document.getElementById('amMain')!;
  main.classList.remove('am-in'); void main.offsetWidth; main.classList.add('am-in');
  const view = VIEWS[id] || VIEWS.home;
  view(main, arg);
  main.focus({ preventScroll: true });
  scrollTo({ top: 0 });
}

/* ---------- экраны ---------- */
type View = (el: HTMLElement, arg: string) => void;

function loading(el: HTMLElement, title: string, crumb = '') {
  el.innerHTML = `${head(title, crumb)}<div class="am-skel"><i></i><i></i><i></i></div>`;
}
function head(title: string, crumb = '', actions = '') {
  return `<header class="am-head"><div>${crumb ? `<div class="am-crumb">${crumb}</div>` : ''}<h1>${esc(title)}</h1></div><span class="am-sp"></span>${actions}</header>`;
}
function failed(el: HTMLElement, e: unknown, retry: () => void) {
  const m = e instanceof Error ? e.message : String(e);
  if (e instanceof GitHubError && e.status === 401) { token.clear(); showLogin(m); return; }
  el.insertAdjacentHTML('beforeend', `<div class="am-card am-error"><b>Не удалось загрузить данные</b><p>${esc(m)}</p><button class="btn sec sm" type="button">${ICON.refresh}Повторить</button></div>`);
  el.querySelector('.am-skel')?.remove();
  el.querySelector('.am-error button')!.addEventListener('click', retry);
}
async function withData(el: HTMLElement, title: string, draw: (s: Summary) => void, crumb = '') {
  loading(el, title, crumb);
  try {
    const s = await summary();
    fillCounts(s);
    if (document.getElementById('amMain') === el) draw(s);
  } catch (e) {
    failed(el, e, () => { summary(true); route(); });
  }
}

const statusPill = (l: LessonInfo) => l.status === 'draft'
  ? '<span class="am-pill dr">Черновик</span>'
  : '<span class="am-pill pub">Опубликован</span>';
const draftPill = (l: LessonInfo) => (l.draft ? ' <span class="am-pill ch" title="Есть сохранённый черновик правок, на сайте его пока нет">Есть правки</span>' : '');
const lessonUrl = (l: LessonInfo) => `/ru/learn/korean/${l.slug}/`;

function lessonRows(list: LessonInfo[], withWords = true) {
  if (!list.length) return '<p class="am-mute">Пока пусто.</p>';
  return `<div class="am-table-wrap"><table class="am-list"><thead><tr><th></th><th>Урок</th>${withWords ? '<th>Слов</th>' : ''}<th>Статус</th></tr></thead><tbody>
    ${list.map((l) => `<tr data-href="#/${l.kind === 'review' ? 'reviews' : 'lessons'}/${esc(l.id)}" tabindex="0">
      <td><span class="am-num">${l.number}</span></td>
      <td><b>${esc(l.title)}</b><small>${esc(lessonUrl(l))}</small></td>
      ${withWords ? `<td>${l.words || '—'}</td>` : ''}
      <td>${statusPill(l)}${draftPill(l)}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function bindRows(el: HTMLElement) {
  el.querySelectorAll<HTMLElement>('tr[data-href]').forEach((tr) => {
    const go = () => { location.hash = tr.dataset.href!; };
    tr.addEventListener('click', go);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });
}

function soon(stage: string) {
  return `<div class="am-card am-soon"><span class="am-soon-ic">🛠</span><div><b>Скоро</b><p>${esc(stage)}</p>
    <p class="am-small">А пока эти данные можно поправить в старой админке: <a href="/admin/decap/" target="_blank" rel="noopener">открыть запасную админку ↗</a></p></div></div>`;
}

const VIEWS: Record<string, View> = {
  home(el) {
    const hi = user?.name ? user.name.split(' ')[0] : user?.login;
    const today = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    withData(el, `Здравствуйте, ${hi} 👋`, (s) => {
      const pub = s.lessons.filter((l) => l.status !== 'draft').length;
      const drafts = s.lessons.filter((l) => l.status === 'draft').length + s.reviews.filter((l) => l.status === 'draft').length;
      const words = s.lessons.reduce((n, l) => n + l.words, 0);
      const miss = LANGS.filter((l) => s.strings.byLang[l]).map((l) => LANG_LABEL[l]);
      el.innerHTML = `${head(`Здравствуйте, ${hi} 👋`, `Сегодня, ${today}`,
        `<a class="btn sec" href="/" target="_blank" rel="noopener">Открыть сайт ${ICON.ext}</a>`)}
      <div class="am-stats">
        <a class="am-card am-stat" href="#/lessons"><b>${pub}</b><span>${plural(pub, 'урок опубликован', 'урока опубликовано', 'уроков опубликовано')}</span></a>
        <a class="am-card am-stat" href="#/lessons"><b class="dr">${drafts + s.drafts.length}</b><span>${plural(drafts + s.drafts.length, 'черновик', 'черновика', 'черновиков')}${s.drafts.length ? (drafts + s.drafts.length === 1 ? ' ждёт' : ' ждут') + ' «Опубликовать»' : ''}</span></a>
        <div class="am-card am-stat"><b>${words}</b><span>${plural(words, 'слово', 'слова', 'слов')} в курсе</span></div>
        <a class="am-card am-stat" href="#/translations"><b class="${s.strings.missing ? 'bad' : 'ok'}">${s.strings.missing}</b><span>${s.strings.missing ? `переводов не хватает (${miss.join(', ')})` : 'все переводы на месте'}</span></a>
      </div>
      <div class="am-two">
        <section class="am-card"><header class="am-head am-head-s"><h2>Уроки корейского</h2><span class="am-sp"></span><a class="btn txt sm" href="#/lessons">Все уроки →</a></header>
          ${lessonRows([...s.lessons, ...s.reviews].sort((a, b) => a.number - b.number))}</section>
        <div class="am-col">
          <section class="am-card"><h2>Последние изменения</h2><ul class="am-act">
            ${s.commits.map((c) => `<li><a href="${esc(c.html_url)}" target="_blank" rel="noopener">${esc(c.commit.message.split('\n')[0])}</a><time datetime="${esc(c.commit.author.date)}">${ago(c.commit.author.date)}</time></li>`).join('')}
          </ul></section>
          <section class="am-card am-tip on-color"><h2>Сайт обновляется сам</h2><p>После «Опубликовать» правки появятся на сайте примерно через 2 минуты. Черновики на сайт не попадают.</p>
            <a class="btn sm" href="https://github.com/${REPO}/actions" target="_blank" rel="noopener">Что сейчас публикуется ${ICON.ext}</a></section>
        </div>
      </div>`;
      bindRows(el);
    }, `Сегодня, ${today}`);
  },

  lessons(el, arg) {
    if (arg) return editor(el, arg, 'lessons');
    withData(el, 'Уроки', (s) => {
      el.innerHTML = `${head('Уроки', 'Корейский', '<button class="btn" type="button" data-new>+ Новый урок</button>')}
        <section class="am-card">${lessonRows(s.lessons)}</section>`;
      bindRows(el);
      el.querySelector('[data-new]')!.addEventListener('click', async () => {
        const number = Math.max(0, ...s.lessons.map((l) => l.number), ...s.reviews.map((l) => l.number)) + 1;
        const name = await askText({ title: `Новый урок ${number}`, text: 'Урок появится как черновик: ученики его не увидят, пока вы не включите «Виден на сайте» и не опубликуете.', label: 'Тема урока', placeholder: 'Например: Погода', ok: 'Создать' });
        if (!name) return;
        try {
          const lesson = newLesson(number, name);
          if (s.lessons.some((l) => l.id === lesson.id)) throw new Error(`Урок ${lesson.id} уже есть`);
          await createLesson(number, lesson);
          toast('Урок создан как черновик', 'ok');
          await summary(true);
          location.hash = `#/lessons/${lesson.id}`;
        } catch (e) { toast(e instanceof Error ? e.message : String(e), 'bad'); }
      });
    });
  },
  reviews(el, arg) {
    if (arg) return editor(el, arg, 'reviews');
    withData(el, 'Выжимки', (s) => {
      el.innerHTML = `${head('Выжимки', 'Повторение блоков')}<section class="am-card">${lessonRows(s.reviews, false)}</section>`;
      bindRows(el);
    });
  },
  pages(el) {
    const names: Record<string, string> = { about: 'О проекте', contacts: 'Контакты', privacy: 'Конфиденциальность' };
    withData(el, 'Страницы', (s) => {
      el.innerHTML = `${head('Страницы', 'Тексты сайта')}<section class="am-card"><ul class="am-plain">
        ${s.pages.map((p) => `<li>${ICON.pages}<b>${esc(names[p] || p)}</b><a class="btn txt sm" href="/ru/${esc(p)}/" target="_blank" rel="noopener">на сайте ${ICON.ext}</a></li>`).join('')}
      </ul></section>${soon(SECTIONS[3].stage!)}`;
    });
  },
  files(el) {
    withData(el, 'Файлы', (s) => {
      el.innerHTML = `${head('Файлы', 'PDF, картинки и аудио')}
        <div class="am-stats am-stats-2"><div class="am-card am-stat"><b>${s.files.materials}</b><span>материалов на странице «Материалы»</span></div>
        <div class="am-card am-stat"><b>${s.files.uploads}</b><span>загруженных файлов</span></div></div>${soon(SECTIONS[4].stage!)}`;
    });
  },
  translations(el) {
    withData(el, 'Переводы', (s) => {
      el.innerHTML = `${head('Переводы', 'Все надписи сайта')}
        <div class="am-stats am-stats-5">${LANGS.map((l) => `<div class="am-card am-stat"><b class="${s.strings.byLang[l] ? 'bad' : 'ok'}">${s.strings.total - s.strings.byLang[l]}</b><span>${LANG_LABEL[l]}: из ${s.strings.total}${s.strings.byLang[l] ? `, не хватает ${s.strings.byLang[l]}` : ''}</span></div>`).join('')}</div>
        ${soon(SECTIONS[5].stage!)}`;
    });
  },
  settings(el) {
    el.innerHTML = `${head('Настройки')}
      <section class="am-card am-set">
        <h2>Аккаунт</h2>
        <p>Вы вошли как <b>${esc(user?.login)}</b> через GitHub. Правки сохраняются в репозиторий <a href="https://github.com/${REPO}" target="_blank" rel="noopener">${REPO} ${ICON.ext}</a> от вашего имени.</p>
        <div class="am-row"><button class="btn sec" type="button" data-logout2>${ICON.out}Выйти</button></div>
      </section>
      <section class="am-card am-set">
        <h2>Запасная админка</h2>
        <p>Пока новая админка собирается по этапам, старая (Decap) работает по отдельному адресу. Её уберём после этапа «Файлы».</p>
        <div class="am-row"><a class="btn sec" href="/admin/decap/" target="_blank" rel="noopener">Открыть запасную админку ${ICON.ext}</a></div>
      </section>
      ${soon('Название сайта, почта для связи и список материалов — на этапе «Файлы».')}`;
    el.querySelector('[data-logout2]')!.addEventListener('click', () => (app().querySelector('[data-logout]') as HTMLButtonElement).click());
  },
};

function editor(el: HTMLElement, id: string, sec: 'lessons' | 'reviews') {
  const title = sec === 'lessons' ? 'Уроки' : 'Выжимки';
  withData(el, '…', async (s) => {
    const l = (sec === 'lessons' ? s.lessons : s.reviews).find((x) => x.id === id);
    if (!l) { el.innerHTML = `${head('Не найдено', `<a href="#/${sec}">${title}</a>`)}<p>Такого урока нет. <a href="#/${sec}">Вернуться к списку</a></p>`; return; }
    try {
      await openEditor({ el, path: l.path, kind: l.kind, back: `#/${sec}`, backTitle: title });
    } catch (e) { failed(el, e, () => route()); }
  }, `<a href="#/${sec}">${title}</a>`);
}

// показываем ошибку, если что-то пошло совсем не так
addEventListener('unhandledrejection', (e) => {
  const m = e.reason instanceof Error ? e.reason.message : '';
  if (m) toast(m, 'bad');
});
