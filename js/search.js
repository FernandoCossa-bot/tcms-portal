(()=>{
 const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
 const words=[
 ['Search this page','Pesquisar nesta página','搜尋本頁'],
 ['Find a person by name or email, or search this page','Pesquisar por nome, email ou nesta página','搜尋姓名、電子郵件或本頁內容'],
 ['No matches','Sem resultados','查無結果'],
 ['Searching accounts…','A pesquisar contas…','搜尋帳戶中…'],
 ['Could not finish searching accounts.','Não foi possível concluir a pesquisa.','無法完成帳戶搜尋。'],
 ['People','Pessoas','人員'],['On this page','Nesta página','本頁內容']
 ];
 const expanded=new Set();
 const tr=i=>words[i][/^pt/i.test(document.documentElement.lang)?1:/^zh/i.test(document.documentElement.lang)?2:0];
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
 const host=document.querySelector('body > header')||document.querySelector('#launch-shell');
 if(!host)return;
 const box=el('div'),input=el('input'),menu=el('div'),notice=el('div');
 box.className='tcms-find';box.setAttribute('role','search');box.setAttribute('data-user-content','');
 input.type='search';input.autocomplete='off';input.spellcheck=false;
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls','tcms-matches');
 menu.id='tcms-matches';menu.setAttribute('role','listbox');notice.setAttribute('role','status');
 const popup=el('div');popup.className='tcms-popup';popup.append(menu,notice);box.append(input,popup);
 if(host.matches('header'))host.insertBefore(box,host.querySelector('.portal-preferences'));else host.prepend(box);
 let dir,serial=0,timer,index=-1,items=[];
 const visible=n=>n?.isConnected&&!n.closest('[hidden],[inert],[aria-hidden=true]')&&n.getClientRects().length>0;
 function label(){input.placeholder=tr(dir&&visible(dir.root)&&dir.active()?1:0);input.setAttribute('aria-label',input.placeholder)}
 function close(clear=false){
  serial++;clearTimeout(timer);items=[];index=-1;menu.replaceChildren();notice.textContent='';
  input.removeAttribute('aria-activedescendant');input.setAttribute('aria-expanded','false');popup.hidden=true;
  if(clear)input.value='';
 }
 close();label();
 let language=document.documentElement.lang;
 new MutationObserver(()=>{if(language!==document.documentElement.lang){language=document.documentElement.lang;label();close(true)}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 function jump(target){
  if(!target?.isConnected)return;
  const details=target.closest('details')||target.querySelector('details');
  if(details)details.open=true;
  const focus=target.matches('article')?target.querySelector('summary,h3')||target:target;
  if(focus.tabIndex<0)focus.tabIndex=-1;
  focus.focus({preventScroll:true});target.scrollIntoView({block:'center',behavior:'instant'});
  target.classList.add('tcms-found');setTimeout(()=>target.classList.remove('tcms-found'),1900);
 }
 async function choose(i){
  const item=items[i];if(!item)return;close(true);
  if(item.target)return jump(item.target);
  const d=item.dir;if(!d.active()||!visible(d.root))return;
  if(item.offset!==d.offset)await d.go(item.offset);
  const current=dir;
  if(!current||!current.active()||!visible(current.root))return;
  const card=[...current.root.querySelectorAll('[data-person]')].find(n=>n.dataset.person===item.id);
  if(card)jump(card);else{input.focus();popup.hidden=false;notice.textContent=tr(4)}
 }
 function show(results,message){
  items=results;index=-1;input.removeAttribute('aria-activedescendant');menu.replaceChildren();
  results.forEach((item,i)=>{
   const row=el('div');row.id='match-'+i;row.setAttribute('role','option');row.setAttribute('aria-selected','false');
   row.append(el('strong',item.title),el('small',item.subtitle));row.onclick=()=>choose(i);menu.append(row);
  });
  notice.textContent=message;popup.hidden=false;input.setAttribute('aria-expanded','true');
 }
 function search(){
  close();const token=serial,q=normalize(input.value);if(!q)return;
  const matches=s=>q.split(' ').every(w=>normalize(s).includes(w));
  const d=dir&&dir.active()&&visible(dir.root)?dir:null;
  const page=[],seen=new Set();
  for(const target of document.querySelectorAll('main :is(h1,h2,h3,h4,a,button,label,summary,th,td,li,p), #launch-shell h1')){
   if(target.closest('.tcms-find')||!visible(target)||(d&&target.closest('[data-person]')))continue;
   const title=target.innerText.trim();if(!title||seen.has(title)||!matches(title))continue;
   seen.add(title);page.push({target,title:title.slice(0,140),subtitle:tr(6)});if(page.length===10)break;
  }
  const people=[];
  const add=(rows,offset)=>{
   for(const row of rows.slice(0,20)){
    if(!matches([row.display_name,row.email].join(' '))||people.some(x=>x.id===row.user_id))continue;
    people.push({dir:d,id:row.user_id,offset,title:row.display_name||row.email,subtitle:row.display_name!==row.email?row.email:tr(5)});
   }
  };
  if(d)add(d.rows,d.offset);
  const draw=msg=>show([...people,...page],msg||(!people.length&&!page.length?tr(2):''));
  if(!d||(!d.offset&&d.rows.length<=20))return draw('');
  draw(tr(3));
  timer=setTimeout(async()=>{
   const ok=()=>token===serial&&d===dir&&d.active()&&visible(d.root);
   try{
    for(let start=0;ok();start+=20){
     const rows=start===d.offset?d.rows:await d.read(start);
     if(!ok())return;
     if(!Array.isArray(rows))throw Error();
     add(rows,start);if(rows.length<=20)break;
    }
    if(ok())draw('');
   }catch{if(ok())draw(tr(4))}
  },280);
 }
 input.oninput=search;input.onfocus=()=>{label();if(input.value)search()};
 input.onkeydown=e=>{
  if(e.key==='Escape'){close(true);return}
  if(!items.length)return;
  if(e.key==='Enter'){e.preventDefault();choose(Math.max(index,0));return}
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();index=index<0?(e.key==='ArrowDown'?0:items.length-1):(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
  [...menu.children].forEach((r,i)=>r.setAttribute('aria-selected',String(i===index)));
  const row=menu.children[index];input.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'});
 };
 document.addEventListener('pointerdown',e=>{if(!box.contains(e.target))close(true)});
 document.addEventListener('focusin',e=>{if(!box.contains(e.target))close(true)});
 window.addEventListener('pagehide',()=>{close(true);dir=null});
 new MutationObserver(()=>{if(dir&&(!dir.root.isConnected||!dir.active()||dir.root.closest('[hidden]') && !popup.hidden)){dir=null;close(true);label()}})
 .observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
 window.TCMSFind={
  register(root,rows,offset,active,read,go){dir={root,rows,offset,active,read,go};
   for(const card of root.querySelectorAll('article[data-person]')){
    const row=rows.find(r=>r.user_id===card.dataset.person);
    if(!row||card.querySelector('.tcms-person'))continue;
    const transport=!!card.querySelector('form[id^="permissions-"]')||root.closest('#results-transport');
    const content=[...card.children].slice(transport?1:2);
    const fold=window.TCMSFind.person(card,row,true);
    card.classList.add('tcms-account');
    card.replaceChildren(fold);fold.append(...content);
    fold.open=expanded.has(row.user_id)||row.transport_request==='pending';
    fold.ontoggle=()=>{if(fold.isConnected)fold.open?expanded.add(row.user_id):expanded.delete(row.user_id)};
   }close(true);label()},
  person(card,row,expand=false){
   card.dataset.person=row.user_id;
   if(!expand)return;
   const fold=el('details'),summary=el('summary');
   fold.className='tcms-person';summary.setAttribute('data-user-content','');
   summary.append(el('strong',row.display_name||row.email));
   if(row.display_name&&row.display_name!==row.email)summary.append(el('small',row.email));
   fold.append(summary);card.append(fold);return fold;
  }
 };
})();
