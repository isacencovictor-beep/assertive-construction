alter table public.site_service_requests add column project_id uuid references public.jobs(id), add column accepted_offer_id uuid references public.site_service_offers(id);
create policy project_request_owner on public.site_service_requests as restrictive for insert to authenticated with check(accepted_offer_id is null and (project_id is null or exists(select from public.jobs j where j.id=project_id and j.owner_id=auth.uid())));
create function public.order_project_service(offer_id uuid) returns void language plpgsql security definer set search_path='' as $$begin
update public.site_service_requests r set accepted_offer_id=o.id from public.site_service_offers o where o.id=offer_id and o.request_id=r.id and r.project_id is not null and r.owner_id=auth.uid() and r.accepted_offer_id is null and r.needed>=current_date;
if not found then raise exception 'Order unavailable';end if;end$$;
revoke all on function public.order_project_service(uuid) from public,anon;
grant execute on function public.order_project_service(uuid) to authenticated;
create policy only_unordered_service_offers on public.site_service_offers as restrictive for insert to authenticated with check(exists(select from public.site_service_requests r where r.id=request_id and r.accepted_offer_id is null));