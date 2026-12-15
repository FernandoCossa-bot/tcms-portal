begin;
create or replace function public.core_module_assignment_target(p_user_id uuid,p_module text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb; result jsonb;
begin
 ctx:=public.core_get_my_context();
 if ctx->>'platform_role' is distinct from 'system_owner' or (ctx->>'can_enter')::boolean is not true then
  raise exception 'System Owner required' using errcode='42501';end if;
 if p_module is null or p_module<>all(array['foundation','education','farm','logistics']) then
  raise exception 'Module is not connected' using errcode='22023';end if;
 if not tcms_private.module_eligible(p_user_id,p_module) then
  raise exception 'Module not assigned' using errcode='42501';end if;
 select jsonb_build_object('user_id',p.user_id,'display_name',p.display_name,'email',u.email)
 into result from public.core_profiles p join auth.users u on u.id=p.user_id
 where p.user_id=p_user_id and p.account_status='active';
 if result is null then raise exception 'Active account required' using errcode='42501';end if;
 return result;
end $$;
revoke all on function public.core_module_assignment_target(uuid,text) from public,anon;
grant execute on function public.core_module_assignment_target(uuid,text) to authenticated;
commit;
