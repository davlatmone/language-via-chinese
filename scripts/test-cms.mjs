// Проверка админки без входа в GitHub: Decap CMS работает с файлами проекта через decap-server.
//  1) админка открывается и все коллекции загружаются;
//  2) каждая запись (все уроки, выжимки, курс, страницы на 5 языках, строки, материалы, настройки)
//     открывается, получает «пустую» правку (символ ввели и стёрли) и сохраняется;
//  3) после этого git diff по данным должен быть пустым — схема полей ничего не стирает и не переставляет.
//
// Нужно: собранный сайт (npm run build), Playwright с Chromium, decap-server (npx -y decap-server).
// Запуск: npm run build && npm run test:cms
// Без интернета можно указать локальную сборку Decap: DECAP_DIST=/путь/к/decap-cms/dist
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Нужен Playwright: npm i -g playwright && npx playwright install chromium'); process.exit(1); }

const ROOT = process.cwd();
const SITE = process.env.SITE || 'http://localhost:4321';
const DATA = ['src/data', 'src/i18n', 'src/content/pages'];
const dirty = execSync(`git status --porcelain -- ${DATA.join(' ')}`).toString().trim();
if (dirty) { console.error('Сначала сохраните (commit) изменения в данных — тест сравнивает файлы с git:\n' + dirty); process.exit(1); }

const procs = [];
const start = (cmd, args, env = {}) => { const p = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: 'ignore' }); procs.push(p); return p; };
const stop = () => procs.forEach((p) => { try { p.kill(); } catch {} });
process.on('exit', stop);
const wait = async (url) => { for (let i = 0; i < 60; i++) { try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 500)); } } throw new Error('не запустился ' + url); };

const serverBin = process.env.DECAP_SERVER || 'npx';
start(serverBin, serverBin === 'npx' ? ['-y', 'decap-server'] : [], { GIT_REPO_DIRECTORY: ROOT, PORT: '8081' });
// сайт: уже запущенный astro preview или новый
try { await fetch(SITE + '/admin/decap/'); } catch { start('npx', ['astro', 'preview', '--port', new URL(SITE).port]); }
await wait('http://localhost:8081/api/v1');
await wait(SITE + '/admin/decap/');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
// локальная проверка: публикация сразу в файлы (редакционный режим проверяется на GitHub)
await page.route('**/admin/decap/config.yml', async (route) => {
  const r = await route.fetch();
  route.fulfill({ response: r, body: (await r.text()).replace('publish_mode: editorial_workflow', 'publish_mode: simple') });
});
if (process.env.DECAP_DIST) {
  await page.route('https://unpkg.com/decap-cms@*/dist/**', (route) => {
    const f = path.join(process.env.DECAP_DIST, new URL(route.request().url()).pathname.split('/dist/')[1]);
    route.fulfill({ path: f });
  });
}

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

await page.goto(SITE + '/admin/decap/');
// локальный режим: кнопка входа без GitHub
const login = page.getByRole('button', { name: /login|войти/i });
await login.waitFor({ timeout: 60000 });
await login.click();
await page.waitForSelector('a[href*="#/collections/"]', { timeout: 30000 });
const cols = await page.$$eval('a[href*="#/collections/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href').split('/')[2]))]);
ok(['lessons', 'reviews', 'course', 'pages', 'strings', 'settings'].every((c) => cols.includes(c)), 'все коллекции в меню: ' + cols.join(', '));

const entries = [];
for (const f of fs.readdirSync('src/data/korean/lessons')) entries.push(['lessons', f.replace('.json', '')]);
for (const f of fs.readdirSync('src/data/korean/reviews')) entries.push(['reviews', f.replace('.json', '')]);
entries.push(['course', 'korean']);
for (const f of fs.readdirSync('src/content/pages/ru')) entries.push(['pages', f.replace('.md', '')]);
for (const l of ['ru', 'en', 'zh', 'uz', 'tg']) entries.push(['strings', l]);
entries.push(['settings', 'materials'], ['settings', 'site']);

for (const [col, slug] of entries) {
  const isFile = ['course', 'strings', 'settings'].includes(col);
  await page.goto(`${SITE}/admin/decap/#/collections/${col}/${isFile ? 'entries' : 'entries'}/${slug}`);
  try {
    // поле для пробной правки: простое текстовое поле без проверки формата
    const FIELD = { lessons: 'hz', reviews: 'hz', course: 'color', pages: 'title', strings: 'brand', settings: slug === 'site' ? 'name' : 'format' };
    if (col === 'settings' && slug === 'materials') { // список материалов свёрнут — раскрываем первый
      await page.getByText(/Слова урока 1 для Anki/).first().locator('xpath=..').locator('button').first().click();
    }
    const input = page.locator(`input[id^="${FIELD[col]}-field-"]:visible`).first();
    await input.waitFor({ timeout: 30000 });
    // правка «x» → сохранить → убрать «x» → сохранить: файл должен стать ровно таким, как был
    for (const step of ['add', 'remove']) {
      if (step === 'remove') { // заново открыть запись: админка сравнивает с тем, что открыто
        await page.reload();
        if (col === 'settings' && slug === 'materials') await page.getByText(/Слова урока 1 для Anki/).first().locator('xpath=..').locator('button').first().click();
        await input.waitFor({ timeout: 30000 });
      }
      await input.click();
      await page.keyboard.press('End');
      if (step === 'add') await page.keyboard.type('x'); else await page.keyboard.press('Backspace');
      await page.getByText(/несохраненные изменения|unsaved changes/i).first().waitFor({ timeout: 10000 });
      await page.getByRole('button', { name: /^(опубликовать|publish)$/i }).first().click();
      await page.getByText(/^(опубликовать сейчас|publish now)$/i).first().click();
      await page.getByText(/изменения сохранены|changes saved/i).first().waitFor({ timeout: 30000 });
      await page.waitForTimeout(400);
    }
    ok(true, `${col}/${slug}: открыта и сохранена`);
  } catch (e) {
    ok(false, `${col}/${slug}: ${e.message.split('\n')[0]}`);
  }
}

const diff = execSync(`git diff --stat -- ${DATA.join(' ')}`).toString().trim();
ok(!diff, diff ? 'после сохранения без правок файлы изменились:\n' + diff : 'сохранение без правок не меняет ни одного файла');
ok(!errors.length, errors.length ? 'ошибки на странице: ' + errors.slice(0, 3).join(' | ') : 'ошибок JavaScript нет');

await browser.close();
stop();
if (fails) { console.error(`Ошибок: ${fails}. Посмотреть изменения: git diff; вернуть: git checkout -- src`); process.exit(1); }
console.log('✓ Админка: все записи сохраняются без потерь');
process.exit(0);
