create table public.trader_custom_skills(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.trader_profiles(user_id) on delete cascade, skill text not null check(skill=btrim(skill) and length(skill) between 1 and 120));
create unique index trader_custom_skill_unique on public.trader_custom_skills(user_id,lower(skill));
alter table public.trader_custom_skills enable row level security;
revoke all on public.trader_custom_skills from public,anon,authenticated;
grant select,insert,delete on public.trader_custom_skills to authenticated;
create policy own_custom_skills on public.trader_custom_skills for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());