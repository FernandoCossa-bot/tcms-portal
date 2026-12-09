begin;
-- Extend existing functions in place; do not expose a legacy bypass function.
do $$ declare definition text; begin
 definition:=pg_get_functiondef('public.core_get_my_context()'::regprocedure);
 if position('''has_hr_access''' in definition)=0 then raise exception 'Unexpected context definition'; end if;
 definition:=replace(definition,'''has_hr_access'',','''module_eligibility'',(select coalesce(jsonb_object_agg(m,tcms_private.module_eligible(actor,m)),''{}''::jsonb) from unnest(array[''foundation'',''education'',''farm'',''logistics'']) m),''has_hr_access'',');
 execute definition;
 definition:=pg_get_functiondef('public.core_education_session_context()'::regprocedure);
 if position('context:=public.core_get_my_context();' in definition)=0 then raise exception 'Unexpected Education context'; end if;
 execute replace(definition,'context:=public.core_get_my_context();','context:=public.core_module_session_context(''education'');');
 definition:=pg_get_functiondef('tcms_private.permissions(uuid)'::regprocedure);
 if position('begin' in definition)=0 then raise exception 'Unexpected transport permissions'; end if;
 execute replace(definition,'begin',E'begin\n if not tcms_private.module_eligible(p_user,''logistics'') then return ''{"view":false,"create_request":false,"edit_request":false,"approve_request":false,"manage_fleet":false,"view_all":false}''::jsonb; end if;');
end $$;
commit;
