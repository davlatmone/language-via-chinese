/* Клиент Supabase для браузера. Публичные ключи берутся:
   1) из переменных сборки PUBLIC_SUPABASE_URL и PUBLIC_SUPABASE_ANON_KEY, если они были при `npm run build`;
   2) иначе из переменных воркера Cloudflare через /api/config (тогда пересборка не нужна).
   anon/publishable ключ защищён правилами RLS в базе. Service role ключ в коде сайта не используется никогда. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type AuthConfig = { url: string; key: string; methods: string[] };

const buildUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const buildKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
const parseMethods = (s?: string | null) => (s || 'password').split(',').map((m) => m.trim()).filter(Boolean);

let cfg: Promise<AuthConfig | null> | null = null;
/** Настройки входа; null, если Supabase не настроен ни при сборке, ни в воркере. */
export const authConfig = (): Promise<AuthConfig | null> => {
  if (!cfg) cfg = (async () => {
    if (buildUrl && buildKey) return { url: buildUrl, key: buildKey, methods: parseMethods(import.meta.env.PUBLIC_AUTH_METHODS) };
    const SS = 'lvc_auth_cfg';
    try { const c = sessionStorage.getItem(SS); if (c) return JSON.parse(c); } catch (e) {}
    try {
      const r = await fetch('/api/config', { headers: { accept: 'application/json' } });
      if (!r.ok) return null;
      const j = await r.json();
      const out = j?.url && j?.key ? { url: String(j.url), key: String(j.key), methods: parseMethods(j.methods) } : null;
      if (out) try { sessionStorage.setItem(SS, JSON.stringify(out)); } catch (e) {}
      return out;
    } catch (e) { return null; }
  })();
  return cfg;
};

let client: Promise<SupabaseClient | null> | null = null;
export const supabase = (): Promise<SupabaseClient | null> => {
  if (!client) client = authConfig().then((c) => c ? createClient(c.url, c.key, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true, storageKey: 'lvc_auth' } }) : null);
  return client;
};
