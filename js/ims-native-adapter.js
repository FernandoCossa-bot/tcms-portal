// Owner application compatibility layer. All operations retain server authorization.
export function createIMSAdapter(request, auth, identity) {
 let access=null, queue=[], files=new Map();
 const routes={get_training_sessions:'list',get_departments:'departments',get_locations:'locations',get_projects:'projects',get_staff_names:'staff_names',get_dashboard:'dashboard',get_audit_log:'audit',get_session_attendance:'attendance',get_session_files:'files',add_training_session:'activity_create',update_training_session:'activity_edit',add_attendance_record:'attendance_create',update_attendance_record:'attendance_edit',submit_activity:'submit',verify_activity:'verify',approve_activity:'approve',return_activity:'return',reopen_activity:'reopen',archive_training_session:'activity_archive',restore_training_session:'activity_restore',archive_attendance_record:'attendance_archive',restore_attendance_record:'attendance_restore',archive_session_file:'file_archive',restore_session_file:'file_restore',get_archived_sessions:'archived_activities',get_archived_attendance:'archived_attendance',get_archived_files:'archived_files',save_project:'project_save',save_department:'department_save',save_location:'location_save'};
 const result=async fn=>{try{return {data:await fn(),error:null};}catch(e){return {data:null,error:{message:e.message}};}};
 async function rpc(name,args={}) {return result(async()=>{
  if(name==='get_my_profile') {access=await request('access');return [{id:access.local_id,display_name:identity.display_name||identity.email,approved:access.allowed,access_level:access.role_code,is_admin:access.is_admin,operations:access.operations}];}
  if(name==='get_access_admin') {
   queue=await request('access_queue');return queue.map(r=>({id:r.user_id,display_name:r.requester_label,email:'',created_at:r.requested_at,access_level:r.active?r.role_code:null,is_me:r.user_id===identity.id,is_portal_owner:r.user_id==='d053b3a4-72fb-484e-8a76-20a911f5875e',last_changed_at:r.decided_at,last_changed_by:queue.find(q=>q.user_id===r.decided_by)?.requester_label||r.decided_by}));
  }
  if(name==='get_access_history') return (await request('access_history')).map(r=>({...r,target:queue.find(q=>q.user_id===r.target_id)?.requester_label||r.target_id,actor:queue.find(q=>q.user_id===r.actor_id)?.requester_label||r.actor_id,old_level:r.old_role,new_level:r.new_role}));
  if(name==='set_access_level') {
   const row=queue.find(r=>r.user_id===args.p_id);if(!row)throw Error('Refresh access requests first.');
   if(args.p_department_id)throw Error('Department changes are not supported by Portal access approval.');
   return request('access_decide',{user_id:row.user_id,version:row.version,status:args.p_level?'approved':row.status==='pending'?'rejected':'revoked',role_code:args.p_level,reason:args.p_reason});
  }
  const action=routes[name];if(!action)throw Error('Operation unavailable through the Portal.');
  if(action==='staff_names'&&access&&!access.operations?.includes(action))return [];
  const payload=Object.fromEntries(Object.entries(args).map(([k,v])=>[k.replace(/^p_/,''),v]));
  if(name.includes('training_session')&&/^(add|update)_/.test(name)){payload.name=payload.session_name;payload.date=payload.session_date;delete payload.session_name;delete payload.session_date;}
  if(action==='attendance'||action==='files')payload.id=payload.training_session_id;
  if(action==='attendance_create'||action==='attendance_edit'){payload.session_id=payload.training_session_id;payload.name=payload.participant_name;payload.status=payload.attendance_status;}
  let data=await request(action,payload);
  if(action==='files'||action==='archived_files')for(const f of data||[])files.set(f.storage_path,f.id);
  if(action==='audit')data=(data||[]).filter(r=>(!payload.table_name||r.table_name===payload.table_name)&&(!payload.from||r.at>=payload.from)&&(!payload.to||r.at.slice(0,10)<=payload.to)).slice(0,payload.limit||200);
  return data;
 });}
 async function signed(path){const id=files.get(path);if(!id)throw Error('Reload files before downloading.');const data=await request('file_download',{id});if(new URL(data.url).origin!=='https://dstzkaygqvxhzmefirdr.supabase.co')throw Error('Invalid file address.');return {signedUrl:data.url,path};}
 return {rpc,auth,storage:{from(bucket){if(bucket!=='session-files')throw Error('Unknown file store.');return {createSignedUrl:path=>result(()=>signed(path)),createSignedUrls:paths=>result(()=>Promise.all(paths.map(signed)))};}},
  upload:async(id,blob,name,mime,caption)=>result(async()=>{if(!blob.size||blob.size>10485760)throw Error('Choose a file between 1 byte and 10 MB.');const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return request('file_upload',{id,name,mime,caption,base64:btoa(binary)});})};
}
