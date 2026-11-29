create function public.quotation_customer_details() returns table(quotation_id uuid,customer_name text,job_area text) language sql stable security definer set search_path='' as $$
select q.id,p.display_name,j.area from public.quotations q join public.jobs j on j.id=q.job_id join public.profiles p on p.id=j.owner_id where (select auth.uid()) is not null and (q.trader_id=(select auth.uid()) or j.owner_id=(select auth.uid()) or (select auth.jwt()->'app_metadata'->>'role')='admin')
$$;
revoke all on function public.quotation_customer_details() from public,anon;
grant execute on function public.quotation_customer_details() to authenticated;