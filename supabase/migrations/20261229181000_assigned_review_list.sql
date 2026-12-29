-- The live eligibility list is the inbox. Removing an assignment removes it from this list.
create function public.assigned_review_list(p_code text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('user_id',p.user_id,'name',p.display_name,'email',u.email)
 order by e.updated_at desc),'[]'::jsonb)
 from public.core_module_eligibility e join public.core_profiles p using(user_id) join auth.users u on u.id=e.user_id
 where p_code in ('foundation','education','warehouse') and p_code=any(e.modules) and p.account_status='active' and u.deleted_at is null
$$;
revoke all on function public.assigned_review_list(text) from public,anon,authenticated;
grant execute on function public.assigned_review_list(text) to service_role;

