create table public.trader_learning_log(
 trader_id uuid not null default auth.uid() references public.profiles(id),
 skill text not null check(length(trim(skill)) between 1 and 100),
 reflection text not null check(length(trim(reflection)) between 10 and 1200),
 primary key(trader_id,skill));
alter table public.trader_learning_log enable row level security;
revoke all on public.trader_learning_log from public,anon,authenticated;
grant select,insert(trader_id,skill,reflection),update(reflection,skill,trader_id) on public.trader_learning_log to authenticated;
create policy private_learning on public.trader_learning_log for all to authenticated using(trader_id=auth.uid()) with check(trader_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and role='trader'));