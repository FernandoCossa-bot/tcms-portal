// Database functions enforce every permission; these controls are only presentation.
export const permissionLabels = {
  view: "Open transport and view vehicles",
  create_request: "Create transport requests",
  edit_request: "Edit permitted requests",
  approve_request: "Approve and complete requests",
  manage_fleet: "Add and edit vehicles",
  view_all: "View all users' requests (otherwise own requests only)",
};
export function node(tag, text) {
  const n = document.createElement(tag);
  if (text && typeof text === 'object' && text.key) setMessage(n,text.key,text.values,text.labels);
  else if (text !== undefined) n.textContent = text;
  return n;
}
// Explicit message parameters keep user content separate from interface translations.
export function setMessage(element,key,values={},labels=[]) {
  const output=key.replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??''));
  element.textContent=output;element.tcmsMessage={key,values,labels,output};
  element.setAttribute('data-i18n-message','');globalThis.TCMSI18n?.renderMessage(element);
}
export function rawNode(tag,text){const n=node(tag,text);n.setAttribute('data-user-content','');return n;}
export function uiText(key,values={},labels=[]){return globalThis.TCMSI18n?.t(key,values,labels)||key.replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??''));}
export async function api(client, action, payload = {}) {
  const { data, error } = await client.rpc("tcms_api", { p_action: action, p_payload: payload });
  if (error) throw error;
  return data;
}
export function errorText(error) {
  if (error?.code === "42501") return "Access denied. Your permissions may have changed. Select Check access.";
  if (error?.code === "40001") return "Someone changed this record. Refresh and review it before saving again.";
  if (error?.code === "23505") return "That registration number already exists.";
  if (error?.code === "22023") return error.message || "Check the entered values.";
  if (error?.code === "23514" || error?.code === "23502") return "Complete all required fields and check the permitted values.";
  return "The operation could not be confirmed. Refresh before trying again.";
}
export function field(form, name, labelText, options = {}) {
  const label = node("label", labelText);
  const input = node(options.choices ? "select" : "input");
  input.name = name;
  input.id = `${form.id}-${name}`;
  label.htmlFor = input.id;
  if (options.choices) for (const [value, text, literal] of options.choices) {
    const opt = literal ? rawNode("option", text) : node("option", text); opt.value = value; input.append(opt);
  } else input.type = options.type || "text";
  for (const key of ["required", "min", "max", "minLength", "maxLength", "step"]) {
    if (options[key] !== undefined) input[key] = options[key];
  }
  if (options.value !== undefined) input.value = options.value;
  form.append(label, input);
  return input;
}
let epoch = 0;
let root;
export function renderPortal(target, permissions, context, catalog = [], imsAccess = false, inventoryAccess = false, educationAccess = false, farmState = null, checks = {}) {
  for (const item of catalog) {
    const isIMS = item.code === 'foundation';
    const farmCard = item.code === 'farm' ? farmState : null;
    const eligible=context.module_eligibility?.[item.code]!==false;
    const connected=item.integration_status!=='pending';
    const available = eligible && connected && (farmCard ? farmCard.allowed === true : isIMS ? imsAccess === true : item.code === 'education' ? educationAccess === true : item.code === 'logistics');
    const card = node(available && !farmCard ? 'a' : 'article');
    card.className = 'module-card ' + (available ? 'transport' : 'module-unavailable');
    if (farmCard && available) {
      const open=node('button',farmCard.request?'Request Farm access':'Open module →');
      open.className='farm-open';
      farmCard.bind(open);card.append(open);
    } else if (available) card.href = isIMS ? './ims.html' : item.code === 'education' ? './education.html' : './logistics.html';
    else card.setAttribute('aria-disabled', 'true');
    const top = node('div'); top.className = 'module-card-top';
    const icon = node('span', {foundation:'◈',education:'▤',farm:'❧',logistics:'↗'}[item.code]);
    icon.className = 'module-icon icon-' + item.code; icon.setAttribute('aria-hidden', 'true');
    top.append(icon);
    if (!farmCard || !available) top.append(node('span', available ? 'Open module →' : 'Unavailable'));
    const footer = node('div'); footer.className = 'module-card-footer';
    const label=!connected?'Integration pending':!eligible?'Access not assigned':farmCard?farmCard.label:
      available?(isIMS?'IMS available':item.code==='logistics'?'Choose a workspace':'Access available'):
      checks[item.code]||'Access not assigned';
    footer.append(node('span',label));
    if(item.integration_status==='partial')footer.append(node('span','Limited integration'));
    card.append(top, node('h3',item.name), node('p',({foundation:'Activities, records and shared information.',education:'Learning, sessions and attendance.',farm:'Production, resources and field operations.',logistics:'Transportation, warehouse and procurement.'})[item.code] || item.description),footer); target.append(card);
  }
  if (context.has_hr_access === true || context.platform_role === 'system_owner') {
    const heading=node('h2','MANAGEMENT');heading.className='management-heading';target.append(heading);
  }
  if (context.has_hr_access === true) {
    const card=node('a');card.className='module-card hr';card.href='./hr.html';
    card.append(node('h3','Human Resources'),node('p','Create staff accounts and maintain employee details.'));
    target.append(card);
  }
  if (context.platform_role === 'system_owner') {
    const card = node('a'); card.className='module-card administration'; card.href='./users.html';
    card.append(node('h3','System Administration'),node('p','Manage people, permissions and platform access.'));
    target.append(card);
  }
}
export function clearModules() {
  epoch++;
  root?.replaceChildren();
  root?.previousElementSibling?.classList.contains("assignment-check")&&root.previousElementSibling.remove();
}
function boundedAccess(work, milliseconds = 12000) {
  let timer;
  return Promise.race([Promise.resolve().then(work), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Access check timed out")), milliseconds); })]).finally(() => clearTimeout(timer));
}

export async function assignedPeople(client,code,owner){
 const {data:{session}}=await client.auth.getSession();
 if(!session||session.user.id!==owner)throw Error('Session changed');
 const res=await fetch('https://yvrrfedbaugqfgrvnmar.supabase.co/functions/v1/assigned-review-list',{
  method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
  body:JSON.stringify({code}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(16000)});
 if(!res.ok)throw Error('Cannot verify assignments');
 const {rows}=await res.json();
 if(!Array.isArray(rows)||(await client.auth.getSession()).data.session?.user.id!==owner)throw Error('Session changed');
 return rows;
}
export async function showModules(client, context, page) {
  clearModules();
  root = document.querySelector("#module-content");
  if (!root) return;
  const current = epoch;
  const message = node("p", "Loading permissions…");
  message.setAttribute("role", "status");
  root.append(message);
  if(context.platform_role==='system_owner'&&['home','users','permissions'].includes(page)){
   const notice=node('div');notice.setAttribute('role','status');root.before(notice);
   notice.className='assignment-check';

   import('./module-assignments.js?v=review35').then(m=>m.reconcile(client,context.user_id,notice)).catch(()=>notice.append(node('p','Delivery not confirmed. Retry.')));
  }
  try {
    const permissions = page === 'logistics' ? await api(client,'my_permissions').catch(()=>({view:false}))
      : page === 'transport' ? await api(client,'my_permissions') : {};
    if (current !== epoch) return;
    message.textContent = "";
    if (page === "home") {
      const {data: catalog, error} = await client.rpc('core_get_module_catalog');
      if (current !== epoch) return;
      if (error || !Array.isArray(catalog) || catalog.length !== 4 || !['foundation','education','farm','logistics'].every(code=>catalog.some(item=>item.code===code))) throw new Error('Catalog unavailable');
      const cards = node('div'); cards.style.display = 'contents';
      const notices = node('div');
      root.append(cards, notices);
      let farmState={allowed:false,label:context.module_eligibility?.farm===false?'Access not assigned':'Loading permissions…'}, imsAccess=false, inventoryAccess=false, educationAccess=false;
      const checks={foundation:'Loading permissions…',education:'Loading permissions…'};
      const statusLabel=s=>({pending:'Pending module approval',rejected:'Rejected by module',revoked:'Revoked by module'})[s?.status]||'Access not assigned';
      let farmEntry=globalThis.location?.hash==='#farm';
      if(globalThis.sessionStorage){
        const pending=Number(sessionStorage.getItem('tcms-farm-return'));
        sessionStorage.removeItem('tcms-farm-return');
        if(pending>0&&Date.now()-pending<900000)farmEntry=true;
      }
      if(farmEntry){
        const back=node('a','TCMS Home');back.href='./home.html?all';back.className='nav-action';notices.append(back);
      }
      const redraw=()=>{if(current!==epoch)return;cards.replaceChildren();renderPortal(cards,permissions,context,farmEntry?catalog.filter(x=>x.code==="farm"):catalog,imsAccess,inventoryAccess,educationAccess,farmState,checks);};
      redraw();
      message.textContent = "Loading permissions…";
      await Promise.allSettled([
        boundedAccess(async()=>{
          const {farm}=await import('./farm.js?v=review35');
          if(current!==epoch || context.module_eligibility?.farm===false)return null;
          if(!farm.enabled)throw Error('Farm disabled');
          return farm.access(client,context).then(state=>({state,farm}));
        }).then(result=>{
          if(current!==epoch || !result)return;
          const {state,farm}=result;
          if(farmEntry&&state?.is_admin){
            const manage=node('a','Module permissions');manage.href='./permissions.html#farm';manage.className='nav-action';notices.append(manage);
          }
          const labels={pending:'Pending module approval',rejected:'Rejected by module',revoked:'Revoked by module'};
          farmState={allowed:state?.allowed===true||state?.status==='none',request:state?.status==='none',
            label:state?.status==='none'?'Request Farm access':state?.allowed?'Access available':labels[state?.status]||'Access not assigned',
            bind:button=>farm.bind(button,client,context,()=>current===epoch)};
          redraw();
        }).catch(()=>{
          if(current!==epoch || context.module_eligibility?.farm===false)return;
          farmState={allowed:false,label:'Service unavailable'};
          redraw();
        }),
        boundedAccess(async()=>{
          const ims=await import('./ims.js?v=20261130-permissions1');
          const state=await ims.imsRequest(client,'access');
          if(current!==epoch)return;
          checks.foundation=statusLabel(state);imsAccess=state?.allowed===true;redraw();
          if(!farmEntry&&!imsAccess && context.module_eligibility?.foundation!==false)ims.renderIMSAccessRequest(notices,client,state,()=>current===epoch);
        }),
        boundedAccess(async()=>{
          if(context.module_eligibility?.warehouse===false)return;
          const logistics=await import('./logistics.js?v=inbox31');
          const state=await logistics.logisticsRequest(client,'access');
          if(current!==epoch)return;
          inventoryAccess=state?.allowed===true;redraw();
          if(!farmEntry&&!inventoryAccess && context.module_eligibility?.logistics!==false)logistics.renderLogisticsRequest(notices,client,state,()=>current===epoch);
        }),
        boundedAccess(async()=>{
          const education=await import('./education-request.js?v=20261209-delivery1');
          const state=await education.educationRequest(client);
          if(current!==epoch)return;
          checks.education=statusLabel(state);educationAccess=state?.allowed===true;redraw();
        })
      ]);
      if(current!==epoch)return;
      for(const key of Object.keys(checks))if(checks[key]==='Loading permissions…')checks[key]='Service unavailable';
      redraw();
      message.textContent = '';
      if(!farmEntry&&!educationAccess && context.module_eligibility?.education!==false){const entry=node('a','Check Education access');entry.href='./education.html';entry.className='nav-action';notices.append(entry);}

    } else if (page === "users") { const assignments=await import("./module-assignments.js?v=review35"); if(current!==epoch)return; await assignments.renderAssignments(root,client,()=>current===epoch,context.user_id);
    } else if (page === "permissions") { const manager=await import("./module-permissions.js?v=review35"); if(current!==epoch)return; await manager.renderModulePermissions(root,client,context,()=>current===epoch,async(target,active)=>{const status=node("p");target.append(status);await directory(client,context,current,status,target,active);}); }
    else if (page === "ims") {
      const ims = await import('./ims.js?v=20261130-permissions1');
      if (current !== epoch) return;
      await ims.showIMS(client, root, () => current === epoch);
    }
    else if(page === 'logistics'){
      const logistics=await import('./logistics.js?v=inbox31');
      if(current!==epoch)return;
      const {data:reviews}=await client.rpc('workspace_status',{p_target:context.user_id});
      if(current===epoch)await logistics.renderLogisticsHub(root,client,permissions,()=>current===epoch,context.module_eligibility,reviews||{});
    }
    else if(page === 'procurement'){location.replace('./procurement-launch.html');}
    else if (page === "transport") {
      if (!permissions.view) { message.textContent = "You do not have transport access."; return; }
      const transport = await import("./transport.js?v=20261130-permissions1");
      await transport.renderTransport(client, context, permissions, root, () => current === epoch);
    }
  } catch (error) {
    if (current === epoch) message.textContent = errorText(error);
  }
}
async function directory(client, context, current, message, root, active=()=>current===epoch) {
  let offset = 0;
  let saving = false;
  const records = node("div");
  const refresh = node("button", "Refresh user permissions");
  const previous = node("button", "Previous users");
  const next = node("button", "Next users");
  root.append(refresh, records, previous, next);
  const load = async () => {
    records.replaceChildren();
    refresh.disabled = previous.disabled = next.disabled = true;
    try {
      const rows = await api(client, "directory", { offset });
      if (!active()) return;
      if (!Array.isArray(rows)) throw new Error("Invalid directory");
      for (const row of rows.slice(0, 20)) render(row);
      globalThis.TCMSFind?.register(records,rows,offset,active,
        start=>api(client,'directory',{offset:start}),
        async start=>{if(active()&&!saving){offset=start;await load()}});
      previous.disabled = offset === 0;
      next.disabled = rows.length <= 20;
      message.textContent = rows.length ? "Select a transport profile or override individual permissions." : "No users.";
    } catch (error) { if (active()) message.textContent = errorText(error); }
    finally { if (active()) refresh.disabled = false; }
  };
  const render = row => {
    const card = node("article");
    card.append(rawNode("h3", row.display_name || row.email),
      node("p", {key:"{email} · {role} · {status}",values:{email:row.email,role:row.platform_role,status:row.account_status},labels:["role","status"]}));
    globalThis.TCMSFind?.person(card,row);records.append(card);
    if(row.transport_request==='pending')card.append(node('strong','Pending module approval'),node('p','Select a profile to approve or No access to reject. Enter a reason and save.'));
    if(row.module_role){
      const profile=node('p');profile.append(node('strong','Transport profile'),rawNode('span',' · '+row.module_role));card.append(profile);
      for(const [key,value] of Object.entries(row.overrides||{})){
        if(!permissionLabels[key]||!['allow','deny'].includes(value))continue;
        const override=node('p');override.append(node('span',permissionLabels[key]),node('span',' · '),node('strong',value==='allow'?'Allow':'Deny'));card.append(override);
      }
    }
    const protectedUser = row.user_id === context.user_id || row.platform_role === "system_owner"
      || (context.platform_role === "restricted_admin" && row.platform_role !== "member");
    if (protectedUser || row.account_status !== "active") {
      card.append(node("p", protectedUser ? "Protected account — no changes permitted here." : "Approve this account before assigning modules."));
      return;
    }
    const form = node("form"); form.id = `permissions-${row.user_id}`;
    const role = field(form, "role", "Transport profile", { value: row.module_role, choices: [
      ["none", "No access"], ["viewer", "Viewer — fleet and own requests"],
      ["requester", "Requester — create and edit own requests"], ["dispatcher", "Dispatcher — all transport operations"],
    ] });
    form.append(node("p", "Use role default follows the selected profile. Allow/Deny overrides it for this user. Opening transport must also be allowed."));
    for (const [key, label] of Object.entries(permissionLabels)) {
      field(form, key, label, { value: row.overrides[key] || "default", choices: [
        ["default", "Use role default"], ["allow", "Allow"], ["deny", "Deny"],
      ] });
    }
    const reason = field(form, "reason", "Reason for change", { required: true, minLength: 5, maxLength: 500 });
    const save = node("button", "Save permissions"); save.type = "submit"; form.append(save);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (saving || !active()) return;
      const overrides = {};
      for (const key of Object.keys(permissionLabels)) {
        const value = form.elements[key].value;
        if (value !== "default") overrides[key] = value;
      }
      if (!window.confirm(uiText("Save transport permissions for {email}?",{email:row.email}))) return;
      saving = true; save.disabled = true; message.textContent = "Saving permissions…";
      try {
        const result = await api(client, "set_permissions", {
          user_id: row.user_id, role: role.value, overrides, reason: reason.value.trim(), version: row.version,
        });
        if (!active()) return;
        if (result?.saved !== true) throw new Error("Unexpected response");
        await load();
        message.textContent = "Permissions saved and recorded in the audit trail.";
      } catch (error) {
        if (active()) { records.replaceChildren(); message.textContent = errorText(error); }
      } finally { saving = false; if (active()) refresh.disabled = false; }
    });
    if(globalThis.TCMSFind){card.append(form);return;}
    const details=node("details");details.append(node("summary","Manage permissions"),form);card.append(details);
  };
  refresh.addEventListener("click", () => { if (!saving) void load(); });
  previous.addEventListener("click", () => { if (!saving) { offset = Math.max(0, offset - 20); void load(); } });
  next.addEventListener("click", () => { if (!saving) { offset += 20; void load(); } });
  await load();
}
