/**
 * Cloudflare Worker сайта: отдаёт статические файлы (dist) и обслуживает вход в админку.
 *
 * /api/auth     — начало входа через GitHub (Decap CMS открывает его во всплывающем окне)
 * /api/callback — GitHub возвращает сюда код; меняем его на токен и передаём токен админке
 *
 * Переменные окружения (Cloudflare → Workers → language-via-chinese → Settings → Variables and Secrets):
 *   GITHUB_CLIENT_ID      — Client ID из GitHub OAuth App (тип Secret)
 *   GITHUB_CLIENT_SECRET  — Client secret из GitHub OAuth App (тип Secret)
 *   ALLOWED_GITHUB_USERS  — кому можно входить, логины через запятую (задано в wrangler.jsonc)
 *
 * /api/config   — публичные настройки входа учеников (Supabase), если их нет в сборке сайта:
 *   PUBLIC_SUPABASE_URL       — https://<проект>.supabase.co (тип Text)
 *   PUBLIC_SUPABASE_ANON_KEY  — publishable / anon ключ (тип Text или Secret; он всё равно публичный)
 *   PUBLIC_AUTH_METHODS       — способы входа через запятую: password, email, google (по умолчанию password)
 * Секретов в коде нет.
 */

const STATE_COOKIE = 'decap_oauth_state';
const SCOPES = new Set(['repo', 'public_repo']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/config' || url.pathname === '/api/config/') return config(env);
    if (url.pathname === '/api/auth' || url.pathname === '/api/auth/') return auth(request, env, url);
    if (url.pathname === '/api/callback' || url.pathname === '/api/callback/') return callback(request, env, url);
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(request);
  },
};

// Только публичные значения: адрес проекта и publishable-ключ (их и так видит браузер). Service role сюда не попадает.
function config(env) {
  const url = (env.PUBLIC_SUPABASE_URL || '').trim();
  const key = (env.PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const body = url && key ? { url, key, methods: (env.PUBLIC_AUTH_METHODS || 'password').trim() } : {};
  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });
}

function auth(request, env, url) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return page(url.origin, 'error', { message: 'Вход не настроен: нет GITHUB_CLIENT_ID или GITHUB_CLIENT_SECRET в переменных Cloudflare.' });
  }
  const state = randomHex(16);
  const scope = SCOPES.has(url.searchParams.get('scope')) ? url.searchParams.get('scope') : 'repo';
  const gh = new URL('https://github.com/login/oauth/authorize');
  gh.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
  gh.searchParams.set('redirect_uri', `${url.origin}/api/callback`);
  gh.searchParams.set('scope', scope);
  gh.searchParams.set('state', state);
  gh.searchParams.set('allow_signup', 'false');
  return new Response(null, {
    status: 302,
    headers: {
      Location: gh.toString(),
      'Set-Cookie': `${STATE_COOKIE}=${state}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      'Cache-Control': 'no-store',
    },
  });
}

async function callback(request, env, url) {
  const origin = url.origin;
  const clear = `${STATE_COOKIE}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
  const fail = (message) => page(origin, 'error', { message }, clear);

  if (url.searchParams.get('error')) return fail(`GitHub: ${url.searchParams.get('error_description') || url.searchParams.get('error')}`);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const saved = readCookie(request.headers.get('Cookie') || '', STATE_COOKIE);
  if (!code || !state || !saved || !safeEqual(state, saved)) return fail('Сессия входа устарела. Закройте окно и нажмите «Войти» ещё раз.');
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return fail('Вход не настроен: нет переменных GitHub в Cloudflare.');

  // 1. код → токен
  let token;
  try {
    const r = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'uniling-cms-auth' },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: `${origin}/api/callback` }),
    });
    const data = await r.json();
    token = data.access_token;
    if (!token) return fail(`GitHub не выдал токен: ${data.error_description || data.error || r.status}`);
  } catch (e) {
    return fail('Не удалось связаться с GitHub. Попробуйте ещё раз.');
  }

  // 2. кто вошёл — пускаем только разрешённые логины
  const allowed = String(env.ALLOWED_GITHUB_USERS || '').split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  let login = '';
  try {
    const r = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'uniling-cms-auth' },
    });
    login = r.ok ? String((await r.json()).login || '') : '';
  } catch (e) { /* login останется пустым */ }
  if (!login || !allowed.includes(login.toLowerCase())) {
    await revoke(env, token);
    return fail(login ? `У аккаунта ${login} нет доступа к админке.` : 'Не удалось проверить аккаунт GitHub.');
  }

  return page(origin, 'success', { token, provider: 'github' }, clear);
}

/** Отзываем токен пользователя, которому вход запрещён (best effort). */
async function revoke(env, token) {
  try {
    await fetch(`https://api.github.com/applications/${env.GITHUB_CLIENT_ID}/token`, {
      method: 'DELETE',
      headers: {
        Authorization: 'Basic ' + btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`),
        Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'uniling-cms-auth',
      },
      body: JSON.stringify({ access_token: token }),
    });
  } catch (e) { /* ничего */ }
}

/**
 * Страница во всплывающем окне по схеме Decap CMS: сообщает окну админки «authorizing:github»,
 * ждёт ответа и отправляет результат только на адрес этого же сайта.
 */
function page(origin, status, content, cookie) {
  const msg = `authorization:github:${status}:${JSON.stringify(content)}`;
  const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const text = status === 'success' ? 'Вход выполнен, окно сейчас закроется…' : String(content.message || 'Ошибка входа');
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Вход в админку</title>
<style>body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;color:#1d2433;background:#fffaf3;text-align:center}</style></head>
<body><p>${escapeHtml(text)}</p><script>
(function(){
  var origin = ${js(origin)}, msg = ${js(msg)};
  if (!window.opener) return;
  function receive(e){
    if (e.origin !== origin) return;
    window.removeEventListener('message', receive);
    window.opener.postMessage(msg, origin);
    ${status === 'success' ? 'setTimeout(function(){ window.close(); }, 300);' : ''}
  }
  window.addEventListener('message', receive);
  window.opener.postMessage('authorizing:github', origin);
})();
</script></body></html>`;
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    'Referrer-Policy': 'no-referrer',
  };
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(html, { status: status === 'success' ? 200 : 400, headers });
}

function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function readCookie(header, name) {
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
