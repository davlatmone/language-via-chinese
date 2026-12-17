// Проверка своей админки (/admin/) в браузере без настоящего GitHub:
// окно входа отдаёт страницу, которую создаёт настоящий worker/index.js, а запросы к api.github.com
// подменяются ответами из файлов этого репозитория. Внешние сайты не нужны (кроме шрифтов, они необязательны).
//
//   npm run build && npm run test:admin            — проверки
//   SHOTS=папка npm run test:admin                 — ещё и снимки экранов
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import worker from '../worker/index.js';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Нужен Playwright: npm i -g playwright && npx playwright install chromium'); process.exit(1); }

const PORT = 4329;
const SITE = `http://localhost:${PORT}`;
const SHOTS = process.env.SHOTS || '';
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '✓ ' : '✗ ') + msg); if (!cond) fails++; };

/* ---------- страница окна входа от настоящего воркера ---------- */
async function workerPage(login) {
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => {
    const url = String(u);
    if (url === 'https://github.com/login/oauth/access_token') return Response.json({ access_token: 'gho_TEST' });
    if (url === 'https://api.github.com/user') return Response.json({ login });
    if (url.startsWith('https://api.github.com/applications/')) return new Response(null, { status: 204 });
    throw new Error('unexpected ' + url);
  };
  try {
    const env = { ASSETS: { fetch: async () => new Response('') }, GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 's', ALLOWED_GITHUB_USERS: 'davlatmone' };
    const r = await worker.fetch(new Request(`${SITE}/api/callback?code=c&state=abc`, { headers: { Cookie: 'decap_oauth_state=abc' } }), env);
    return r.text();
  } finally { globalThis.fetch = real; }
}

/* ---------- подмена GitHub: репозиторий в памяти поверх файлов с диска ---------- */
// Коммит хранит «слой» правок: путь → текст (или null — файл удалён). Файлов вне слоя берутся с диска.
import crypto from 'node:crypto';
const b64 = (s) => Buffer.from(s).toString('base64');
const blobSha = (s) => { const b = Buffer.from(s); return crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest('hex'); }; // как в git
const repo = {
  commits: new Map([['c0', { layer: new Map(), message: 'Начальное состояние', parent: null, date: new Date(Date.now() - 86_400_000).toISOString() }]]),
  trees: new Map(),
  blobs: new Map(), // загруженные двоичные файлы: sha → Buffer
  refs: new Map([['main', 'c0']]),
  n: 0,
  writes: 0, // сколько коммитов записала админка
};
function layerOf(ref) {
  const c = repo.commits.get(repo.refs.get(ref) || ref);
  return c ? c.layer : null;
}
function readAt(ref, p) {
  const layer = layerOf(ref);
  if (!layer) return undefined;
  if (layer.has(p)) return layer.get(p) ?? undefined;
  return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, 'utf8') : undefined;
}
/** записать коммит прямо в ветку (как будто правка пришла не из админки) */
function commitDirect(branch, changes, message) {
  const parent = repo.refs.get(branch);
  const layer = new Map(repo.commits.get(parent).layer);
  for (const [p, t] of Object.entries(changes)) layer.set(p, t);
  const sha = 'c' + ++repo.n;
  repo.commits.set(sha, { layer, message, parent, date: new Date().toISOString() });
  repo.refs.set(branch, sha);
}
// черновик урока 3 уже есть: правка подзаголовка
{
  const p = 'src/data/korean/lessons/lesson-03.json';
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  d.subtitle.ru = 'ЧЕРНОВИК: ' + d.subtitle.ru;
  repo.refs.set('admin/korean-lessons-lesson-03', 'c0');
  commitDirect('admin/korean-lessons-lesson-03', { [p]: JSON.stringify(d, null, 2) + '\n' }, 'черновик урока 3');
}

