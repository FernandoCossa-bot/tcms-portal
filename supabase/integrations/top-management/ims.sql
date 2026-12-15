begin;
-- Scope the existing staff read guard to a transaction-local, server-only reader.
do $migration$
declare d text;anchor text:='then exists(select 1 from public.ims_user_roles where user_id=auth.uid() and active)';
begin
 d:=pg_get_functiondef('public.is_approved_staff()'::regprocedure);
 if position(anchor in d)=0 then raise exception 'Check IMS guard version';end if;
 execute replace(d,anchor,anchor||$sql$ or coalesce(current_setting('request.tcms.management_reader',true)='true',false)$sql$);
end $migration$;
create function public.ims_management_read(p_portal_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; permissions jsonb:='["access","list","attendance","files","departments","locations","projects","dashboard","file_download_check"]';
begin
 if auth.role() is distinct from 'service_role' or p_portal_id is null or (permissions ? p_action) is not true then
 raise exception 'Read access required' using errcode='42501';end if;
 perform set_config('request.tcms.portal','true',true);
 perform set_config('request.tcms.management_reader','true',true);
 perform set_config('request.jwt.claim.sub',p_portal_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',p_portal_id,'role','authenticated')::text,true);
 case p_action
 when 'access' then return jsonb_build_object('allowed',true,'status','approved','role_code','viewer','role','field_officer',
 'is_admin',false,'operations',permissions,'user_id',p_portal_id,'local_id',p_portal_id);
 when 'list' then select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from public.get_training_sessions() t;
 when 'attendance' then select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from public.get_session_attendance(nullif(p_payload->>'id','')::bigint) t;
 when 'files' then select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from public.get_session_files(nullif(p_payload->>'id','')::bigint) t;
 when 'departments' then select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from public.get_departments() t;
 when 'locations' then select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from public.get_locations() t;
 when 'projects' then select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into result from public.get_projects() t;
 when 'dashboard' then select to_jsonb(public.get_dashboard(nullif(p_payload->>'from','')::date,nullif(p_payload->>'to','')::date,nullif(p_payload->>'department_id','')::bigint)) into result;
 when 'file_download_check' then
 select jsonb_build_object('path',f.storage_path,'name',f.file_name) into result from public.session_files f join public.training_sessions s on s.id=f.training_session_id where f.id=(p_payload->>'id')::bigint and f.archived_at is null and s.archived_at is null;
 if result is null then raise exception 'File unavailable'; end if;

 else raise exception 'Read only' using errcode='42501';
 end case;
 return result;
end $$;
revoke all on function public.ims_management_read(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.ims_management_read(uuid,text,jsonb) to service_role;
commit;
