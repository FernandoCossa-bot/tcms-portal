-- The live eligibility list is the inbox. Removing an assignment removes it from this list.
create function public.farm_assignment_inbox() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('user_id',p.user_id,'name',p.display_name,'email',u.email)
 order by e.updated_at desc),'[]'::jsonb)
 from public.core_module_eligibility e join public.core_profiles p using(user_id) join auth.users u on u.id=e.user_id
 where 'farm'=any(e.modules) and p.account_status='active' and u.deleted_at is null
$$;
revoke all on function public.farm_assignment_inbox() from public,anon,authenticated;
grant execute on function public.farm_assignment_inbox() to service_role;

create function public.my_farm_assignment() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.core_module_eligibility e where e.user_id=auth.uid() and 'farm'=any(e.modules))
$$;
revoke all on function public.my_farm_assignment() from public,anon;
grant execute on function public.my_farm_assignment() to authenticated;
