-- Bocado: sync table for Supabase.
-- Run once in your Supabase project: Dashboard > SQL Editor > New query > paste > Run.

create table if not exists public.records (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('food','recipe','meal','diary','weight','profile')),
  id         text not null,
  data       jsonb not null,
  deleted    boolean not null default false,
  updated_at bigint not null,
  server_at  timestamptz not null default now(),
  primary key (user_id, kind, id)
);

create index if not exists records_user_server_at on public.records (user_id, server_at);

-- server_at always comes from the server clock, so pulls never miss a row.
create or replace function public.records_touch() returns trigger
language plpgsql as $$
begin
  new.server_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
for each row execute function public.records_touch();

-- Only the owner can see or change their rows.
alter table public.records enable row level security;

drop policy if exists "own rows select" on public.records;
drop policy if exists "own rows insert" on public.records;
drop policy if exists "own rows update" on public.records;
drop policy if exists "own rows delete" on public.records;

create policy "own rows select" on public.records for select to authenticated using (user_id = auth.uid());
create policy "own rows insert" on public.records for insert to authenticated with check (user_id = auth.uid());
create policy "own rows update" on public.records for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows delete" on public.records for delete to authenticated using (user_id = auth.uid());
