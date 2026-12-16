/* Клиент Supabase для браузера. Публичные ключи приходят из переменных окружения при сборке:
   PUBLIC_SUPABASE_URL и PUBLIC_SUPABASE_ANON_KEY (anon-ключ защищён правилами RLS в базе).
   Service role ключ в коде сайта не используется никогда. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.PUBLIC_SUPABASE_URL;
const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
export const authEnabled = Boolean(url && key);

let client: SupabaseClient | null = null;
export const supabase = (): SupabaseClient | null => {
  if (!authEnabled) return null;
  if (!client) client = createClient(url!, key!, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true, storageKey: 'lvc_auth' } });
  return client;
};
