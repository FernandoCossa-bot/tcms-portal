begin;
create table public.core_module_eligibility (
 user_id uuid primary key references public.core_profiles(user_id),
 modules text[] not null default '{}',
 version integer not null default 1,
 source text not null default 'owner',
 updated_at timestamptz not null default now(),
 check(modules <@ array['foundation','education','farm','logistics']::text[])
);
alter table public.core_module_eligibility enable row level security;
revoke all on public.core_module_eligibility from public,anon,authenticated;
-- Preserve only locally verified transport approval. External approvals are
-- reconciled separately from each module database; no blanket eligibility.
insert into public.core_module_eligibility(user_id,modules,source)
 select p.user_id,case when exists(select 1 from public.core_module_access a where a.user_id=p.user_id and (a.role_code<>'none' or a.overrides->>'view'='allow')) then array['logistics'] else '{}'::text[] end,'verified-existing'
 from public.core_profiles p;

create function tcms_private.module_eligible(p_user uuid,p_module text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_module=any(array['foundation','education','farm','logistics']) and (
 exists(select 1 from public.core_platform_roles where user_id=p_user and role_code='system_owner')
 or exists(select 1 from public.core_module_eligibility where user_id=p_user and p_module=any(modules)))
$$;
revoke all on function tcms_private.module_eligible(uuid,text) from public,anon,authenticated;

create function public.core_module_assignments(p_user_id uuid default null,p_modules text[] default null,p_expected_version integer default null,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb; current_version integer; old_modules text[]; result jsonb;
begin
 ctx:=public.core_get_my_context();
 if ctx->>'platform_role' is distinct from 'system_owner' or (ctx->>'can_enter')::boolean is not true then
 raise exception 'System Owner required' using errcode='42501'; end if;
 if p_user_id is not null then
  if p_modules is null or not(p_modules <@ array['foundation','education','farm','logistics']::text[]) or array_position(p_modules,null) is not null then raise exception 'Invalid modules' using errcode='22023'; end if;
  perform 1 from public.core_profiles where user_id=p_user_id for update;
  if not found then raise exception 'Account not found' using errcode='P0002'; end if;
  if exists(select 1 from public.core_platform_roles where user_id=p_user_id and role_code='system_owner') then raise exception 'Protected account' using errcode='42501'; end if;
  select version,modules into current_version,old_modules from public.core_module_eligibility where user_id=p_user_id;
  if p_expected_version is distinct from coalesce(current_version,0) then raise exception 'Assignments changed. Refresh first.' using errcode='40001'; end if;
  insert into public.core_module_eligibility(user_id,modules,version) values(p_user_id,array(select distinct unnest(p_modules)),1)
   on conflict(user_id) do update set modules=excluded.modules,version=core_module_eligibility.version+1,source='owner',updated_at=now();
  insert into public.core_audit_events(actor_id,action,target_id,details) values(auth.uid(),'module_eligibility_changed',p_user_id,jsonb_build_object('previous',coalesce(old_modules,'{}'),'assigned',p_modules));
  return jsonb_build_object('saved',true);
 end if;
 if p_offset<0 then raise exception 'Invalid page' using errcode='22023'; end if;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (
 select p.user_id,p.display_name,u.email,p.account_status,coalesce(e.modules,'{}') modules,coalesce(e.version,0) version,coalesce(e.source,'new') source,
 exists(select 1 from public.core_platform_roles r where r.user_id=p.user_id and r.role_code='system_owner') protected
 from public.core_profiles p join auth.users u on u.id=p.user_id left join public.core_module_eligibility e on e.user_id=p.user_id
 order by p.created_at,p.user_id limit 21 offset p_offset) x;
 return result;
end $$;
revoke all on function public.core_module_assignments(uuid,text[],integer,integer) from public,anon;
grant execute on function public.core_module_assignments(uuid,text[],integer,integer) to authenticated;

create function public.core_module_session_context(p_module text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ctx jsonb;
begin
 ctx:=public.core_get_my_context();
 if (ctx->>'can_enter')::boolean is not true or not tcms_private.module_eligible(auth.uid(),p_module) then raise exception 'Module not assigned by the Portal' using errcode='42501'; end if;
 return ctx;
end $$;
revoke all on function public.core_module_session_context(text) from public,anon;
grant execute on function public.core_module_session_context(text) to authenticated;

commit;
