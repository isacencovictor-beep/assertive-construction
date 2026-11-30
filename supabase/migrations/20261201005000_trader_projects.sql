create table public.trader_projects(id uuid primary key,owner_id uuid not null references public.profiles(id),name text not null check(length(trim(name)) between 1 and 160),brief text not null check(length(trim(brief)) between 1 and 2000));
create table public.project_work_stages(id uuid primary key,project_id uuid not null references public.trader_projects(id),trade text not null check(length(trim(trade)) between 1 and 120),task text not null check(length(trim(task)) between 1 and 160),starts_at timestamptz not null,ends_at timestamptz not null check(ends_at>starts_at),slot_id uuid unique references public.agency_slots(id) on delete set null,active boolean not null default true);
alter table public.trader_projects enable row level security;
alter table public.project_work_stages enable row level security;
revoke all on public.trader_projects,public.project_work_stages from public,anon,authenticated;
grant select,insert on public.trader_projects,public.project_work_stages to authenticated;
revoke insert on public.project_work_stages from authenticated;
grant insert(id,project_id,trade,task,starts_at,ends_at) on public.project_work_stages to authenticated;
create policy own_projects on public.trader_projects for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()) and exists(select 1 from public.profiles where id=(select auth.uid()) and role='trader'));
create policy own_stages on public.project_work_stages for all to authenticated using(exists(select 1 from public.trader_projects p where p.id=project_id and p.owner_id=(select auth.uid()))) with check(starts_at>now() and exists(select 1 from public.trader_projects p join public.profiles u on u.id=p.owner_id where p.id=project_id and u.id=(select auth.uid()) and u.role='trader'));
create index waiting_stage_lookup on public.project_work_stages(lower(trim(trade)),starts_at,ends_at) where slot_id is null and active;
create function public.match_project_work() returns trigger language plpgsql security definer set search_path='' as $$
declare candidate record;
begin
 for candidate in select w.id as stage,s.id as slot,p.owner_id,p.name,w.task from public.project_work_stages w join public.trader_projects p on p.id=w.project_id join public.agency_slots s on lower(trim(s.trade))=lower(trim(w.trade)) and s.starts_at=w.starts_at and s.ends_at=w.ends_at
 where w.slot_id is null and w.active and w.starts_at>now() and s.agency_id is null and s.trader_id<>p.owner_id and ((tg_table_name='project_work_stages' and w.id=new.id) or (tg_table_name='agency_slots' and s.id=new.id)) and not exists(select 1 from public.trader_calendar_entries e where e.trader_id=s.trader_id and not e.day_note and e.starts_at<s.ends_at and e.ends_at>s.starts_at)
 order by w.id,s.id for update of w,s skip locked limit 1 loop
 update public.agency_slots set agency_id=candidate.owner_id,project_name=candidate.name,work_stage=candidate.task where id=candidate.slot;
 update public.project_work_stages set slot_id=candidate.slot where id=candidate.stage;
 end loop;
 return new;
end $$;
create trigger match_new_project_stage after insert or update of active on public.project_work_stages for each row when(new.active) execute function public.match_project_work();
create trigger match_new_agency_slot after insert on public.agency_slots for each row execute function public.match_project_work();
create function public.set_stage_matching(p_stage uuid,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin update public.project_work_stages w set active=p_active where w.id=p_stage and w.slot_id is null and w.starts_at>now() and exists(select 1 from public.trader_projects p where p.id=w.project_id and p.owner_id=auth.uid()); if not found then raise exception 'Stage is no longer pending';end if;end $$;
create function public.pause_cancelled_stage() returns trigger language plpgsql security definer set search_path='' as $$begin update public.project_work_stages set active=false where slot_id=old.id;return old;end$$;
create trigger pause_cancelled_stage before delete on public.agency_slots for each row execute function public.pause_cancelled_stage();
revoke all on function public.match_project_work(),public.pause_cancelled_stage(),public.set_stage_matching(uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_stage_matching(uuid,boolean) to authenticated;