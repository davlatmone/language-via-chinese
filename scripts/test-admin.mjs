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

/* ---------- подмена GitHub API файлами репозитория ---------- */
const b64 = (s) => Buffer.from(s).toString('base64');
const sha = (s) => 'sha' + Buffer.from(s).length;
function github(route) {
  const u = new URL(route.request().url());
  const p = decodeURIComponent(u.pathname);
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  if (p === '/user') return json({ login: 'davlatmone', name: 'Davlat', avatar_url: '' });
  const m = /^\/repos\/davlatmone\/language-via-chinese\/(.*)$/.exec(p);
  if (!m) return json({ message: 'Not Found' }, 404);
  const rest = m[1];
  if (rest === 'commits') {
    const now = Date.now();
    return json(['Админка: изменён урок «lesson-05»', 'Главная: блок «Почему это работает»', 'Переводы: узбекский'].map((msg, i) => ({
      sha: 'c' + i, html_url: 'https://github.com/x', commit: { message: msg, author: { name: 'd', date: new Date(now - (i + 1) * 3_600_000 * (i * 10 + 1)).toISOString() } },
    })));
  }
  if (rest === 'branches') return json([{ name: 'main', commit: { sha: 'x' } }, { name: 'admin/korean-lessons-lesson-03', commit: { sha: 'y' } }]);
  if (rest.startsWith('contents/')) {
    const fp = rest.slice('contents/'.length);
    if (!fs.existsSync(fp)) return json({ message: 'Not Found' }, 404);
    if (fs.statSync(fp).isDirectory()) {
      return json(fs.readdirSync(fp).map((n) => {
        const full = path.join(fp, n), dir = fs.statSync(full).isDirectory();
        return { name: n, path: full, sha: 'd', size: dir ? 0 : fs.statSync(full).size, type: dir ? 'dir' : 'file' };
      }));
    }
    const text = fs.readFileSync(fp, 'utf8');
    return json({ path: fp, sha: sha(text), content: b64(text), encoding: 'base64' });
  }
  return json({ message: 'Not Found' }, 404);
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
  ok(rows === 6, `главная: 5 уроков и выжимка в списке (${rows})`);
  ok(await page.isVisible('.am-pill.ch'), 'урок с веткой черновика помечен «Есть правки»');
  ok((await page.textContent('[data-count=lessons]')) === '5', 'счётчик уроков в меню');
  await page.waitForTimeout(500);
  await shot(page, '1-home');

  /* разделы */
  for (const [hash, h] of [['#/lessons', 'Уроки'], ['#/translations', 'Переводы'], ['#/pages', 'Страницы'], ['#/files', 'Файлы'], ['#/settings', 'Настройки'], ['#/reviews', 'Выжимки']]) {
    await page.click(`.am-nav a[href="${hash}"]`);
    await page.waitForFunction((t) => document.querySelector('.am-head h1')?.textContent === t, h, { timeout: 8000 });
    ok(await page.isVisible(`.am-nav a.on[href="${hash}"]`), `раздел «${h}» открывается и подсвечен в меню`);
  }
  await page.click('.am-nav a[href="#/lessons"]');
  await page.waitForSelector('.am-list tbody tr');
  await page.click('.am-list tbody tr >> nth=0');
  await page.waitForFunction(() => document.querySelector('.am-head h1')?.textContent === 'Знакомство');
  ok(true, 'клик по уроку открывает его экран');
  await page.goto(SITE + '/admin/#/translations');
  await page.waitForSelector('.am-stats-5');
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
  await page.addInitScript(() => { localStorage.setItem('uniling_admin_token', 'gho_TEST'); localStorage.setItem('lvc_theme', 'light'); });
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
} catch (e) {
  console.error(e); fails++;
} finally {
  await browser.close();
  srv.kill();
  spawn('npx', ['astro', 'preview', 'stop'], { stdio: 'ignore' });
}
console.log(fails ? `\n${fails} проверок не прошло` : '\nВсе проверки прошли');
process.exit(fails ? 1 : 0);
