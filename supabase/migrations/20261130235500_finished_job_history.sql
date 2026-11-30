create table public.finished_job_history (
 job_id uuid primary key references public.jobs(id),
 quotation_id uuid unique not null references public.quotations(id),
 trader_id uuid not null references public.profiles(id),
 work_type text not null,
 finished_on date not null default current_date,
 stars smallint check (stars between 1 and 5),
 feedback text check (feedback in ('Good workmanship','Good communication','Finished on time','Room for improvement'))
);
alter table public.finished_job_history enable row level security;
revoke all on public.finished_job_history from public,anon,authenticated;
grant select on public.finished_job_history to authenticated;
create policy signed_in_history on public.finished_job_history for select to authenticated using(true);
create function public.confirm_finished_work(p_quote uuid, p_stars smallint default null, p_feedback text default null)
returns void language plpgsql security definer set search_path='' as $$
declare item record;
begin
 select q.job_id,q.trader_id,coalesce(c.name,'Construction work') as trade into strict item
 from public.quotations q join public.jobs j on j.id=q.job_id left join public.trade_categories c on c.id=j.category_id
 where q.id=p_quote and q.status='accepted' and j.owner_id=auth.uid() for update of q,j;
 insert into public.finished_job_history(job_id,quotation_id,trader_id,work_type,stars,feedback)
 values(item.job_id,p_quote,item.trader_id,item.trade,p_stars,p_feedback)
 on conflict(job_id) do update set stars=coalesce(excluded.stars,finished_job_history.stars),feedback=case when excluded.stars is null then finished_job_history.feedback else excluded.feedback end
 where finished_job_history.quotation_id=p_quote;
 if not found then raise exception 'This job already has a confirmed trader'; end if;
end $$;
revoke all on function public.confirm_finished_work(uuid,smallint,text) from public,anon;
grant execute on function public.confirm_finished_work(uuid,smallint,text) to authenticated;
create function public.history_trader_directory() returns table(trader_id uuid,trader_name text) language sql stable security definer set search_path='' as $$ select p.id,coalesce(nullif(t.business_name,''),nullif(p.display_name,''),'Trader') from public.profiles p left join public.trader_profiles t on t.user_id=p.id where p.role='trader' order by 2,p.id $$;
revoke all on function public.history_trader_directory() from public,anon;
grant execute on function public.history_trader_directory() to authenticated;
insert into public.finished_job_history(job_id,quotation_id,trader_id,work_type,finished_on)
select q.job_id,q.id,q.trader_id,coalesce(c.name,'Construction work'),p.approved_at::date from public.job_payments p join public.quotations q on q.id=p.quotation_id join public.jobs j on j.id=q.job_id left join public.trade_categories c on c.id=j.category_id where q.status='accepted' and p.approved_by=j.owner_id and p.approved_at is not null and p.state in ('release_approved','released') on conflict do nothing;