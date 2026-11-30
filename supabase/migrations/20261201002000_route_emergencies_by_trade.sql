alter table public.urgent_plumbing_alerts add column trade_name text not null default 'Plumbing';
create function public.request_urgent_trade(p_id uuid,p_trade integer,p_district text,p_issue text) returns integer language plpgsql security definer set search_path='' as $$
declare owner uuid:=auth.uid(); district text:=upper(trim(p_district)); inserted integer; trade text; pattern text;
begin
 if not exists(select 1 from public.profiles where id=owner and role='customer') then raise exception 'Customer sign-in required'; end if;
 if district is null or district !~ '^[A-Z]{1,2}[0-9][0-9A-Z]?$' or p_issue is null or length(trim(p_issue)) not between 1 and 1000 then raise exception 'Enter a postcode district and issue description'; end if;
 select name into strict trade from public.trade_categories where id=p_trade;
 pattern:=case trade when 'Plumbing' then 'plumb' when 'Electrical' then 'electric' when 'Carpentry and joinery' then 'carpent|joiner' when 'Roofing' then 'roof' when 'Plastering' then 'plaster' when 'Tiling' then 'tiler|tiling' when 'Painting and decorating' then 'paint|decorat' when 'Bricklaying' then 'brick' else null end;
 perform pg_advisory_xact_lock(hashtextextended(owner::text,0));
 if exists(select 1 from public.jobs where id=p_id and owner_id=owner) then return (select count(*) from public.urgent_plumbing_alerts where request_id=p_id and customer_id=owner); end if;
 if exists(select 1 from public.jobs where owner_id=owner and title='Urgent '||lower(trade)||' call-out' and created_at>now()-interval '2 minutes') then raise exception 'Your recent call-out is already posted'; end if;
 insert into public.jobs(id,owner_id,category_id,title,description,area,required_skill)
 values(p_id,owner,p_trade,'Urgent '||lower(trade)||' call-out',trim(p_issue),district,trade);
 insert into public.urgent_plumbing_alerts(request_id,trader_id,customer_id,description,postcode,callback,trade_name)
 select p_id,t.user_id,owner,trim(p_issue),district,'',trade from public.trader_profiles t join public.profiles p on p.id=t.user_id
 where regexp_replace(upper(regexp_replace(trim(t.coverage_postcode),'\s','','g')),'[0-9][A-Z]{2}$','')=district and p.role='trader' and t.available is distinct from false and (exists(select 1 from public.trader_skills s where s.trader_id=t.user_id and s.category_id=p_trade) or lower(trim(t.main_trade))=lower(trade) or t.main_trade ~* pattern or exists(select 1 from public.trader_custom_skills s where s.user_id=t.user_id and (lower(trim(s.skill))=lower(trade) or s.skill ~* pattern)));
 get diagnostics inserted=row_count;
 return inserted;
end $$;
revoke all on function public.request_urgent_trade(uuid,integer,text,text) from public,anon;
grant execute on function public.request_urgent_trade(uuid,integer,text,text) to authenticated;