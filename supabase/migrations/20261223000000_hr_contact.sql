alter table public.hr_employees
 add column phone text, add column work_location text,
 add column employment_status text check (employment_status in ('active','on_leave','inactive','ended')),
 add column proposed_email text, add column original_email text;

create or replace function tcms_private.core_hr_directory(p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not tcms_private.hr_allowed(auth.uid()) then raise exception 'HR access required' using errcode='42501'; end if;
 if p_offset is null or p_offset<0 or p_offset>100000 then raise exception 'Invalid page' using errcode='22023'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (
 select p.user_id,p.display_name,u.email,p.account_status,coalesce(e.department,'') department,coalesce(e.position,'') position,
 coalesce(e.version,0) version,e.phone,e.work_location,e.employment_status,
 case when lower(u.email)=e.original_email then e.proposed_email end proposed_email,
 (p.user_id=auth.uid() or exists(select 1 from public.core_platform_roles r where r.user_id=p.user_id) or exists(select 1 from public.core_hr_access h where h.user_id=p.user_id)) protected
 from public.core_profiles p join auth.users u on u.id=p.user_id left join public.hr_employees e on e.user_id=p.user_id
 order by p.created_at desc,p.user_id limit 21 offset p_offset) x);
end $$;

create function tcms_private.hr_edit_v2(p_user_id uuid,p_name text,p_department text,p_position text,p_version integer,p_email text,p_previous_email text,p_phone text,p_location text,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare addr text:=lower(trim(p_email)); current_addr text; result jsonb;
begin
 -- Reuse protected-account, locking, version and audit checks. Errors roll back all fields.
 result:=tcms_private.core_hr_update_employee(p_user_id,p_name,p_department,p_position,p_version);
 if result->>'saved' is distinct from 'true' then raise exception 'Update failed'; end if;
 select lower(email) into strict current_addr from auth.users where id=p_user_id for share;
 if current_addr is distinct from lower(p_previous_email) then raise exception 'Refresh' using errcode='40001'; end if;
 if addr is null or length(addr)>254 or addr !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
 or (nullif(trim(p_phone),'') is not null and (trim(p_phone) !~ '^[+]?[0-9 ()-]{5,30}$' or length(regexp_replace(p_phone,'[^0-9]','','g')) not between 5 and 15))
 or length(p_location)>120 or coalesce(p_status,'') not in ('','active','on_leave','inactive','ended')
 then raise exception 'Invalid fields' using errcode='22023'; end if;
 if addr<>current_addr and exists(select from auth.users where lower(email)=addr and id<>p_user_id) then raise exception 'Email unavailable' using errcode='23505'; end if;
 update public.hr_employees set phone=nullif(trim(p_phone),''),work_location=nullif(trim(p_location),''),
 employment_status=nullif(p_status,''),proposed_email=nullif(addr,current_addr),original_email=case when addr<>current_addr then current_addr end where user_id=p_user_id;
 return result || jsonb_build_object('pending',addr<>current_addr);
end $$;

create function public.core_hr_edit_v2(p_user_id uuid,p_name text,p_department text,p_position text,p_version integer,p_email text,p_previous_email text,p_phone text,p_location text,p_status text)
returns jsonb language sql security invoker set search_path='' as $$
 select tcms_private.hr_edit_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
$$;

create function public.core_my_hr_email() returns text language sql security definer set search_path='' as $$
 select e.proposed_email from public.hr_employees e join auth.users u on u.id=e.user_id join public.core_profiles p on p.user_id=e.user_id
 where e.user_id=auth.uid() and e.original_email=lower(u.email) and p.account_status='active' and not p.must_change_password
 and not exists(select from public.core_platform_roles where user_id=e.user_id) and not exists(select from public.core_hr_access where user_id=e.user_id)
$$;
revoke all on function tcms_private.hr_edit_v2,public.core_hr_edit_v2,public.core_my_hr_email from public,anon;
grant execute on function tcms_private.hr_edit_v2,public.core_hr_edit_v2,public.core_my_hr_email to authenticated;
create function tcms_private.clear_hr_email() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.hr_employees set proposed_email=null,original_email=null,version=version+1 where user_id=new.id and proposed_email is not null;
 return new;
end $$;
revoke all on function tcms_private.clear_hr_email from public,anon,authenticated;
create trigger hr_email_completed after update of email on auth.users for each row when (old.email is distinct from new.email) execute function tcms_private.clear_hr_email();
