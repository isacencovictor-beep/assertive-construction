grant update(name,brief) on public.trader_projects to authenticated;
create table public.project_materials(
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.trader_projects(id) on delete cascade,
 material text not null check(length(trim(material)) between 1 and 160), quantity text not null check(length(trim(quantity)) between 1 and 80),
 supplier text not null default '' check(length(supplier)<=160), delivery_date date, delivery_status text not null default 'Needed' check(delivery_status in ('Needed','Ordered','Delivered')),
 notes text not null default '' check(length(notes)<=1000));
create index project_materials_delivery on public.project_materials(project_id,delivery_date);
alter table public.project_materials enable row level security;
revoke all on public.project_materials from public,anon,authenticated;
grant select,delete on public.project_materials to authenticated;
grant insert(project_id,material,quantity,supplier,delivery_date,delivery_status,notes),update(material,quantity,supplier,delivery_date,delivery_status,notes) on public.project_materials to authenticated;
create policy project_owner_materials on public.project_materials for all to authenticated using(exists(select 1 from public.trader_projects p where p.id=project_id and p.owner_id=(select auth.uid()))) with check(exists(select 1 from public.trader_projects p where p.id=project_id and p.owner_id=(select auth.uid())));