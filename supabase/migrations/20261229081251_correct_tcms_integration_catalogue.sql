-- Integration readiness only. No membership, eligibility or role changes.
set local lock_timeout = '3s';
alter table public.core_modules drop constraint core_modules_integration_status_check;
update public.core_modules set integration_status=case when code='farm' then 'partial' else 'connected' end,
description=case code
 when 'foundation' then 'Activities, records and shared information.'
 when 'education' then 'Learning, sessions and attendance.'
 when 'farm' then 'Protected Farm entry connected. Full dashboard pending.'
 when 'logistics' then 'Transportation, warehouse and procurement.' end
where code in ('foundation','education','farm','logistics');
alter table public.core_modules add constraint core_modules_integration_status_check
 check (integration_status in ('pending','partial','connected'));
comment on column public.core_modules.integration_status is 'Connection scope only. Never grants user access. Partial indicates a staged integration.';
