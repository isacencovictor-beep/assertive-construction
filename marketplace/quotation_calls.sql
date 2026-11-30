create table public.quote_calls(id uuid primary key default gen_random_uuid(),quote_id uuid not null references public.quotations(id),caller uuid not null,recipient uuid not null,kind text not null check(kind in ('voice','video')),offer text not null check(length(offer)<100000),answer text check(length(answer)<100000),created_at timestamptz not null default now(),ended boolean not null default false);
alter table public.quote_calls enable row level security;
revoke all on public.quote_calls from public,anon,authenticated;
grant select on public.quote_calls to authenticated;
create policy participants_read on public.quote_calls for select to authenticated using(auth.uid() in (caller,recipient) and created_at>now()-interval '6 hours');
create function public.start_quote_call(qid uuid,mode text,sdp text) returns uuid language plpgsql security definer set search_path='' as $$
declare other uuid; result uuid;
begin
select case when auth.uid()=j.owner_id then q.trader_id else j.owner_id end into other from public.quotations q join public.jobs j on j.id=q.job_id where q.id=qid and auth.uid() in (q.trader_id,j.owner_id) and q.status in ('submitted','accepted');
if other is null then raise exception 'Call unavailable';end if;
perform pg_advisory_xact_lock(hashtextextended(qid::text,0));
if exists(select from public.quote_calls where quote_id=qid and not ended and created_at>now()-interval '75 seconds') then raise exception 'Call already in progress';end if;
insert into public.quote_calls(quote_id,caller,recipient,kind,offer) values(qid,auth.uid(),other,mode,sdp) returning id into result;return result;end $$;
create function public.answer_quote_call(cid uuid,sdp text) returns void language plpgsql security definer set search_path='' as $$begin update public.quote_calls set answer=sdp where id=cid and recipient=auth.uid() and answer is null and not ended and created_at>now()-interval '75 seconds';if not found then raise exception 'Call expired';end if;end$$;
create function public.end_quote_call(cid uuid) returns void language sql security definer set search_path='' as $$update public.quote_calls set ended=true,offer='',answer=null where id=cid and auth.uid() in (caller,recipient)$$;
revoke all on function public.start_quote_call(uuid,text,text),public.answer_quote_call(uuid,text),public.end_quote_call(uuid) from public,anon;
grant execute on function public.start_quote_call(uuid,text,text),public.answer_quote_call(uuid,text),public.end_quote_call(uuid) to authenticated;