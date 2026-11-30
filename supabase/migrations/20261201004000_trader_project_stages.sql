alter table public.agency_slots add column project_name text, add column work_stage text;
create function public.subcontract_schedule(p_action text,p_id uuid default null,p_start timestamptz default null,p_end timestamptz default null,p_trade text default null,p_project text default null,p_stage text default null)
returns table(slot_id uuid,trade_name text,starts timestamptz,ends timestamptz,trader_name text,agency_name text,booked boolean,own_slot boolean,project_name text,work_stage text)
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); kind text;
begin
 select role::text into kind from public.profiles where id=actor;
 if kind is null or kind not in ('company','trader') then raise exception 'Trader or agency account required'; end if;
 if p_action='book' then
 if length(trim(coalesce(p_project,'')))>160 or length(trim(coalesce(p_stage,'')))>160 then raise exception 'Project and stage must be at most 160 characters'; end if;
 update public.agency_slots x set agency_id=actor,project_name=nullif(trim(p_project),''),work_stage=nullif(trim(p_stage),'')
 where x.id=p_id and x.trader_id<>actor and x.agency_id is null and x.starts_at>now();
 if not found then raise exception 'This slot cannot be booked. Refresh availability.'; end if;
 elsif p_action in ('publish','cancel','withdraw') then perform public.agency_schedule(p_action,p_id,p_start,p_end,p_trade);
 elsif p_action is distinct from 'list' then raise exception 'Invalid action'; end if;
 return query select x.id,x.trade,x.starts_at,x.ends_at,t.display_name::text,a.display_name::text,x.agency_id is not null,x.trader_id=actor,x.project_name,x.work_stage
 from public.agency_slots x join public.profiles t on t.id=x.trader_id left join public.profiles a on a.id=x.agency_id
 where x.ends_at>now() and (x.trader_id=actor or x.agency_id=actor or (x.agency_id is null and x.starts_at>now() and not exists(select 1 from public.trader_calendar_entries e where e.trader_id=x.trader_id and not e.day_note and e.starts_at<x.ends_at and e.ends_at>x.starts_at))) order by x.starts_at,x.trade,x.id;
end $$;
revoke all on function public.subcontract_schedule(text,uuid,timestamptz,timestamptz,text,text,text) from public,anon;
grant execute on function public.subcontract_schedule(text,uuid,timestamptz,timestamptz,text,text,text) to authenticated;