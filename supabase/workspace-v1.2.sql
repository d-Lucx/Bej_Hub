-- Run after schema.sql and cloud.sql, before deploying v1.2. Safe to rerun.
alter table public.studio_records drop constraint if exists studio_records_bucket_check;
alter table public.studio_records add constraint studio_records_bucket_check check(bucket in ('queue','status','reviews','settings'));

create or replace function public.studio_history(p_search text default '',p_status text default '',p_page integer default 1,p_size integer default 10)
returns jsonb language plpgsql security invoker set search_path=public as $$
declare n bigint; pages integer; page integer; size integer; items jsonb;
begin
  size:=greatest(5,least(p_size,50));
  select count(*) into n from public.missions m where (p_status='' or m.status=p_status)
    and (p_search='' or position(lower(p_search) in lower(concat(m.id::text,' ',m.prompt,' ',m.snapshot->'draft'->>'title',' ',m.snapshot->'draft'->>'body')))>0);
  pages:=greatest(1,ceil(n::numeric/size)::integer); page:=greatest(1,least(p_page,pages));
  select coalesce(jsonb_agg(x.snapshot order by x.created_at desc,x.id desc),'[]'::jsonb) into items from (
    select m.snapshot,m.created_at,m.id from public.missions m where (p_status='' or m.status=p_status)
    and (p_search='' or position(lower(p_search) in lower(concat(m.id::text,' ',m.prompt,' ',m.snapshot->'draft'->>'title',' ',m.snapshot->'draft'->>'body')))>0)
    order by m.created_at desc,m.id desc limit size offset (page-1)*size
  ) x;
  return jsonb_build_object('items',items,'total',n,'pages',pages,'page',page,'pageSize',size);
end; $$;

create or replace function public.studio_dashboard()
returns jsonb language sql security invoker set search_path=public as $$
  select jsonb_build_object(
    'missions',coalesce((select jsonb_agg(x.snapshot) from (
      select m.snapshot from public.missions m where m.id in (select id from public.missions order by created_at desc limit 10)
      or m.status in ('WAITING_APPROVAL','WAITING_CLARIFICATION','RUNNING','DELIVERING')
    ) x),'[]'::jsonb),
    'queue',coalesce((select jsonb_agg(document order by document->>'created_at') from public.studio_records where bucket='queue' and document->>'status' in ('QUEUED','RUNNING')),'[]'::jsonb),
    'tokens',coalesce((select sum(tokens_used) from public.missions),0),
    'total',(select count(*) from public.missions)
  );
$$;

create or replace function public.claim_studio_recovery(p_id uuid,p_expected jsonb)
returns boolean language plpgsql security invoker set search_path=public as $$
declare n integer;
begin
  update public.missions set status='RUNNING',snapshot=jsonb_set(snapshot,'{status}','"RUNNING"'::jsonb)||jsonb_build_object('recovery_claimed_at',now())
  where id=p_id and snapshot=p_expected and status in ('RUNNING','DELIVERING')
  and coalesce((snapshot->'events'->-1->>'timestamp')::timestamptz,created_at)<now()-interval '15 minutes';
  get diagnostics n=row_count; return n=1;
end; $$;

create index if not exists studio_missions_created on public.missions(created_at desc,id desc);
create index if not exists studio_missions_status on public.missions(status);
revoke all on function public.studio_history(text,text,integer,integer) from public,anon,authenticated;
revoke all on function public.studio_dashboard() from public,anon,authenticated;
revoke all on function public.claim_studio_recovery(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.studio_history(text,text,integer,integer) to service_role;
grant execute on function public.studio_dashboard() to service_role;
grant execute on function public.claim_studio_recovery(uuid,jsonb) to service_role;
