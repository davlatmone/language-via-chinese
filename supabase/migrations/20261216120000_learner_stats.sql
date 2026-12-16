-- UniLing: статистика ученика для страницы «Мой прогресс».
-- Выполните в Supabase после 20261216000000_init.sql: SQL Editor → New query → вставьте файл → Run.
-- Одна строка на пользователя; удаляется каскадно вместе с аккаунтом.

create table if not exists public.learner_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  srs jsonb not null default '{}'::jsonb,   -- интервальные повторения: {"학생": {"lv": 2, "due": "2026-12-20", ...}}
  log jsonb not null default '[]'::jsonb,   -- последние результаты упражнений (до 3000)
  time_sec integer not null default 0 check (time_sec >= 0),  -- общее время занятий
  updated_at timestamptz not null default now(),
  constraint log_size check (jsonb_array_length(log) <= 3000)
);

alter table public.learner_stats enable row level security;

drop policy if exists "own stats" on public.learner_stats;
create policy "own stats" on public.learner_stats
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.learner_stats from anon;

-- права для вошедших учеников (новые проекты Supabase не дают их автоматически)
grant select, insert, update, delete on public.learner_stats to authenticated;
