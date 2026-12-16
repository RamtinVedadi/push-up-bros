-- Push-up Bros Release 1.0: workout sessions
-- Existing pushup_entries remain the source of truth for repetition totals.
-- Each completed set is stored as one pushup_entries row linked to a session.

create extension if not exists pgcrypto;

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null default ((now() at time zone 'Asia/Tehran')::date),
  exercise_type text not null default 'standard',
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  status text not null default 'completed' check (status in ('in_progress','completed','cancelled')),
  note text not null default '',
  created_at timestamptz not null default now()
);

alter table public.pushup_entries
  add column if not exists session_id uuid
  references public.workout_sessions(id) on delete set null;

create index if not exists workout_sessions_user_date_idx
  on public.workout_sessions(user_id,entry_date desc);
create index if not exists pushup_entries_session_id_idx
  on public.pushup_entries(session_id);

alter table public.workout_sessions enable row level security;

drop policy if exists "Users read own workout sessions" on public.workout_sessions;
create policy "Users read own workout sessions" on public.workout_sessions
  for select to authenticated using (user_id=auth.uid());
drop policy if exists "Users create own workout sessions" on public.workout_sessions;
create policy "Users create own workout sessions" on public.workout_sessions
  for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "Users update own workout sessions" on public.workout_sessions;
create policy "Users update own workout sessions" on public.workout_sessions
  for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "Users delete own workout sessions" on public.workout_sessions;
create policy "Users delete own workout sessions" on public.workout_sessions
  for delete to authenticated using (user_id=auth.uid());

-- Prevent members from attaching repetitions to another member's session.
create or replace function public.validate_pushup_entry_session_owner()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
  if new.session_id is not null and not exists (
    select 1 from public.workout_sessions ws
    where ws.id=new.session_id and ws.user_id=new.user_id
  ) then
    raise exception 'Workout session does not belong to this user';
  end if;
  return new;
end;
$$;

drop trigger if exists validate_pushup_entry_session_owner on public.pushup_entries;
create trigger validate_pushup_entry_session_owner
  before insert or update of session_id,user_id on public.pushup_entries
  for each row execute function public.validate_pushup_entry_session_owner();

grant select, insert, update, delete on public.workout_sessions to authenticated;