async function github(route) {
  const req = route.request();
  const u = new URL(req.url());
  const p = decodeURIComponent(u.pathname);
  const method = req.method();
  const body = req.postData() ? JSON.parse(req.postData()) : null;
  const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
  if (p === '/user') return json({ login: 'davlatmone', name: 'Davlat', avatar_url: '' });
  const m = /^\/repos\/davlatmone\/language-via-chinese\/(.*)$/.exec(p);
  if (!m) return json({ message: 'Not Found' }, 404);
  const rest = m[1];

  if (rest === 'commits') {
    const out = [];
    for (let c = repo.refs.get('main'); c && out.length < 8; c = repo.commits.get(c).parent) {
      const x = repo.commits.get(c);
      out.push({ sha: c, html_url: 'https://github.com/x', commit: { message: x.message, author: { name: 'd', date: x.date } } });
    }
    return json(out);
  }
  if (rest.startsWith('branches')) return json([...repo.refs].map(([name, sha]) => ({ name, commit: { sha } })));
  if (rest.startsWith('git/ref/heads/')) {
    const b = rest.slice('git/ref/heads/'.length);
    return repo.refs.has(b) ? json({ object: { sha: repo.refs.get(b) } }) : json({ message: 'Not Found' }, 404);
  }
  if (rest === 'git/refs' && method === 'POST') {
    const b = body.ref.replace('refs/heads/', '');
    if (repo.refs.has(b)) return json({ message: 'Reference already exists' }, 422);
    repo.refs.set(b, body.sha);
    return json({ ref: body.ref, object: { sha: body.sha } }, 201);
  }
  if (rest.startsWith('git/refs/heads/')) {
    const b = rest.slice('git/refs/heads/'.length);
    if (!repo.refs.has(b)) return json({ message: 'Reference does not exist' }, 422);
    if (method === 'DELETE') { repo.refs.delete(b); return route.fulfill({ status: 204 }); }
    if (method === 'PATCH') {
      // как GitHub: без force можно только «вперёд»
      let ok = false;
      for (let c = body.sha; c; c = repo.commits.get(c)?.parent) if (c === repo.refs.get(b)) { ok = true; break; }
      if (!ok && !body.force) return json({ message: 'Update is not a fast forward' }, 422);
      repo.refs.set(b, body.sha); repo.writes++;
      return json({ object: { sha: body.sha } });
    }
  }
  if (rest.startsWith('git/commits/') && method === 'GET') {
    const sha = rest.slice('git/commits/'.length);
    const c = repo.commits.get(sha);
    return c ? json({ sha, tree: { sha: 'tree-' + sha }, committer: { date: c.date }, message: c.message }) : json({ message: 'Not Found' }, 404);
  }
  if (rest === 'git/blobs' && method === 'POST') {
    const buf = Buffer.from(body.content, body.encoding === 'base64' ? 'base64' : 'utf8');
    const sha = blobSha(buf);
    repo.blobs.set(sha, buf);
    return json({ sha }, 201);
  }
  if (rest === 'git/trees' && method === 'POST') {
    const base = repo.commits.get(body.base_tree.replace('tree-', ''));
    const layer = new Map(base.layer);
    for (const e of body.tree) layer.set(e.path, e.sha === null ? null : e.sha ? repo.blobs.get(e.sha) : e.content);
    const id = 't' + ++repo.n;
    repo.trees.set(id, layer);
    return json({ sha: id }, 201);
  }
  if (rest === 'git/commits' && method === 'POST') {
    const sha = 'c' + ++repo.n;
    repo.commits.set(sha, { layer: repo.trees.get(body.tree), message: body.message, parent: body.parents[0], date: new Date().toISOString() });
    return json({ sha }, 201);
  }
  if (rest.startsWith('contents/')) {
    const fp = rest.slice('contents/'.length).replace(/\/$/, '');
    const ref = u.searchParams.get('ref') || 'main';
    const layer = layerOf(ref);
    if (!layer) return json({ message: 'No commit found for the ref' }, 404);
    const text = readAt(ref, fp);
    if (text !== undefined) return json({ path: fp, sha: blobSha(text), content: b64(text), encoding: 'base64' });
    // папка: файлы с диска и из слоя
    const names = new Map();
    if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) for (const n of fs.readdirSync(fp)) names.set(n, fs.statSync(path.join(fp, n)).isDirectory() ? 'dir' : 'file');
    for (const [k, v] of layer) if (k.startsWith(fp + '/') && !k.slice(fp.length + 1).includes('/')) { if (v === null) names.delete(k.slice(fp.length + 1)); else names.set(k.slice(fp.length + 1), 'file'); }
    if (!names.size) return json({ message: 'Not Found' }, 404);
    return json([...names].map(([n, type]) => {
      const t = type === 'file' ? readAt(ref, `${fp}/${n}`) : undefined;
      return { name: n, path: `${fp}/${n}`, sha: t === undefined ? 'd' : blobSha(t), size: t === undefined ? 1 : Buffer.byteLength(t), type };
    }));
  }
  return json({ message: 'Not Found: ' + rest }, 404);
}

