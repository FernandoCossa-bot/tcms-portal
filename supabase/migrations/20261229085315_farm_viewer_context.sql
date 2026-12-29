CREATE OR REPLACE FUNCTION public.tcms3_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c jsonb; u uuid:=auth.uid();
begin
 if not exists(select 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=u and (not_after is null or not_after>now())) then return null; end if;
 c:=public.core_get_my_context();
 if c->>'user_id' is distinct from u::text or (c->>'can_enter')::boolean is not true or (c->>'must_change_password')::boolean is true or tcms_private.module_eligible(u,'farm') is not true then
 return jsonb_build_object('error',case when (c->>'must_change_password')::boolean then 'PASSWORD_CHANGE_REQUIRED' else 'ACCOUNT_DISABLED' end);
 end if;
 return jsonb_build_object('userId',u,'active',true,'passwordChangeRequired',false,'globalLocked',false,'topManagement',tcms_private.is_top_management(u),
 'farmReadOnly',coalesce(c->>'platform_role'='system_owner',false) or tcms_private.is_top_management(u));
end $function$
;
