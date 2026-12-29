-- Preserve historical parent selections. New saves must specify individual workspaces.
alter table public.core_module_eligibility drop constraint core_module_eligibility_modules_check,
 add constraint core_module_eligibility_modules_check check(modules <@ array['foundation','education','farm','logistics','transport','warehouse','procurement']::text[]);

create or replace function tcms_private.module_eligible(p_user uuid,p_module text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_module=any(array['foundation','education','farm','logistics','transport','warehouse','procurement']) and (
 tcms_private.is_top_management(p_user)
 or exists(select 1 from public.core_platform_roles where user_id=p_user and role_code='system_owner')
 or exists(select 1 from public.core_module_eligibility where user_id=p_user and (
 p_module=any(modules)
 or (p_module='logistics' and modules && array['transport','warehouse','procurement'])
 or (p_module in ('transport','warehouse','procurement') and 'logistics'=any(modules)))))
$$;

-- Keep existing approval, audit, version and session checks intact.
do $$
declare r record; src text;
begin
 for r in select * from (values
 ('public.core_module_assignments(uuid,text[],integer,integer)', $a$array['foundation','education','farm','logistics']$a$, $a$array['foundation','education','farm','transport','warehouse','procurement']$a$),
 ('public.core_get_my_context()', $a$array['foundation','education','farm','logistics']$a$, $a$array['foundation','education','farm','logistics','transport','warehouse','procurement']$a$),
 ('tcms_private.permissions(uuid)', $a$module_eligible(p_user,'logistics')$a$, $a$module_eligible(p_user,'transport')$a$),
 -- Existing Warehouse bridge uses the legacy logistics identifier.
 ('public.core_module_assignment_target(uuid,text)', 'module_eligible(p_user_id,p_module)', $a$module_eligible(p_user_id,case when p_module='logistics' then 'warehouse' else p_module end)$a$),
 ('public.core_module_session_context(text)', 'module_eligible(auth.uid(),p_module)', $a$module_eligible(auth.uid(),case when p_module='logistics' then 'warehouse' else p_module end)$a$)
 ) as changes(signature,old_text,new_text)
 loop
 src:=pg_get_functiondef(r.signature::regprocedure);
 if strpos(src,r.old_text)=0 then raise exception 'Unexpected definition: %',r.signature; end if;
 execute replace(src,r.old_text,r.new_text);
 end loop;
end $$;