/* ---------- сервер ---------- */
if (!fs.existsSync('dist/admin/index.html')) { console.error('Сначала npm run build'); process.exit(1); }
const srv = spawn('npx', ['astro', 'preview', '--port', String(PORT)], { stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { await fetch(SITE + '/admin/'); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

const browser = await chromium.launch();
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
try {
  const okPage = await workerPage('davlatmone');
  const badPage = await workerPage('stranger');
  let loginAs = okPage;

  async function newCtx(opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, ...opts });
    await ctx.route('https://api.github.com/**', github);
    await ctx.route(`${SITE}/api/auth**`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: loginAs }));
    return ctx;
  }

  /* вход */
  let ctx = await newCtx();
  let page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + '/admin/');
  await page.waitForSelector('#amLogin');
  ok(await page.isVisible('text=Войти через GitHub'), 'без входа видна кнопка «Войти через GitHub»');
  await page.waitForTimeout(600);
  await shot(page, '0-login');

  loginAs = badPage;
  await page.click('#amLogin');
  await page.waitForSelector('#amErr:not([hidden])', { timeout: 8000 });
  ok((await page.textContent('#amErr')).includes('stranger'), 'чужой логин: показана ошибка от воркера');
  ok(!(await page.evaluate(() => localStorage.getItem('uniling_admin_token'))), 'чужому логину токен не сохраняется');

  loginAs = okPage;
  await page.click('#amLogin');
  await page.waitForSelector('.am-stats', { timeout: 10000 });
  ok(await page.evaluate(() => localStorage.getItem('uniling_admin_token')) === 'gho_TEST', 'после входа токен сохранён');
  ok((await page.textContent('.am-head h1')).includes('Davlat'), 'главная: приветствие по имени');
  const rows = await page.$$eval('.am-list tbody tr', (t) => t.length);
  const nLessons = fs.readdirSync('src/data/korean/lessons').filter((f) => f.endsWith('.json')).length;
  const nReviews = fs.readdirSync('src/data/korean/reviews').filter((f) => f.endsWith('.json')).length;
  ok(rows === nLessons + nReviews, `главная: ${nLessons} уроков и ${nReviews} уроков «Повторение и тест» в списке (${rows})`);
  ok(await page.isVisible('.am-pill.ch'), 'урок с веткой черновика помечен «Есть правки»');
  ok((await page.textContent('[data-count=lessons]')) === String(nLessons), 'счётчик уроков в меню');
  await page.waitForTimeout(500);
  await shot(page, '1-home');

  /* разделы */
  for (const [hash, h] of [['#/lessons', 'Уроки'], ['#/translations', 'Переводы'], ['#/pages', 'Страницы'], ['#/files', 'Файлы'], ['#/settings', 'Настройки'], ['#/reviews', 'Повторение и тест']]) {
    await page.click(`.am-nav a[href="${hash}"]`);
    await page.waitForFunction((t) => document.querySelector('.am-head h1')?.textContent === t, h, { timeout: 8000 });
    ok(await page.isVisible(`.am-nav a.on[href="${hash}"]`), `раздел «${h}» открывается и подсвечен в меню`);
  }
  await page.click('.am-nav a[href="#/lessons"]');
  await page.waitForSelector('.am-list tbody tr');
  // первым в списке идёт блок 0 «Хангыль и звуки» (номера 0.1–0.6), урок 1 — после него
  await page.click('.am-list tbody tr >> nth=0');
  await page.waitForFunction(() => document.querySelector('.am-head h1')?.textContent === 'Гласные и ㅇ ㄴ ㅁ ㄹ');
  ok(true, 'клик по уроку открывает его экран (урок 0.1)');
  await page.goto(SITE + '/admin/#/lessons');
  await page.waitForSelector('.am-list tbody tr');
  await page.click('.am-list tbody tr:has-text("Знакомство")');
  await page.waitForFunction(() => document.querySelector('.am-head h1')?.textContent === 'Знакомство');
  ok(true, 'урок 1 «Знакомство» открывается из списка');
  await page.goto(SITE + '/admin/#/translations');
  await page.waitForSelector('.am-trg tbody tr');
  await shot(page, '2-translations');

  /* тёмная тема */
  await page.goto(SITE + '/admin/');
  await page.waitForSelector('.am-stats');
  await page.click('.am-me [data-theme]');
  ok(await page.evaluate(() => document.documentElement.dataset.theme) !== undefined, 'переключение темы');
  await page.waitForTimeout(400);
  await shot(page, '3-home-dark');

  /* выход */
  await page.click('.am-me [data-logout]');
  await page.waitForSelector('dialog.am-dialog[open]');
  ok(true, 'выход спрашивает подтверждение');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForSelector('#amLogin');
  ok(!(await page.evaluate(() => localStorage.getItem('uniling_admin_token'))), 'после выхода токен удалён');
  ok(errors.length === 0, 'нет ошибок JavaScript' + (errors.length ? ': ' + errors.join('; ') : ''));
  await ctx.close();

  /* телефон */
  ctx = await newCtx({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 3 : 1, isMobile: true, hasTouch: true });
  page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('uniling_admin_token', 'gho_TEST'); localStorage.setItem('lvc_theme', 'light'); } catch { /* about:blank */ } });
  await page.goto(SITE + '/admin/');
  await page.waitForSelector('.am-stats');
  ok(await page.isVisible('.am-tabbar') && !(await page.isVisible('.am-side')), 'телефон: нижнее меню вместо бокового');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!overflow, 'телефон: нет горизонтальной прокрутки');
  await page.waitForTimeout(500);
  await shot(page, '4-mobile-home');
  await page.click('.am-tabbar [data-more]');
  await page.waitForSelector('.am-sheet.on');
  await page.waitForTimeout(450);
  await shot(page, '5-mobile-more');
  await page.click('.am-sheet a[href="#/settings"]');
  await page.waitForFunction(() => document.querySelector('.am-head h1')?.textContent === 'Настройки');
  ok(await page.isHidden('.am-sheet'), 'телефон: меню «Ещё» ведёт в раздел и закрывается');
  await ctx.close();

  /* ===== редактор урока ===== */
  const L1 = 'src/data/korean/lessons/lesson-01.json';
  const orig1 = fs.readFileSync(L1, 'utf8');
  ctx = await newCtx();
  page = await ctx.newPage();
  const errs2 = [];
  page.on('pageerror', (e) => errs2.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('uniling_admin_token', 'gho_TEST'); localStorage.setItem('lvc_theme', 'light'); } catch { /* about:blank */ } });
  const note = () => page.textContent('[data-note]');
  const openLesson = async (sec, id) => {
    await page.goto('about:blank');
    await page.goto(`${SITE}/admin/#/${sec}/${id}`);
    await page.waitForSelector('.am-steps button', { timeout: 10000 });
  };
  const allSteps = async () => {
    const n = await page.$$eval('.am-steps button', (b) => b.length);
    for (let i = 0; i < n; i++) {
      await page.click(`.am-steps button >> nth=${i}`);
      for (const l of ['en', 'zh']) await page.click(`[data-lang=${l}]`);
      await page.click('[data-lang=ru]');
      // раскрыть все свёрнутые элементы, чтобы отрисовались все поля
      await page.$$eval('details', (ds) => ds.forEach((d) => { d.open = true; }));
    }
  };

  // открыть все уроки и «Повторение и тест», пройти все шаги и языки: ничего не должно «поменяться» само
  for (const [sec, id] of [['lessons', 'lesson-0-1'], ['lessons', 'lesson-0-2'], ['lessons', 'lesson-0-3'], ['lessons', 'lesson-0-4'], ['lessons', 'lesson-0-5'], ['reviews', 'lesson-0-6'], ['lessons', 'lesson-01'], ['lessons', 'lesson-02'], ['lessons', 'lesson-04'], ['lessons', 'lesson-05'], ['reviews', 'lesson-06'], ['lessons', 'lesson-07'], ['lessons', 'lesson-08'], ['lessons', 'lesson-09'], ['lessons', 'lesson-10'], ['lessons', 'lesson-11'], ['reviews', 'lesson-12']]) {
    await openLesson(sec, id);
    await allSteps();
    ok((await note()).includes('Всё сохранено') && await page.isDisabled('[data-save]'), `${id}: просмотр всех шагов и языков ничего не меняет`);
  }
  const writes0 = repo.writes;

  // правка строки текста
  await openLesson('lessons', 'lesson-01');
  await page.waitForTimeout(400);
  await shot(page, '6-editor-main');
  await page.click('.am-steps button:has-text("Текст")');
  const tr0 = '.am-f-list .am-item >> nth=0 >> .am-f-loc input';
  const was = await page.inputValue(tr0);
  await page.fill(tr0, 'Здравствуйте, друзья!');
  await page.waitForTimeout(250);
  ok((await page.textContent('.am-prev-b')).includes('Здравствуйте, друзья!'), 'предпросмотр обновляется сразу');
  ok((await note()).includes('несохранённые'), 'полоса снизу: есть несохранённые правки');
  await shot(page, '7-editor-text');

  // уход с несохранёнными правками
  await page.click('.am-nav a[href="#/translations"]');
  await page.waitForSelector('dialog.am-dialog[open]');
  ok((await page.textContent('dialog.am-dialog')).includes('Уйти без сохранения'), 'уход с правками спрашивает подтверждение');
  await page.click('dialog.am-dialog button[value=no]');
  await page.waitForTimeout(200);
  ok(page.url().includes('lesson-01') && (await page.inputValue(tr0)) === 'Здравствуйте, друзья!', '«Остаться» — правки на месте');

  // черновик
  await page.click('[data-save]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('Черновик сохранён'), null, { timeout: 8000 });
  const draftText = readAt('admin/korean-lessons-lesson-01', L1);
  ok(repo.refs.has('admin/korean-lessons-lesson-01') && draftText.includes('Здравствуйте, друзья!'), 'черновик записан в отдельную ветку');
  ok(readAt('main', L1) === orig1, 'сайт (main) при этом не изменился');
  ok(draftText === orig1.replace(`"ru": "${was}"`, '"ru": "Здравствуйте, друзья!"'), 'в черновике изменена только эта строка, остальное байт в байт');
  const w1 = repo.writes;
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(500);
  ok(repo.writes === w1, 'сохранение без правок ничего не отправляет');

  // перезагрузка: открывается черновик
  await openLesson('lessons', 'lesson-01');
  ok(await page.isVisible('[data-banner]:not([hidden])'), 'после перезагрузки открыт черновик и видна плашка');
  await page.click('.am-steps button:has-text("Текст")');
  ok((await page.inputValue(tr0)) === 'Здравствуйте, друзья!', 'правка из черновика на месте');

  // публикация
  await page.click('[data-pub]');
  await page.waitForSelector('dialog.am-dialog[open]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('На сайте эта же версия'), null, { timeout: 8000 });
  ok(readAt('main', L1) === draftText, 'опубликовано в main');
  ok(!repo.refs.has('admin/korean-lessons-lesson-01'), 'ветка черновика удалена после публикации');
  ok(readAt('main', 'src/data/korean/course.json') === fs.readFileSync('src/data/korean/course.json', 'utf8'), 'карточка в курсе не тронута, если менять нечего');
  ok(await page.isDisabled('[data-pub]'), 'повторно опубликовать нечего');
  // вторая публикация подряд в той же вкладке: без ложного «файл изменился»
  await page.click('.am-steps button:has-text("Текст")');
  await page.fill(tr0, 'Здравствуйте!');
  await page.click('[data-pub]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('На сайте эта же версия'), null, { timeout: 8000 });
  ok(readAt('main', L1) === orig1.replace(`"ru": "${was}"`, '"ru": "Здравствуйте!"'), 'вторая публикация подряд проходит');

  // отмена правок и списки
  await page.click('.am-steps button:has-text("Текст")');
  const n0 = await page.$$eval('.am-f-list > .am-items > .am-item', (x) => x.length);
  await page.click('.am-f-list > .am-add');
  ok((await page.$$eval('.am-f-list > .am-items > .am-item', (x) => x.length)) === n0 + 1, 'добавление строки');
  await page.click('[data-undo]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForTimeout(200);
  ok((await page.$$eval('.am-f-list > .am-items > .am-item', (x) => x.length)) === n0 && (await note()).includes('Всё сохранено'), '«Отменить» возвращает сохранённую версию');

  // конфликт: файл поменяли на GitHub, пока он был открыт
  const L2 = 'src/data/korean/lessons/lesson-02.json';
  await openLesson('lessons', 'lesson-02');
  await page.fill('.am-f-loc input >> nth=0', 'Урок 2. Семья (правка)');
  commitDirect('main', { [L2]: readAt('main', L2).replace('"number": 2', '"number": 2 ') }, 'правка в другом месте');
  const external = readAt('main', L2);
  await page.click('[data-pub]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('dialog.am-dialog[open]')?.textContent.includes('изменился'), null, { timeout: 8000 });
  ok(readAt('main', L2) === external, 'конфликт: чужая правка не затёрта, ничего не записано');
  await page.click('dialog.am-dialog button[value=no]');
  ok((await page.inputValue('.am-f-loc input >> nth=0')) === 'Урок 2. Семья (правка)', 'конфликт: ваши правки остались на экране');
  await page.click('[data-undo]');
  await page.click('dialog.am-dialog button[value=yes]');

  // черновик, который уже был (урок 3)
  await openLesson('lessons', 'lesson-03');
  ok((await page.inputValue('.am-f-locTxt textarea >> nth=0')).startsWith('ЧЕРНОВИК: '), 'существующий черновик открывается вместо версии с сайта');
  await page.click('[data-dropdraft]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-banner]')?.hidden);
  ok(!repo.refs.has('admin/korean-lessons-lesson-03') && !(await page.inputValue('.am-f-locTxt textarea >> nth=0')).startsWith('ЧЕРНОВИК'), '«Удалить черновик» возвращает версию с сайта');

  // английский перевод
  await page.click('[data-lang=en]');
  ok((await page.inputValue('.am-f-loc input >> nth=0')).length > 0 && (await page.textContent('.am-f-loc .am-lang')) === 'EN', 'вкладка EN показывает английский текст');

  // новый урок
  await page.goto(SITE + '/admin/#/lessons');
  await page.waitForSelector('[data-new]');
  await page.click('[data-new]');
  await page.fill('dialog.am-dialog input', 'Погода');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForSelector('.am-steps button', { timeout: 10000 });
  // номер нового урока — следующий после всех уроков и выжимок
  const nums = ['lessons', 'reviews'].flatMap((d) => fs.readdirSync(`src/data/korean/${d}`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(`src/data/korean/${d}/${f}`, 'utf8')).number));
  const N = Math.max(...nums) + 1;
  const LN = `src/data/korean/lessons/lesson-${String(N).padStart(2, '0')}.json`;
  const newN = readAt('main', LN) && JSON.parse(readAt('main', LN));
  ok(newN && newN.status === 'draft' && newN.title.ru === `Урок ${N}. Погода` && page.url().includes(`lesson-${String(N).padStart(2, '0')}`), `новый урок ${N} создан черновиком и открыт`);
  await page.fill('.am-f-loc input >> nth=0', `Урок ${N}. Погода и времена года`);
  await page.check('[data-status]', { force: true });
  await page.click('[data-pub]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('На сайте эта же версия'), null, { timeout: 8000 });
  const course = JSON.parse(readAt('main', 'src/data/korean/course.json'));
  const tN = course.topics.find((t) => t.number === N);
  ok(JSON.parse(readAt('main', LN)).status === 'ready' && tN && tN.lesson === `lesson-${N}` && tN.status === 'ready', `публикация урока ${N} включает его карточку в программе курса`);

  /* таблица слов */
  const L4 = 'src/data/korean/lessons/lesson-04.json';
  const orig4 = readAt('main', L4);
  await openLesson('lessons', 'lesson-04');
  await page.click('.am-steps button:has-text("Слова")');
  await page.waitForSelector('.am-grid tbody tr');
  const nWords = JSON.parse(orig4).words.length;
  ok((await page.$$eval('.am-grid tbody tr[data-r]', (r) => r.length)) === nWords, `таблица: ${nWords} слов, как в файле`);
  ok(await page.isHidden('.am-prev'), 'таблица слов занимает всю ширину (предпросмотр по кнопке)');
  // правка перевода: клик, Enter, текст, Enter
  await page.click('.am-grid tr[data-r="0"] td[data-c="5"]');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('город (правка)');
  await page.keyboard.press('Enter');
  ok((await page.textContent('.am-grid tr[data-r="0"] td[data-c="5"]')) === 'город (правка)', 'таблица: правка клетки через Enter');
  ok(await page.isVisible('.am-grid tr[data-r="1"] td[data-c="5"].sel'), 'таблица: после Enter выделение ниже');
  // ввод с клавиатуры сразу в клетку и Tab
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  const rom1 = await page.textContent('.am-grid tr[data-r="1"] td[data-c="1"]');
  await page.keyboard.type('qq');
  ok(await page.isVisible('.am-grid td.editing'), 'таблица: ввод с клавиатуры сразу открывает клетку');
  await page.keyboard.press('Escape');
  ok((await page.textContent('.am-grid tr[data-r="1"] td[data-c="1"]')) === rom1, 'таблица: Esc отменяет ввод');
  // вставка из Google Таблиц с заголовками
  await page.click('.am-grid tr[data-r="2"] td[data-c="0"]');
  const tsv = 'Хангыль\tЛатиница\t繁\t简\tПиньинь\tПеревод\tEN\n친구\tchingu\t親舊\t亲旧\tqīnjiù\tдруг\tfriend\n가수\tgasu\t歌手\t歌手\tgēshǒu\t"певец,\nпевица"\tsinger\n바다\tbada\t\t\t\t\tsea\n';
  const paste = (text) => page.evaluate((t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); document.querySelector('.am-grid').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
  await paste(tsv);
  await page.waitForSelector('.am-grid-note');
  ok((await page.$$eval('.am-grid tbody tr.new', (r) => r.length)) === 3, 'вставка из таблицы: 3 новые строки подсвечены');
  ok((await page.textContent('.am-grid tr[data-r="3"] td[data-c="0"]')) === '친구', 'вставка: строки встали после выделенной, столбцы по заголовкам');
  ok(await page.isVisible('.am-grid tr[data-r="5"] td[data-c="5"].empty'), 'вставка: пустой перевод отмечен красным');
  await shot(page, '10-words-paste');
  // отмена и повтор
  await page.click('.am-grid tr[data-r="0"] td[data-c="0"]');
  await page.keyboard.press('Control+z');
  ok((await page.$$eval('.am-grid tbody tr[data-r]', (r) => r.length)) === nWords, 'Ctrl+Z отменяет вставку');
  await page.keyboard.press('Control+y');
  ok((await page.$$eval('.am-grid tbody tr[data-r]', (r) => r.length)) === nWords + 3, 'Ctrl+Y возвращает вставку');
  // перевод для «바다» и перенос строки вверх
  await page.click('.am-grid tr[data-r="5"] td[data-c="5"]');
  await page.keyboard.press('F2');
  await page.keyboard.type('море');
  await page.keyboard.press('Enter');
  await page.click('.am-grid tr[data-r="5"] td[data-c="0"]');
  await page.keyboard.press('Alt+ArrowUp');
  ok((await page.textContent('.am-grid tr[data-r="4"] td[data-c="0"]')) === '바다', 'Alt+↑ поднимает строку');
  await page.click('[data-save]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('Черновик сохранён'), null, { timeout: 8000 });
  const d4 = JSON.parse(readAt('admin/korean-lessons-lesson-04', L4));
  const o4 = JSON.parse(orig4);
  ok(d4.words.length === nWords + 3 && d4.words[0].meaning.ru === 'город (правка)', 'таблица: правки и вставка сохранены');
  ok(JSON.stringify(d4.words[3]) === JSON.stringify({ ko: '친구', rom: 'chingu', trad: '親舊', simp: '亲旧', pinyin: 'qīnjiù', meaning: { ru: 'друг', en: 'friend', zh: '', uz: '', tg: '' } }), 'новое слово: ключи как у остальных слов, пустых лишних нет');
  ok(d4.words[5].meaning.ru === 'певец,\nпевица' || d4.words[5].meaning.ru === 'певец,\nпевица'.trim(), 'вставка: клетка с переносом строки из Google Таблиц');
  ok(JSON.stringify(d4.words[4]) === JSON.stringify({ ko: '바다', rom: 'bada', meaning: { ru: 'море', en: 'sea', zh: '', uz: '', tg: '' } }), 'слово без иероглифов: ключей trad/simp/pinyin нет');
  ok(JSON.stringify({ ...d4, words: null }) === JSON.stringify({ ...o4, words: null }) && JSON.stringify(d4.words.slice(6)) === JSON.stringify(o4.words.slice(3)), 'остальные данные урока не тронуты');
  await page.click('[data-dropdraft]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-banner]')?.hidden);

  /* переводы */
  const I = (l) => `src/i18n/${l}.json`;
  const origI = Object.fromEntries(['ru', 'en', 'zh', 'uz', 'tg'].map((l) => [l, readAt('main', I(l))]));
  await page.goto('about:blank');
  await page.goto(SITE + '/admin/#/translations');
  await page.waitForSelector('.am-trg tbody tr', { timeout: 10000 });
  ok((await note()).includes('Всё сохранено'), 'переводы: открытие ничего не меняет');
  await page.fill('.am-search', 'cta2');
  await page.waitForFunction(() => document.querySelectorAll('.am-trg tbody tr[data-i]').length === 1);
  ok(true, 'переводы: поиск находит фразу');
  await page.fill('.am-trg textarea[data-l="tg"]', 'Дарс чӣ тавр сохта шудааст');
  ok((await note()).includes('несохранённые'), 'переводы: правка отмечена');
  await page.fill('.am-search', '');
  await page.waitForTimeout(300);
  await page.click('.am-tabs [data-f="missing"]');
  const missRows = await page.$$eval('.am-trg tbody tr[data-i]', (r) => r.length);
  ok(missRows > 0 && missRows < 50, `переводы: фильтр «Не хватает» (${missRows})`);
  await page.click('.am-tabs [data-f="all"]');
  // вставка блока 2×2 из таблицы в EN/UZ первых строк
  const before0 = await page.inputValue('.am-trg tr[data-i="0"] textarea[data-l="ru"]');
  await page.focus('.am-trg tr[data-i="0"] textarea[data-l="en"]');
  await page.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'Home!\tBosh!\nUniLing!\tUniLing!\n'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  ok((await page.inputValue('.am-trg tr[data-i="1"] textarea[data-l="uz"]')) === 'UniLing!' && (await page.inputValue('.am-trg tr[data-i="0"] textarea[data-l="ru"]')) === before0, 'переводы: вставка блока клеток из таблицы');
  await page.click('.am-tabs [data-f="changed"]');
  const chRows = await page.$$eval('.am-trg tbody tr[data-i] td.k', (r) => r.map((x) => x.textContent));
  ok(chRows.length === 3, 'переводы: фильтр «Изменено» ' + chRows.join(','));
  await shot(page, '11-translations');
  await page.click('[data-save]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('Черновик сохранён'), null, { timeout: 8000 });
  ok(readAt('admin/i18n', I('ru')) === origI.ru && readAt('main', I('tg')) === origI.tg && readAt('admin/i18n', I('tg')).includes('Дарс чӣ тавр сохта шудааст'), 'переводы: черновик в ветке, сайт не тронут, неизменённые файлы как были');
  await page.click('[data-pub]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('На сайте эта же версия'), null, { timeout: 8000 });
  const tg1 = JSON.parse(readAt('main', I('tg'))), tg0 = JSON.parse(origI.tg);
  const diffKeys = Object.keys(tg1).filter((k) => JSON.stringify(tg1[k]) !== JSON.stringify(tg0[k]));
  ok(diffKeys.length === 1 && diffKeys[0] === 'cta2' && readAt('main', I('tg')) === JSON.stringify(tg1, null, 2) + '\n', 'переводы: опубликовано, в TJ изменена ровно одна фраза');
  ok(!repo.refs.has('admin/i18n'), 'переводы: черновик удалён после публикации');

  /* страницы */
  const P = (l) => `src/content/pages/${l}/about.md`;
  const pru = readAt('main', P('ru')), pen = readAt('main', P('en'));
  await page.goto('about:blank');
  await page.goto(SITE + '/admin/#/pages');
  await page.waitForSelector('.am-plain-a');
  await page.click('.am-plain-a[href="#/pages/about"]');
  await page.waitForSelector('#pgB');
  ok((await note()).includes('Всё сохранено'), 'страница: открытие ничего не меняет');
  for (const l of ['en', 'zh', 'uz', 'tg', 'ru']) await page.click(`[data-lang=${l}]`);
  ok((await note()).includes('Всё сохранено'), 'страница: переключение языков ничего не меняет');
  await page.focus('#pgB');
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\n\n## Контакты\n\nПишите нам.');
  await page.waitForTimeout(200);
  ok((await page.innerHTML('.am-prev-b')).includes('<h3>Контакты</h3>'), 'страница: предпросмотр с подзаголовком');
  await page.click('[data-lang=en]');
  await page.fill('#pgT', 'About UniLing');
  await shot(page, '12-page');
  await page.click('[data-save]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('Черновик сохранён'), null, { timeout: 8000 });
  const dru = readAt('admin/pages-about', P('ru')), den = readAt('admin/pages-about', P('en'));
  ok(dru === pru + '\n\n## Контакты\n\nПишите нам.' || dru === pru.replace(/\n?$/, '') + '\n\n## Контакты\n\nПишите нам.', 'страница RU: изменён только текст, заголовок и описание байт в байт');
  ok(den === pen.replace(/^title: .*$/m, 'title: About UniLing'), 'страница EN: изменена только строка заголовка');
  ok(readAt('admin/pages-about', P('zh')) === readAt('main', P('zh')), 'страница: другие языки не тронуты');
  await page.click('[data-pub]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('На сайте эта же версия'), null, { timeout: 8000 });
  ok(readAt('main', P('en')) === den && readAt('main', P('ru')) === dru, 'страница: опубликовано');

  /* файлы и материалы */
  const UP = 'public/uploads/kartochki-uroka-2.pdf', MAT = 'src/data/materials.json';
  const pdf = Buffer.from('%PDF-1.4\n\x00\xff binary\n', 'latin1');
  const mat0 = readAt('main', MAT);
  await page.goto('about:blank');
  await page.goto(SITE + '/admin/#/files');
  await page.waitForSelector('.am-mats .am-item', { timeout: 10000 });
  ok((await note()).includes('Всё сохранено'), 'файлы: открытие материалов ничего не меняет');
  for (const l of ['en', 'zh', 'uz', 'tg', 'ru']) await page.click(`.am-mats [data-lang=${l}]`);
  ok((await note()).includes('Всё сохранено'), 'файлы: переключение языков ничего не меняет');
  await page.setInputFiles('[data-up]', { name: 'Карточки урока 2.PDF', mimeType: 'application/pdf', buffer: pdf });
  await page.waitForSelector('.am-flist li:has-text("kartochki-uroka-2.pdf")', { timeout: 8000 });
  const up = readAt('main', UP);
  ok(Buffer.isBuffer(up) && up.equals(pdf), 'файлы: загрузка в main байт в байт, имя латиницей');
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(3700);
  await shot(page, '13-files');
  let w0 = repo.writes;
  await page.setInputFiles('[data-up]', { name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(26 * 1024 * 1024) });
  await page.waitForSelector('.am-toast.bad:has-text("25 МБ")', { timeout: 8000 });
  ok(repo.writes === w0, 'файлы: больше 25 МБ не загружается');
  await page.setInputFiles('[data-up]', { name: 'kartochki-uroka-2.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-2') });
  await page.waitForSelector('dialog.am-dialog[open]');
  ok((await page.textContent('dialog.am-dialog')).includes('Заменить'), 'файлы: то же имя — спрашивает «Заменить?»');
  await page.click('dialog.am-dialog button[value=no]');
  await page.waitForTimeout(300);
  ok(readAt('main', UP).equals(pdf), 'файлы: отказ от замены ничего не меняет');
  // новый материал с этим файлом
  await page.click('.am-mats .am-add');
  const last = '.am-mats .am-item >> nth=-1';
  const fld = (label) => `${last} >> .am-f:has(label:has-text("${label}")) >> input`;
  await page.fill(fld('Название'), 'Карточки урока 2');
  await page.fill(fld('Файл для скачивания'), '/uploads/kartochki-uroka-2.pdf');
  await page.fill(fld('Формат'), 'PDF · A4');
  await page.click('[data-save]');
  await page.waitForSelector('.am-toast.bad:has-text("короткое имя")');
  ok(!repo.refs.has('admin/materials'), 'материалы: без короткого имени не сохраняется');
  await page.fill(fld('Короткое имя'), 'korean-lesson-2-cards');
  await page.click('[data-save]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('Черновик сохранён'), null, { timeout: 8000 });
  const m1 = JSON.parse(readAt('admin/materials', MAT)), m0 = JSON.parse(mat0);
  ok(readAt('main', MAT) === mat0 && JSON.stringify(m1.items.slice(0, -1)) === JSON.stringify(m0.items), 'материалы: черновик в ветке, старые материалы не тронуты');
  ok(JSON.stringify(m1.items.at(-1)) === JSON.stringify({ id: 'korean-lesson-2-cards', type: 'free', course: 'korean', format: 'PDF · A4', file: '/uploads/kartochki-uroka-2.pdf', title: { ru: 'Карточки урока 2', en: '', zh: '', uz: '', tg: '' }, description: { ru: '', en: '', zh: '', uz: '', tg: '' } }), 'материалы: новый материал записан, поля по порядку');
  await page.click('[data-pub]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('На сайте эта же версия'), null, { timeout: 8000 });
  ok(readAt('main', MAT) === JSON.stringify(m1, null, 2) + '\n', 'материалы: опубликовано');
  await shot(page, '13b-materials');
  await page.click('.am-flist li:has-text("kartochki-uroka-2.pdf") [data-del]');
  await page.waitForSelector('dialog.am-dialog[open]');
  ok((await page.textContent('dialog.am-dialog')).includes('Карточки урока 2'), 'файлы: удаление предупреждает, что файл указан в материале');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => !document.querySelector('.am-flist')?.textContent.includes('kartochki-uroka-2.pdf'), null, { timeout: 8000 });
  ok(readAt('main', UP) === undefined, 'файлы: удалён из main');

  /* настройки сайта */
  const S = 'src/data/site.json', s0 = readAt('main', S);
  await page.goto('about:blank');
  await page.goto(SITE + '/admin/#/settings');
  await page.waitForSelector('.am-set .am-fields input', { timeout: 10000 });
  ok((await note()).includes('Всё сохранено'), 'настройки: открытие ничего не меняет');
  const sf = (label) => `.am-set .am-f:has(label:has-text("${label}")) input`;
  await page.fill(sf('Почта для связи'), 'плохая');
  await page.click('[data-pub]');
  await page.waitForSelector('.am-toast.bad:has-text("Почта")');
  await page.fill(sf('Почта для связи'), 'hi@uniling.app');
  await shot(page, '14-settings');
  await page.click('[data-pub]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('На сайте эта же версия'), null, { timeout: 8000 });
  ok(readAt('main', S) === s0.replace('hello@example.com', 'hi@uniling.app'), 'настройки: изменена только почта');

  /* темы курса */
  const C = 'src/data/korean/course.json', c0 = readAt('main', C);
  await page.goto('about:blank');
  await page.goto(SITE + '/admin/#/lessons');
  await page.click('a[href="#/lessons/course"]');
  await page.waitForSelector('.am-set .am-item', { timeout: 10000 });
  for (const l of ['en', 'zh', 'uz', 'tg', 'ru']) await page.click(`.am-set [data-lang=${l}]`);
  ok((await note()).includes('Всё сохранено'), 'темы курса: открытие и языки ничего не меняют');
  const fam = JSON.parse(c0).topics.findIndex((t) => t.title.ru === 'Семья'); // перед ней — блок 0
  const it = fam + (JSON.parse(c0).blocks || []).length; // выше списка тем — список блоков курса
  await page.click(`.am-set .am-item >> nth=${it} >> summary`);
  await page.fill(`.am-set .am-item >> nth=${it} >> .am-f-loc input`, 'Моя семья');
  await page.click('[data-save]');
  await page.waitForFunction(() => document.querySelector('[data-note]')?.textContent.includes('Черновик сохранён'), null, { timeout: 8000 });
  const cd = JSON.parse(readAt('admin/korean-course', C));
  ok(cd.topics[fam].title.ru === 'Моя семья' && readAt('admin/korean-course', C) === c0.replace('"ru": "Семья"', '"ru": "Моя семья"') && readAt('main', C) === c0, 'темы курса: черновик, изменено только название темы');
  await page.click('[data-dropdraft]');
  await page.click('dialog.am-dialog button[value=yes]');
  await page.waitForFunction(() => document.querySelector('[data-banner]')?.hidden !== false);

  ok(errs2.length === 0, 'редактор: нет ошибок JavaScript' + (errs2.length ? ': ' + errs2.join('; ') : ''));
  await ctx.close();

  // телефон: редактор
  ctx = await newCtx({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 3 : 1, isMobile: true, hasTouch: true });
  page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('uniling_admin_token', 'gho_TEST'); localStorage.setItem('lvc_theme', 'light'); } catch { /* about:blank */ } });
  await openLesson('lessons', 'lesson-01');
  await page.click('.am-steps button:has-text("Текст")');
  await page.fill('.am-f-list .am-item >> nth=1 >> .am-f-loc input', 'Меня зовут Ли Вэй!');
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'телефон: редактор без горизонтальной прокрутки');
  await page.waitForTimeout(300);
  await shot(page, '8-mobile-editor');
  await page.click('[data-prevbtn]');
  await page.waitForTimeout(400);
  ok(await page.isVisible('.am-prev-b'), 'телефон: предпросмотр открывается кнопкой');
  await shot(page, '9-mobile-preview');
  await ctx.close();
} catch (e) {
  console.error(e); fails++;
} finally {
  await browser.close();
  srv.kill();
  spawn('npx', ['astro', 'preview', 'stop'], { stdio: 'ignore' });
}
console.log(fails ? `\n${fails} проверок не прошло` : '\nВсе проверки прошли');
process.exit(fails ? 1 : 0);
