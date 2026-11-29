create function public.decide_quotation(quote_id uuid, accept_quote boolean) returns void language plpgsql security definer set search_path='' as $$
declare target public.jobs%rowtype; offer public.quotations%rowtype;
begin
select j.* into target from public.jobs j join public.quotations q on q.job_id=j.id where q.id=quote_id and j.owner_id=auth.uid() for update of j;
if not found or target.status <> 'open' or accept_quote is null then raise exception 'Job unavailable'; end if;
select * into strict offer from public.quotations where id=quote_id for update;
if offer.status <> 'submitted' or (accept_quote and offer.valid_until <= now()) then raise exception 'Quotation unavailable'; end if;
if accept_quote then
update public.jobs set status='closed' where id=target.id;
update public.quotations set status='accepted' where id=quote_id;
update public.quotations set status='rejected' where job_id=target.id and status='submitted';
else update public.quotations set status='rejected' where id=quote_id;
end if;
end $$;
revoke all on function public.decide_quotation(uuid,boolean) from public,anon;
grant execute on function public.decide_quotation(uuid,boolean) to authenticated;