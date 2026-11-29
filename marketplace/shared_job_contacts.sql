create table public.shared_job_contacts (
 job_id uuid primary key references public.jobs(id) on delete cascade,
 share_with_traders boolean not null default false,
 contact_name text not null check(length(trim(contact_name)) between 1 and 120),
 phone text not null check(length(trim(phone)) between 1 and 40),
 address text not null check(length(trim(address)) between 1 and 400),
 postcode text not null check(length(trim(postcode)) between 1 and 16)
);
alter table public.shared_job_contacts enable row level security;
revoke all on public.shared_job_contacts from public,anon,authenticated;
grant select,insert,update,delete on public.shared_job_contacts to authenticated;
create policy owner_manage on public.shared_job_contacts for all to authenticated using(exists(select 1 from public.jobs j where j.id=job_id and j.owner_id=auth.uid())) with check(exists(select 1 from public.jobs j where j.id=job_id and j.owner_id=auth.uid()));
create policy trader_read on public.shared_job_contacts for select to authenticated using(share_with_traders is true and exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='trader') and (exists(select 1 from public.jobs j where j.id=job_id and j.status='open') or exists(select 1 from public.quotations q where q.job_id=shared_job_contacts.job_id and q.trader_id=auth.uid())));