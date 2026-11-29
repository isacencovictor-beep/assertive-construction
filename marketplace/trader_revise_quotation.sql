create function public.revise_quotation(quote_id uuid,new_amount numeric,new_description text) returns void language plpgsql security definer set search_path='' as $$
declare target_job uuid;
begin
select job_id into target_job from public.quotations where id=quote_id and trader_id=auth.uid();
perform 1 from public.jobs where id=target_job and status='open' for update;
if not found then raise exception 'Job is unavailable'; end if;
if new_amount is null or new_amount<=0 or new_amount>999999999 or new_amount<>round(new_amount,2) or nullif(trim(new_description),'') is null then raise exception 'Enter a valid price and description'; end if;
update public.quotations set amount=new_amount,description=trim(new_description),status='submitted' where id=quote_id and trader_id=auth.uid() and status in ('submitted','withdrawn') and (valid_until is null or valid_until>now());
if not found then raise exception 'This quotation can no longer be changed'; end if;
end $$;
revoke all on function public.revise_quotation(uuid,numeric,text) from public,anon;
grant execute on function public.revise_quotation(uuid,numeric,text) to authenticated;