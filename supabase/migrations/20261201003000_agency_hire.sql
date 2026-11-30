create table public.agency_slots(
 id uuid primary key default gen_random_uuid(), trader_id uuid not null references public.profiles(id), agency_id uuid references public.profiles(id),
 trade text not null check(length(trim(trade)) between 1 and 120), starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at));
create index agency_slots_dates on public.agency_slots(trader_id,starts_at);
alter table public.agency_slots enable row level security;
revoke all on public.agency_slots from public,anon,authenticated;
create function public.agency_schedule(p_action text,p_id uuid default null,p_start timestamptz default null,p_end timestamptz default null,p_trade text default null)
returns table(slot_id uuid,trade_name text,starts timestamptz,ends timestamptz,trader_name text,agency_name text,booked boolean)
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); kind text; s public.agency_slots%rowtype;
begin
 select role::text into kind from public.profiles where id=actor;
 if kind is null or kind not in ('company','trader') then raise exception 'Trader or agency account required'; end if;
 if p_action='publish' and kind='trader' then
 perform pg_advisory_xact_lock(hashtextextended(actor::text,21));
 if p_start is null or p_end is null or p_start<=now() or p_end<=p_start then raise exception 'Choose a future time range'; end if;
 if exists(select 1 from public.agency_slots x where x.trader_id=actor and x.starts_at<p_end and x.ends_at>p_start)
 or exists(select 1 from public.trader_calendar_entries e where e.trader_id=actor and not e.day_note and e.starts_at<p_end and e.ends_at>p_start) then raise exception 'This time overlaps your schedule'; end if;
 insert into public.agency_slots(trader_id,trade,starts_at,ends_at) values(actor,trim(p_trade),p_start,p_end);
 elsif p_action in ('book','withdraw','cancel') then
 select * into strict s from public.agency_slots where id=p_id for update;
 if p_action='book' and kind='company' and s.agency_id is null and s.starts_at>now() then
 if exists(select 1 from public.trader_calendar_entries e where e.trader_id=s.trader_id and not e.day_note and e.starts_at<s.ends_at and e.ends_at>s.starts_at) then raise exception 'The trader is no longer available'; end if;
 update public.agency_slots set agency_id=actor where id=p_id;
 elsif p_action='withdraw' and s.trader_id=actor and s.agency_id is null then delete from public.agency_slots where id=p_id;
 elsif p_action='cancel' and (s.agency_id=actor or s.trader_id=actor) and s.agency_id is not null and s.starts_at>now() then delete from public.agency_slots where id=p_id;
 else raise exception 'This slot is no longer available for that action'; end if;
 elsif p_action<>'list' then raise exception 'Invalid action'; end if;
 return query select x.id,x.trade,x.starts_at,x.ends_at,t.display_name::text,a.display_name::text,x.agency_id is not null
 from public.agency_slots x join public.profiles t on t.id=x.trader_id left join public.profiles a on a.id=x.agency_id
 where x.ends_at>now() and (x.trader_id=actor or x.agency_id=actor or (kind='company' and x.agency_id is null and x.starts_at>now() and not exists(select 1 from public.trader_calendar_entries e where e.trader_id=x.trader_id and not e.day_note and e.starts_at<x.ends_at and e.ends_at>x.starts_at))) order by x.starts_at,x.id;
end $$;
revoke all on function public.agency_schedule(text,uuid,timestamptz,timestamptz,text) from public,anon;
grant execute on function public.agency_schedule(text,uuid,timestamptz,timestamptz,text) to authenticated;
create function public.guard_agency_booking_time() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='agency_slots' then
 perform pg_advisory_xact_lock(hashtextextended(new.trader_id::text,21));
 if exists(select 1 from public.trader_calendar_entries e where e.trader_id=new.trader_id and not e.day_note and e.starts_at<new.ends_at and e.ends_at>new.starts_at) then raise exception 'Time conflicts with a calendar appointment'; end if;
 elsif not new.day_note then
 perform pg_advisory_xact_lock(hashtextextended(new.trader_id::text,21));
 if exists(select 1 from public.agency_slots x where x.trader_id=new.trader_id and x.agency_id is not null and x.starts_at<new.ends_at and x.ends_at>new.starts_at) then raise exception 'Time conflicts with an agency booking'; end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_agency_booking_time() from public,anon,authenticated;
create trigger check_booking_calendar before update of agency_id on public.agency_slots for each row execute function public.guard_agency_booking_time();
create trigger check_calendar_booking before insert or update on public.trader_calendar_entries for each row execute function public.guard_agency_booking_time();