create table public.service_guide_rates(trader_id uuid not null references public.trader_profiles(user_id) on delete cascade,service text not null check(service=lower(btrim(service)) and length(service) between 1 and 120),unit text not null check(unit in ('hour','m²','linear metre','day','item','job')),rate numeric(12,2) not null check(rate>0 and rate<1000000000),primary key(trader_id,service,unit));
alter table public.service_guide_rates enable row level security;
revoke all on public.service_guide_rates from public,anon,authenticated;
grant select,insert,update,delete on public.service_guide_rates to authenticated;
create policy own_guide_rates on public.service_guide_rates for all to authenticated using(trader_id=auth.uid()) with check(trader_id=auth.uid());
create function public.service_price_guide(requested_service text) returns table(unit text,traders bigint,low numeric,average numeric,high numeric) language sql stable security definer set search_path='' as $$
select r.unit,count(*),min(r.rate),round(avg(r.rate),2),max(r.rate) from public.service_guide_rates r where auth.uid() is not null and r.service=lower(btrim(requested_service)) group by r.unit order by r.unit$$;
revoke all on function public.service_price_guide(text) from public,anon;grant execute on function public.service_price_guide(text) to authenticated;