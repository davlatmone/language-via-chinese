// Проверка воркера входа в админку без настоящего GitHub: запросы к GitHub подменяются.
// Запуск: npm run test:auth
import worker from '../worker/index.js';

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '✓ ' : '✗ ') + msg); if (!cond) fails++; };
const ASSETS = { fetch: async () => new Response('static') };
const env = { ASSETS, GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'secret', ALLOWED_GITHUB_USERS: 'davlatmone, other' };
const realFetch = globalThis.fetch;
let ghLogin = 'davlatmone';
let revoked = false;
globalThis.fetch = async (u, init = {}) => {
  const url = String(u);
  if (url === 'https://github.com/login/oauth/access_token') {
    const b = JSON.parse(init.body);
    return Response.json(b.code === 'good' && b.client_secret === 'secret' ? { access_token: 'gho_TEST' } : { error: 'bad_verification_code' });
  }
  if (url === 'https://api.github.com/user') return Response.json({ login: ghLogin });
  if (url.startsWith('https://api.github.com/applications/')) { revoked = init.method === 'DELETE'; return new Response(null, { status: 204 }); }
  throw new Error('unexpected fetch ' + url);
};
const call = (path, headers = {}, e = env) => worker.fetch(new Request('https://uniling.example' + path, { headers }), e);

// статические файлы проходят мимо
ok((await (await call('/ru/')).text()) === 'static', 'обычные страницы отдаются как файлы');
ok((await call('/api/nope')).status === 404, 'неизвестный /api/* → 404');

// начало входа
let r = await call('/api/auth?provider=github&scope=repo');
const loc = new URL(r.headers.get('Location'));
const state = loc.searchParams.get('state');
ok(r.status === 302 && loc.origin === 'https://github.com' && loc.searchParams.get('client_id') === 'cid', '/api/auth перенаправляет на GitHub');
ok(loc.searchParams.get('redirect_uri') === 'https://uniling.example/api/callback', 'адрес возврата — /api/callback этого сайта');
ok(/HttpOnly/.test(r.headers.get('Set-Cookie')) && r.headers.get('Set-Cookie').includes(state), 'state сохраняется в HttpOnly-cookie');
ok(!/secret/.test(r.headers.get('Location')), 'секрет не попадает в адрес');
r = await call('/api/auth', {}, { ASSETS });
ok(r.status === 400 && (await r.text()).includes('не настроен'), 'без переменных — понятная ошибка');

// возврат с GitHub
const cookie = { Cookie: `decap_oauth_state=${state}` };
r = await call(`/api/callback?code=good&state=${state}`, cookie);
let html = await r.text();
ok(r.status === 200 && html.includes('authorization:github:success:') && html.includes('gho_TEST'), 'разрешённый логин получает токен');
ok(html.includes('"https://uniling.example"') && html.includes("e.origin !== origin"), 'токен отправляется только на свой сайт');
ok(/Max-Age=0/.test(r.headers.get('Set-Cookie')), 'cookie со state удаляется');

r = await call(`/api/callback?code=good&state=WRONG`, cookie);
html = await r.text();
ok(r.status === 400 && !html.includes('gho_TEST'), 'чужой state отклоняется');
r = await call(`/api/callback?code=good&state=${state}`);
ok(r.status === 400, 'без cookie вход отклоняется');
r = await call(`/api/callback?code=bad&state=${state}`, cookie);
ok(r.status === 400 && (await r.text()).includes('authorization:github:error:'), 'неверный код → ошибка для админки');

ghLogin = 'stranger';
r = await call(`/api/callback?code=good&state=${state}`, cookie);
html = await r.text();
ok(r.status === 400 && !html.includes('gho_TEST') && html.includes('stranger'), 'чужой логин не пускается');
ok(revoked, 'токен чужого логина отзывается');

ghLogin = 'DavlatMone';
r = await call(`/api/callback?code=good&state=${state}`, cookie);
ok(r.status === 200, 'регистр логина не важен');

globalThis.fetch = realFetch;
if (fails) { console.error(`Ошибок: ${fails}`); process.exit(1); }
console.log('✓ Вход в админку работает (с подменой GitHub)');
