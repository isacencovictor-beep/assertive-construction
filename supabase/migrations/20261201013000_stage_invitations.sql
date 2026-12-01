alter table public.project_work_stages add column fee_gbp numeric(10,2) check(fee_gbp>0),add column shortlist uuid[] not null default '{}';
grant insert(fee_gbp,shortlist) on public.project_work_stages to authenticated;
create table public.stage_invites(stage uuid references public.project_work_stages on delete cascade,worker uuid references public.profiles,declined boolean not null default false,primary key(stage,worker));
alter table public.stage_invites enable row level security;
revoke all on public.stage_invites from public,anon,authenticated;
create or replace function public.match_project_work() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.stage_invites(stage,worker)
 select distinct w.id,s.trader_id from public.project_work_stages w join public.trader_projects p on p.id=w.project_id join public.agency_slots s on lower(trim(s.trade))=lower(trim(w.trade)) and s.starts_at<=w.starts_at and s.ends_at>=w.ends_at
 where w.slot_id is null and w.active and w.fee_gbp>0 and w.starts_at>now() and s.agency_id is null and s.trader_id=any(w.shortlist) and s.trader_id<>p.owner_id and ((tg_table_name='project_work_stages' and w.id=new.id) or (tg_table_name='agency_slots' and s.id=new.id))
 and not exists(select 1 from public.trader_calendar_entries e where e.trader_id=s.trader_id and not e.day_note and e.starts_at<w.ends_at and e.ends_at>w.starts_at) on conflict do nothing;
 return new;end $$;
create function public.stage_inbox() returns table(stage uuid,project text,task text,starts timestamptz,ends timestamptz,fee numeric,incoming boolean,worker_name text) language sql stable security definer set search_path='' as $$
 select w.id,p.name,w.task,w.starts_at,w.ends_at,w.fee_gbp,i.worker=auth.uid(),u.display_name::text from public.stage_invites i join public.project_work_stages w on w.id=i.stage join public.trader_projects p on p.id=w.project_id join public.profiles u on u.id=i.worker where (i.worker=auth.uid() or p.owner_id=auth.uid()) and not i.declined and w.slot_id is null and w.active and w.starts_at>now() and exists(select 1 from public.agency_slots s where s.trader_id=i.worker and s.agency_id is null and lower(trim(s.trade))=lower(trim(w.trade)) and s.starts_at<=w.starts_at and s.ends_at>=w.ends_at) order by w.starts_at $$;
create function public.answer_stage_invite(p_stage uuid,p_accept boolean) returns void language plpgsql security definer set search_path='' as $$
declare w public.project_work_stages%rowtype;s public.agency_slots%rowtype;p public.trader_projects%rowtype; actor uuid:=auth.uid();
begin
 select * into strict w from public.project_work_stages where id=p_stage for update;
 if w.slot_id is not null or not w.active or w.starts_at<=now() or not exists(select 1 from public.stage_invites where stage=p_stage and worker=actor and not declined) then raise exception 'Invitation is closed';end if;
 if not p_accept then update public.stage_invites set declined=true where stage=p_stage and worker=actor;return;end if;
 select * into strict p from public.trader_projects where id=w.project_id;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,21));
 select * into s from public.agency_slots where trader_id=actor and agency_id is null and lower(trim(trade))=lower(trim(w.trade)) and starts_at<=w.starts_at and ends_at>=w.ends_at order by starts_at limit 1 for update;
 if not found then raise exception 'Availability has changed';end if;
 update public.agency_slots set starts_at=w.starts_at,ends_at=w.ends_at,agency_id=p.owner_id,project_name=p.name,work_stage=w.task where id=s.id;
 update public.project_work_stages set slot_id=s.id where id=w.id;
 if s.starts_at<w.starts_at then insert into public.agency_slots(trader_id,trade,starts_at,ends_at) values(actor,s.trade,s.starts_at,w.starts_at);end if;
 if s.ends_at>w.ends_at then insert into public.agency_slots(trader_id,trade,starts_at,ends_at) values(actor,s.trade,w.ends_at,s.ends_at);end if;
end $$;
revoke all on function public.stage_inbox(),public.answer_stage_invite(uuid,boolean) from public,anon;
grant execute on function public.stage_inbox(),public.answer_stage_invite(uuid,boolean) to authenticated;
create function public.configure_stage_invites(p_stage uuid,p_fee numeric,p_list uuid[]) returns void language plpgsql security definer set search_path='' as $$begin
 if p_fee is null or p_fee<=0 or coalesce(cardinality(p_list),0)=0 then raise exception 'Choose a price and shortlist';end if;
 perform 1 from public.project_work_stages w join public.trader_projects p on p.id=w.project_id where w.id=p_stage and w.slot_id is null and w.starts_at>now() and p.owner_id=auth.uid() for update of w;
 if not found then raise exception 'Stage cannot be edited';end if;
 delete from public.stage_invites where stage=p_stage;
 update public.project_work_stages set fee_gbp=p_fee,shortlist=p_list,active=true where id=p_stage;
end$$;revoke all on function public.configure_stage_invites(uuid,numeric,uuid[]) from public,anon;grant execute on function public.configure_stage_invites(uuid,numeric,uuid[]) to authenticated;