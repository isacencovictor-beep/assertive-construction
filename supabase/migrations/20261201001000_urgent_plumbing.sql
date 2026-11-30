create table public.urgent_plumbing_alerts(
 request_id uuid not null, trader_id uuid not null references public.profiles(id), customer_id uuid not null references public.profiles(id),
 description text not null check(length(trim(description)) between 1 and 1000), postcode text not null, callback text not null, created_at timestamptz not null default now(), primary key(request_id,trader_id));
alter table public.urgent_plumbing_alerts enable row level security;
revoke all on public.urgent_plumbing_alerts from public,anon,authenticated;
grant select on public.urgent_plumbing_alerts to authenticated;
grant select,insert on public.urgent_plumbing_alerts to service_role;
create policy recipient_reads on public.urgent_plumbing_alerts for select to authenticated using(trader_id=(select auth.uid()));
create index urgent_alert_inbox on public.urgent_plumbing_alerts(trader_id,created_at desc);
create function public.urgent_plumber_bases() returns table(trader_id uuid,postcode text,radius numeric) language sql stable set search_path='' as $$
 select t.user_id,t.coverage_postcode,least(coalesce(t.coverage_miles,20),20)::numeric from public.trader_profiles t join public.profiles p on p.id=t.user_id
 where p.role='trader' and t.available is distinct from false and nullif(trim(t.coverage_postcode),'') is not null and
 (t.main_trade ilike '%plumb%' or exists(select 1 from public.trader_custom_skills s where s.user_id=t.user_id and s.skill ilike '%plumb%') or exists(select 1 from public.trader_skills s join public.trade_categories c on c.id=s.category_id where s.trader_id=t.user_id and c.name ilike '%plumb%')) $$;
revoke all on function public.urgent_plumber_bases() from public,anon,authenticated;
grant execute on function public.urgent_plumber_bases() to service_role;
create function public.request_urgent_plumber(p_id uuid,p_district text,p_issue text) returns integer language plpgsql security definer set search_path='' as $$
declare owner uuid:=auth.uid(); district text:=upper(trim(p_district)); inserted integer;
begin
 if not exists(select 1 from public.profiles where id=owner and role='customer') then raise exception 'Customer sign-in required'; end if;
 if district is null or district !~ '^[A-Z]{1,2}[0-9][0-9A-Z]?$' or p_issue is null or length(trim(p_issue)) not between 1 and 1000 then raise exception 'Enter a postcode district and issue description'; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner::text,0));
 if exists(select 1 from public.jobs where id=p_id and owner_id=owner) then return (select count(*) from public.urgent_plumbing_alerts where request_id=p_id and customer_id=owner); end if;
 if exists(select 1 from public.jobs where owner_id=owner and title='Urgent plumbing call-out' and created_at>now()-interval '2 minutes') then raise exception 'Your recent call-out is already posted'; end if;
 insert into public.jobs(id,owner_id,category_id,title,description,area,required_skill)
 select p_id,owner,id,'Urgent plumbing call-out',trim(p_issue),district,'Plumbing' from public.trade_categories where name='Plumbing';
 insert into public.urgent_plumbing_alerts(request_id,trader_id,customer_id,description,postcode,callback)
 select p_id,t.trader_id,owner,trim(p_issue),district,'' from public.urgent_plumber_bases() t
 where regexp_replace(upper(regexp_replace(trim(t.postcode),'\s','','g')),'[0-9][A-Z]{2}$','')=district;
 get diagnostics inserted=row_count;
 return inserted;
end $$;
revoke all on function public.request_urgent_plumber(uuid,text,text) from public,anon;
grant execute on function public.request_urgent_plumber(uuid,text,text) to authenticated;