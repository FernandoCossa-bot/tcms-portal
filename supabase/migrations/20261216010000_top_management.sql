begin;
-- Separate from platform roles and from the manager-owned operational grants.
alter table public.core_module_eligibility add column top_management boolean not null default false;

create function tcms_private.is_top_management(p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.core_module_eligibility e join public.core_profiles p using(user_id)
 where e.user_id=p_user and e.top_management and p.account_status='active')
$$;
revoke all on function tcms_private.is_top_management(uuid) from public,anon,authenticated;

create or replace function tcms_private.module_eligible(p_user uuid,p_module text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_module=any(array['foundation','education','farm','logistics']) and (
 tcms_private.is_top_management(p_user)
 or exists(select 1 from public.core_platform_roles where user_id=p_user and role_code='system_owner')
 or exists(select 1 from public.core_module_eligibility where user_id=p_user and p_module=any(modules)))
$$;

create function public.core_set_top_management(p_user_id uuid,p_enabled boolean,p_expected_version integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb; v integer; account text; prior boolean;
begin
 ctx:=public.core_get_my_context();
 if ctx->>'platform_role' is distinct from 'system_owner' or (ctx->>'can_enter')::boolean is not true
 or p_user_id=auth.uid() or p_enabled is null then raise exception 'Owner required' using errcode='42501'; end if;
 select account_status into account from public.core_profiles where user_id=p_user_id for update;
 if not found or (p_enabled and account is distinct from 'active') or exists(
 select 1 from public.core_platform_roles where user_id=p_user_id and role_code='system_owner')
 then raise exception 'Invalid target' using errcode='42501';end if;
 select version,top_management into v,prior from public.core_module_eligibility where user_id=p_user_id;
 if p_expected_version is distinct from coalesce(v,0) then raise exception 'Refresh first' using errcode='40001';end if;
 if coalesce(prior,false) is distinct from p_enabled then
   insert into public.core_module_eligibility(user_id,top_management) values(p_user_id,p_enabled)
   on conflict(user_id) do update set top_management=excluded.top_management,
    version=core_module_eligibility.version+1,updated_at=now();
   insert into public.core_audit_events(actor_id,action,target_id,details)
    values(auth.uid(),'top_management_changed',p_user_id,jsonb_build_object('enabled',p_enabled));
 end if;
 return jsonb_build_object('saved',true);
end $$;
revoke all on function public.core_set_top_management(uuid,boolean,integer) from public,anon;
grant execute on function public.core_set_top_management(uuid,boolean,integer) to authenticated;

-- Preserve deployed authorization checks. Abort on unexpected function versions.
do $migration$
declare r record; d text;
begin
 for r in select * from (values
 ('public.core_get_my_context()', $a$'module_eligibility',$a$, $a$'top_management',tcms_private.is_top_management(actor),'module_eligibility',$a$),
 ('public.core_module_assignments(uuid,text[],integer,integer)', $a$p.user_id,p.display_name,u.email,p.account_status,$a$, $a$p.user_id,p.display_name,u.email,p.account_status,coalesce(e.top_management,false) top_management,$a$),
 ('tcms_private.permissions(uuid)', 'return result;', $a$
 if tcms_private.is_top_management(p_user) then
   result:=result || '{"view":true,"view_all":true}'::jsonb;
 end if;
 return result;$a$),
 ('public.core_education_session_context()', $a$'session_id',sid$a$, $a$'session_id',sid,'top_management',tcms_private.is_top_management(actor)$a$),
 ('public.tcms3_context()', $a$'globalLocked',false$a$, $a$'globalLocked',false,'topManagement',tcms_private.is_top_management(u)$a$)
 ) as changes(signature,old_part,new_part)
 loop
 d:=pg_get_functiondef(r.signature::regprocedure);
 if position(r.old_part in d)=0 then raise exception 'Unexpected definition: %',r.signature;end if;
 execute replace(d,r.old_part,r.new_part);
 end loop;
end $migration$;
commit;
