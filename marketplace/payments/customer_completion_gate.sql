create table public.job_payments(
 quotation_id uuid primary key references public.quotations(id),
 amount_pence bigint not null check(amount_pence>0),
 currency text not null default 'gbp' check(currency='gbp'),
 state text not null default 'awaiting_payment' check(state in ('awaiting_payment','funded','release_approved','released','blocked','refunded')),
 stripe_session_id text unique, stripe_charge_id text unique, stripe_transfer_id text unique,
 approved_by uuid references auth.users(id), approved_at timestamptz,
 check(state not in ('release_approved','released') or (approved_by is not null and approved_at is not null and stripe_charge_id is not null)),
 check(state <> 'released' or stripe_transfer_id is not null)
);
alter table public.job_payments enable row level security;
revoke all on public.job_payments from public, anon, authenticated;
grant select(quotation_id,amount_pence,currency,state,approved_at) on public.job_payments to authenticated;
create policy payment_parties_read on public.job_payments for select to authenticated using(exists(select 1 from public.quotations q where q.id=quotation_id and (q.trader_id=auth.uid() or exists(select 1 from public.jobs j where j.id=q.job_id and j.owner_id=auth.uid()))));
create function public.approve_completed_job(p_quotation uuid) returns void language plpgsql security definer set search_path='' as $$
begin
update public.job_payments p set state='release_approved',approved_by=auth.uid(),approved_at=now()
from public.quotations q join public.jobs j on j.id=q.job_id
where p.quotation_id=p_quotation and q.id=p.quotation_id and q.status='accepted' and j.owner_id=auth.uid() and p.state='funded' and p.stripe_charge_id is not null;
if not found then raise exception 'Only the job owner can approve a funded, accepted quotation'; end if;
end $$;
revoke all on function public.approve_completed_job(uuid) from public,anon;
grant execute on function public.approve_completed_job(uuid) to authenticated;