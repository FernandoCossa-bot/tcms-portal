begin;
create function public.core_education_session_context()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); claims jsonb:=auth.jwt(); sid uuid; context jsonb;
begin
 if actor is null or claims->>'iss' is distinct from 'https://yvrrfedbaugqfgrvnmar.supabase.co/auth/v1'
  or claims->>'role' is distinct from 'authenticated' or claims->>'session_id' is null or claims->>'exp' is null
  or (claims->>'exp')::numeric<=extract(epoch from now()) then
  raise exception 'Valid Portal session required' using errcode='42501';
 end if;
 sid:=(claims->>'session_id')::uuid;
 if not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=actor and (s.not_after is null or s.not_after>now())) then
  raise exception 'Portal session has ended' using errcode='42501';
 end if;
 context:=public.core_get_my_context();
 if context->>'user_id' is distinct from actor::text or (context->>'can_enter')::boolean is not true then
  raise exception 'Portal access denied' using errcode='42501';
 end if;
 return jsonb_build_object('user_id',actor,'can_enter',true,'session_id',sid);
end $$;
revoke all on function public.core_education_session_context() from public,anon;
grant execute on function public.core_education_session_context() to authenticated;
commit;
