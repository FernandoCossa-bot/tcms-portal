-- Apply in the TCMS portal database. Only the caller's own profile is returned.
begin;
create or replace function public.core_my_module_header()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with me as (select public.core_get_my_context() as ctx)
  select jsonb_build_object(
    'id', auth.uid(),
    'display_name', me.ctx->>'display_name',
    'position', nullif(btrim(e.position),''),
    'portal_role', case me.ctx->>'platform_role'
      when 'system_owner' then 'System Owner'
      when 'restricted_admin' then 'Restricted Administrator'
      else case when (me.ctx->>'top_management')::boolean then 'Top Management'
                when (me.ctx->>'has_hr_access')::boolean then 'Human Resources'
                else 'Member' end end
  )
  from me left join public.hr_employees e on e.user_id = auth.uid()
  where (me.ctx->>'can_enter')::boolean and me.ctx->>'user_id' = auth.uid()::text;
$$;
revoke all on function public.core_my_module_header() from public, anon;
grant execute on function public.core_my_module_header() to authenticated;
commit;
