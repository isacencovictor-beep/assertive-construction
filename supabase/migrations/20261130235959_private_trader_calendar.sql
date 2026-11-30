create table public.trader_calendar_entries (
 id uuid primary key default gen_random_uuid(),
 trader_id uuid not null references public.profiles(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 160),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at > starts_at)
);
create index trader_calendar_by_start on public.trader_calendar_entries(trader_id,starts_at);
alter table public.trader_calendar_entries enable row level security;
revoke all on public.trader_calendar_entries from anon,public,authenticated;
grant select,insert,update,delete on public.trader_calendar_entries to authenticated;
create policy trader_manages_own_calendar on public.trader_calendar_entries for all to authenticated
 using (trader_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid()) and role='trader'))
 with check (trader_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid()) and role='trader'));