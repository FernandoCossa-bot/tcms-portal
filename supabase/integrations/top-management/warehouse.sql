-- Stock and movement lists only. All other operations retain local checks.
create function public.warehouse_management_read(p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Server required' using errcode='42501';end if;
 if p_action='stock' then
  select coalesce(jsonb_agg(to_jsonb(t)),'[]') into result from
   (select i.id,i.name,coalesce(sum(case when m.movement_type='IN' then m.quantity::bigint else -m.quantity::bigint end),0) as current_stock from public.items i left join public.stock_movements m on m.item_id=i.id group by i.id,i.name order by i.id)t;
  return result;
 elsif p_action='movements' then
  select coalesce(jsonb_agg(to_jsonb(t)),'[]') into result from
   (select m.*,i.name as item_name from public.stock_movements m join public.items i on i.id=m.item_id order by m.movement_date desc,m.id desc limit 500)t;
  return result;
 end if;

 raise exception 'Read only' using errcode='42501';
end $$;
revoke all on function public.warehouse_management_read(text) from public,anon,authenticated;
grant execute on function public.warehouse_management_read(text) to service_role;
