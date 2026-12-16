-- Language via Chinese: профили, прогресс и дни занятий.
-- Выполните в Supabase: SQL Editor → New query → вставьте файл → Run.
-- Каждая таблица защищена Row Level Security: пользователь видит и меняет только свои строки.

-- ---------- профиль (все поля необязательные) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  country text check (char_length(country) <= 80),
  native_language text check (char_length(native_language) <= 40),
  ui_language text check (ui_language in ('ru', 'en', 'zh', 'uz', 'tg')),
  consent_profile boolean not null default false,
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- прогресс по урокам ----------
create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id text not null check (char_length(lesson_id) <= 60),
  done jsonb not null default '{}'::jsonb,       -- пройденные блоки: {"warm": true, ...}
  known jsonb not null default '[]'::jsonb,      -- знакомые слова: ["안녕", ...]
  notes text check (char_length(notes) <= 20000), -- записи ученика в блоке «Закрепление»
  finished date,                                 -- когда урок завершён
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- ---------- дни занятий (для серии) ----------
create table if not exists public.study_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);

alter table public.profiles enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.study_days enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "own progress" on public.lesson_progress;
create policy "own progress" on public.lesson_progress
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own days" on public.study_days;
create policy "own days" on public.study_days
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- анонимные посетители не имеют доступа ни к одной таблице
revoke all on public.profiles, public.lesson_progress, public.study_days from anon;

-- Новые проекты Supabase (с 2026 года) не открывают таблицы для сайта автоматически:
-- без этих прав вход работает, но прогресс и профиль не сохраняются (ошибка permission denied).
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.lesson_progress, public.study_days to authenticated;

-- ---------- удаление аккаунта самим пользователем ----------
-- Удаляет запись в auth.users; профиль, прогресс и дни удаляются каскадно.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
