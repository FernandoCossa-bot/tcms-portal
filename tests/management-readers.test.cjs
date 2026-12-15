const {PGlite}=require('../../education-integration/integration/test-runtime/node_modules/@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
 create function auth.role() returns text language sql as $$select 'service_role'::text$$;
 create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 create table public.ims_user_roles(user_id uuid,active boolean);
 create table public.items(id int,name text);
 create table public.stock_movements(item_id int,quantity integer,movement_type text,id int,movement_date date);
 insert into items values(1,'Sample');
 insert into stock_movements values(1,3,'IN',1,current_date);
 create function public.get_training_sessions() returns table(id int,name text) language plpgsql as $f$begin
 if not public.is_approved_staff() then raise exception 'Denied'; end if;
 return query select 42,'Sample'::text; end $f$;`);

 await db.exec('create function public.is_approved_staff() returns boolean language sql stable as $$select case when true then exists(select 1 from public.ims_user_roles where user_id=auth.uid() and active) else false end$$;');
 for(const name of ['ims','warehouse'])await db.exec(fs.readFileSync('supabase/integrations/top-management/'+name+'.sql','utf8'));
 const call=async (action)=> (await db.query("select ims_management_read('00000000-0000-4000-8000-000000000102',$1,'{}') d",[action])).rows[0].d;
 await db.exec('set role authenticated');
 await assert.rejects(call('list'));
 await assert.rejects(db.query("select warehouse_management_read('stock')"));
 await db.exec('reset role;set role service_role');
 assert.equal((await call('access')).is_admin,false);
 assert.equal((await call('list'))[0].id,42);
 for(const op of ['edit','archive','approve','access_decide','file_register'])await assert.rejects(call(op));
 assert.equal((await db.query("select warehouse_management_read('stock') d")).rows[0].d[0].current_stock,3);
 await assert.rejects(db.query("select warehouse_management_read('add_item')"));
 console.log('PASS isolated viewer functions, denied direct access and denied writes');
 }finally{await db.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
