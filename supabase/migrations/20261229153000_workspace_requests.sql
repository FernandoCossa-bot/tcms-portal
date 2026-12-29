-- A Portal assignment creates work for a reviewer, never a role.
create table tcms_private.workspace_requests(
 user_id uuid references public.core_profiles(user_id) on delete cascade,
 workspace text check(workspace in ('transport','procurement')),
 request_id uuid not null default gen_random_uuid(),
 state text not null default 'pending' check(state in ('pending','approved','rejected','revoked')),
 submitted_at timestamptz not null default now(),
 primary key(user_id,workspace)
);
alter table tcms_private.workspace_requests enable row level security;
revoke all on tcms_private.workspace_requests from public,anon,authenticated;

create function tcms_private.queue_workspaces() returns trigger language plpgsql security definer set search_path='' as $$
declare w text;
begin
 foreach w in array array['transport','procurement'] loop
  if w=any(new.modules) then
   insert into tcms_private.workspace_requests(user_id,workspace,state)
    values(new.user_id,w,case when w='transport' and exists(select 1 from public.core_module_access a
     where a.user_id=new.user_id and (a.role_code<>'none' or a.overrides->>'view'='allow')) then 'approved' else 'pending' end)
    on conflict do nothing;
  elsif not ('logistics'=any(new.modules)) then
   delete from tcms_private.workspace_requests where user_id=new.user_id and workspace=w;
  end if;
 end loop;
 return new;
end $$;
revoke all on function tcms_private.queue_workspaces() from public,anon,authenticated;
create trigger workspace_assign after insert or update of modules on public.core_module_eligibility
 for each row execute function tcms_private.queue_workspaces();
-- Only explicit submodule assignments, never infer a request from historical parent eligibility.
insert into tcms_private.workspace_requests(user_id,workspace,state)
 select e.user_id,w,case when w='transport' and (a.role_code<>'none' or a.overrides->>'view'='allow') then 'approved' else 'pending' end
 from public.core_module_eligibility e cross join unnest(e.modules) w
 left join public.core_module_access a on a.user_id=e.user_id
 where w in ('transport','procurement') on conflict do nothing;

create function tcms_private.transport_reviewed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update tcms_private.workspace_requests set state=case
 when new.role_code<>'none' or new.overrides->>'view'='allow' then 'approved'
 when state='approved' then 'revoked' else 'rejected' end
 where user_id=new.user_id and workspace='transport';
 return new;
end $$;
revoke all on function tcms_private.transport_reviewed() from public,anon,authenticated;
create trigger transport_review after insert or update of role_code,overrides on public.core_module_access
 for each row execute function tcms_private.transport_reviewed();

-- Reuse the existing authenticated Transport admin directory and its decision checks.
do $$
declare src text:=pg_get_functiondef('tcms_private.dispatch(text,jsonb)'::regprocedure);
begin
 if strpos(src,'as effective'||chr(13))=0 and strpos(src,'as effective'||chr(10))=0 then raise exception 'Review directory definition'; end if;
 if strpos(src,'order by p.created_at,p.user_id limit 21 offset offset_n')=0 then raise exception 'Review directory ordering'; end if;
 src:=replace(src,'tcms_private.permissions(p.user_id) as effective', $s$tcms_private.permissions(p.user_id) as effective,
 (select q.state from tcms_private.workspace_requests q where q.user_id=p.user_id and workspace='transport') as transport_request$s$);
 if strpos(src,'as transport_request')=0 then raise exception 'Review directory columns';end if;
 execute replace(src,'order by p.created_at,p.user_id limit 21 offset offset_n',
 $s$order by exists(select 1 from tcms_private.workspace_requests q where q.user_id=p.user_id and workspace='transport' and state='pending') desc,p.created_at,p.user_id limit 21 offset offset_n$s$);
end $$;

create function public.workspace_status(p_target uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ctx jsonb:=public.core_get_my_context();
begin
 if (ctx->>'can_enter')::boolean is not true or (auth.uid() is distinct from p_target and ctx->>'platform_role' is distinct from 'system_owner') then
 raise exception 'Access denied' using errcode='42501';end if;
 return (select coalesce(jsonb_object_agg(workspace,state),'{}') from tcms_private.workspace_requests where user_id=p_target);
end $$;
revoke all on function public.workspace_status(uuid) from public,anon;
grant execute on function public.workspace_status(uuid) to authenticated;

-- The Portal Edge Function checks the live Procurement administrator before reading this inbox.
create function public.procurement_inbox(p_request uuid default null,p_state text default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_request is not null then
  if p_state is null or p_state not in ('approved','rejected','revoked') then raise exception 'Invalid state'; end if;
  update tcms_private.workspace_requests set state=p_state where workspace='procurement' and request_id=p_request and state='pending';
  return to_jsonb(found);
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('user_id',q.user_id,'id',q.request_id,'name',p.display_name,'email',u.email) order by q.submitted_at),'[]')
 from tcms_private.workspace_requests q join public.core_profiles p using(user_id) join auth.users u on u.id=p.user_id
 where q.workspace='procurement' and q.state='pending' and p.account_status='active');
end $$;
revoke all on function public.procurement_inbox(uuid,text) from public,anon,authenticated;
grant execute on function public.procurement_inbox(uuid,text) to service_role;
