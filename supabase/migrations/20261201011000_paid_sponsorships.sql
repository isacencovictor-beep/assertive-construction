create table public.site_sponsorships (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.profiles(id),
 business text not null check(length(trim(business)) between 1 and 90), message text not null check(length(trim(message)) between 1 and 220),
 website text not null check(length(website)<=2048 and website ~ '^https://[^[:space:]]+$'), contact_email text not null check(length(contact_email) between 3 and 254 and position('@' in contact_email)>1),
 created_at timestamptz not null default now(), paid_gbp numeric(10,2), live_until timestamptz,
 check(live_until is null or paid_gbp>0 and paid_gbp is not null));
alter table public.site_sponsorships enable row level security;
revoke all on public.site_sponsorships from public,anon,authenticated;
grant select on public.site_sponsorships to authenticated;
grant insert(business,message,website,contact_email) on public.site_sponsorships to authenticated;
grant update(paid_gbp,live_until) on public.site_sponsorships to authenticated;
create policy sponsorship_submit on public.site_sponsorships for insert to authenticated with check(owner_id=auth.uid());
create policy sponsorship_manage_read on public.site_sponsorships for select to authenticated using(owner_id=auth.uid() or auth.jwt()->'app_metadata'->>'role'='admin');
create policy sponsorship_manage_update on public.site_sponsorships for update to authenticated using(auth.jwt()->'app_metadata'->>'role'='admin') with check(auth.jwt()->'app_metadata'->>'role'='admin');
create function public.current_sponsors() returns table(business text,message text,website text) language sql stable security definer set search_path='' as $$select s.business,s.message,s.website from public.site_sponsorships s where s.live_until>now() and s.paid_gbp>0 order by s.live_until,s.id$$;
revoke all on function public.current_sponsors() from public;grant execute on function public.current_sponsors() to anon,authenticated;