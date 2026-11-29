create function public.quotation_trader_names() returns table(quotation_id uuid,trader_name text) language sql stable security definer set search_path='' as $$
select q.id,p.display_name from public.quotations q join public.profiles p on p.id=q.trader_id join public.jobs j on j.id=q.job_id where j.owner_id=auth.uid() or q.trader_id=auth.uid() or auth.jwt()->'app_metadata'->>'role'='admin'
$$;
revoke all on function public.quotation_trader_names() from public,anon;
grant execute on function public.quotation_trader_names() to authenticated;