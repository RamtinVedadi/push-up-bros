-- Push-up Bros schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'New Bro',
  phone text unique,
  role text not null default 'member' check (role in ('admin','member')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists is_active boolean not null default true;

create table if not exists public.pushup_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null default current_date,
  reps integer not null check (reps between 1 and 5000),
  sets integer not null default 1 check (sets between 1 and 100),
  exercise_type text not null default 'standard',
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.pushup_entries add column if not exists exercise_type text not null default 'standard';
alter table public.pushup_entries add column if not exists notification_sent_at timestamptz;
alter table public.pushup_entries alter column sets set default 1;
create index if not exists pushup_entries_date_idx on public.pushup_entries(entry_date desc);
create index if not exists pushup_entries_user_date_idx on public.pushup_entries(user_id, entry_date desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique,
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, display_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)),
    nullif(new.raw_user_meta_data->>'phone','')
  );
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;
alter table public.pushup_entries enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists "Authenticated users can view crew profiles" on public.profiles;
create policy "Authenticated users can view crew profiles" on public.profiles for select to authenticated using (true);
drop policy if exists "Users can update their own basic profile" on public.profiles;
create policy "Users can update their own basic profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and role = 'member');
drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles" on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Crew can view workout totals" on public.pushup_entries;
create policy "Crew can view workout totals" on public.pushup_entries for select to authenticated using (true);
drop policy if exists "Members insert their own workouts" on public.pushup_entries;
create policy "Members insert their own workouts" on public.pushup_entries for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Members update their own workouts" on public.pushup_entries;
create policy "Members update their own workouts" on public.pushup_entries for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Members delete their own workouts" on public.pushup_entries;
create policy "Members delete their own workouts" on public.pushup_entries for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Users manage their own push subscriptions" on public.push_subscriptions;
create policy "Users manage their own push subscriptions" on public.push_subscriptions
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Enable Postgres Changes so member and workout updates reach open clients.
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
when undefined_object then raise notice 'Create the supabase_realtime publication in Supabase before enabling Realtime.';
end $$;
do $$
begin
  alter publication supabase_realtime add table public.pushup_entries;
exception when duplicate_object then null;
when undefined_object then raise notice 'Create the supabase_realtime publication in Supabase before enabling Realtime.';
end $$;

-- After your first account signs up, promote it to admin:
-- update public.profiles set role='admin' where id=(select id from auth.users where email='YOUR_EMAIL');
