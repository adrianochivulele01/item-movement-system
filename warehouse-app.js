'use strict';
(() => {
 const $=id=>document.getElementById(id),client=window.TCMSOriginalClient;
 const state={epoch:0,context:null,warehouses:[],departments:[],reports:[],selected:null,province:null,stock:[],requests:[],movements:[],catalog:[],users:[],legacy:[],members:[],legacyRequests:[],page:'home',busy:false,requestId:null,memberId:null};
 let photoTarget=null;
 const navStack=[];
 const snapshot=()=>({page:state.page,province:state.province,selected:state.selected});
 function rememberView(){const view=snapshot();if(JSON.stringify(navStack.at(-1))!==JSON.stringify(view))navStack.push(view);if(navStack.length>50)navStack.shift();}
 const statuses={submitted:'Awaiting Charity Director(a) approval',department_approved:'Awaiting Warehouse Manager approval',logistics_approved:'Approved · awaiting warehouse issue',issued:'Issued',rejected:'Rejected',cancelled:'Cancelled'};
 const roleNames={ADMIN:'Administrator / Owner',TOP_MANAGEMENT:'Top Management',COORDINATOR:'Coordinator',OPERATOR:'Operator / Coordinator',DEPARTMENT_MANAGER:'Charity Director(a)',MANAGER:'Charity Director(a)',LOGISTICS_MANAGER:'Warehouse Manager',WAREHOUSE_STAFF:'Warehouse Staff',VIEWER:'Viewer'};
 const perm=key=>state.context?.permissions?.[key]===true;
 const isManager=()=>perm('admin')||perm('department_approve')||perm('logistics_approve');
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text??'');if(cls)n.className=cls;return n;};
 function message(text,error=false){$('message').textContent=text||'';$('message').classList.toggle('error',error);}
 function selectedName(){const w=state.warehouses.find(x=>x.id===state.selected);return w?`${w.province} / ${w.name}`:'Select a province and warehouse.';}
 function setBusy(busy){state.busy=busy;document.querySelectorAll('button').forEach(b=>b.disabled=busy);document.querySelectorAll('[data-needs-warehouse]').forEach(b=>b.disabled=busy||!state.selected);}
 async function api(op,args={}){
  if(!client)throw Error('Open Item Movement from the TCMS Portal.');
  const epoch=state.epoch;
  const {data,error}=await client.rpc('ims_warehouse',{p_operation:op,p_payload:args});
  if(epoch!==state.epoch)throw Error('Session changed. The previous response was discarded.');
  if(error)throw Error(/Unsupported module operation|Unknown operation/.test(error.message)?'The Portal adapter has not been updated for warehouse operations. Contact the Portal manager.':error.message);
  return data;
 }
 function options(select,rows,label,placeholder='Choose…',key='id'){
  const value=select.value;select.replaceChildren();const empty=node('option',placeholder);empty.value='';select.append(empty);
  for(const row of rows){const o=node('option',label(row));o.value=String(row[key]);select.append(o);}if(rows.some(x=>String(x[key])===value))select.value=value;
 }
 function emptyTable(body,columns,text='No records to display.'){body.replaceChildren();const tr=node('tr'),td=node('td',text);td.colSpan=columns;tr.append(td);body.append(tr);}
 function tableRow(body,values){const tr=node('tr');for(const value of values){const td=node('td');if(value?.nodeType)td.append(value);else td.textContent=String(value??'');tr.append(td);}body.append(tr);return tr;}
 function button(label,handler,cls){const b=node('button',label,cls);b.type='button';b.addEventListener('click',handler);return b;}
 function date(value){return value?new Date(value).toLocaleString():'—';}
 function applyPermissions(){
  document.querySelectorAll('[data-permission]').forEach(e=>e.hidden=!perm(e.dataset.permission));
  document.querySelectorAll('[data-admin]').forEach(e=>e.hidden=!perm('admin'));
  document.querySelectorAll('[data-manager],[data-member-access]').forEach(e=>e.hidden=!isManager());
  $('readonly-badge').hidden=perm('request')||perm('receive')||perm('department_approve')||perm('logistics_approve')||perm('issue')||perm('admin');
  $('role-label').textContent=roleNames[state.context?.role]||state.context?.role||'';
  $('warehouse-label').textContent=selectedName();
  document.querySelectorAll('[data-needs-warehouse]').forEach(e=>e.disabled=state.busy||!state.selected);
 }
 function showPage(page,focus=true){
  if(['inventory','requests','movements'].includes(page)&&!state.selected)page='home';
  if(page==='admin'&&!perm('admin'))page='home';if(page==='members'&&!isManager())page='home';
  if(focus&&page!==state.page)rememberView();
  state.page=page;document.querySelectorAll('.page').forEach(s=>s.hidden=s.id!=='page-'+page);
  document.querySelectorAll('[data-page]').forEach(b=>{if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const titles={home:'Warehouses',inventory:'Inventory',requests:'Item requests',movements:'Stock movements',reports:'Reports',members:'Member requests',admin:'Administration'};
  $('page-heading').textContent=titles[page];$('navigation').classList.remove('open');$('mobile-menu').setAttribute('aria-expanded','false');if(focus)$('page-heading').focus();
 }
 function renderHome(){
  $('province-cards').replaceChildren();$('warehouse-cards').replaceChildren();$('all-provinces').hidden=!state.province;
  for(const province of ['Maputo','Sofala','Nampula']){
   const list=state.warehouses.filter(x=>x.province===province);if(!list.length)continue;
   if(!state.province){const card=node('article',undefined,'card');card.append(node('h2',province),node('p',`${list.length} warehouse${list.length===1?'':'s'} available`),button('Choose province →',()=>{rememberView();state.province=province;renderHome();}));$('province-cards').append(card);}
   else if(state.province===province)for(const w of list){const card=node('article',undefined,'card');card.append(node('p',province,'eyebrow'),node('h2',w.name),button('Open warehouse →',()=>selectWarehouse(w.id)));$('warehouse-cards').append(card);}
  }
  $('scope-message').textContent=state.warehouses.length?'Inventory is kept separately for each warehouse.':'No warehouse is assigned to your account. Ask the system administrator to assign access.';
 }
 async function selectWarehouse(id){
  if(state.busy)return;
  if($('submit-request').dataset.dirty==='true'&&!window.confirm('Discard the current request draft and change warehouse?'))return;
  rememberView();state.selected=id;resetRequest();$('history-card').hidden=true;setBusy(true);
  try{await loadWarehouse();render();showPage('inventory',false);$('page-heading').focus();message('Opened '+selectedName());}catch(e){message(e.message,true);}finally{setBusy(false);applyPermissions();}
 }
 async function loadWarehouse(){
  if(!state.selected){state.stock=[];state.requests=[];state.movements=[];state.catalog=[];return;}
  const args={warehouse_id:state.selected};
  const [stock,requests,movements,catalog]=await Promise.all([api('stock',args),api('requests',args),api('movements',args),perm('manage_catalog')?api('catalog',args):Promise.resolve([])]);
  Object.assign(state,{stock,requests,movements,catalog});
 }
 async function refreshData(){
  const context=await api('context');if(context.warehouse_version!==3||context.photo_version!==1||context.charity_version!==1)throw Error('Apply the Charity Director database update before opening this version.');
  if(!context.allowed)throw Error('Your Item Movement access is not approved.');state.context=context;
  const [warehouses,departments,reports]=await Promise.all([api('warehouses'),api('departments'),api('reports')]);Object.assign(state,{warehouses,departments,reports});
  if(!warehouses.some(x=>x.id===state.selected))state.selected=null;
  await loadWarehouse();
  state.members=isManager()?await api('member_requests'):[];
  if(perm('admin')){const [users,legacy,legacyRequests]=await Promise.all([api('users'),api('legacy_inventory'),api('legacy_requests')]);Object.assign(state,{users,legacy,legacyRequests});}else{state.users=[];state.legacy=[];state.legacyRequests=[];}
  render();showPage(state.page,false);
 }
 async function mutate(op,args,success='Saved.',after){
  if(state.busy)return;setBusy(true);message('Saving…');const epoch=state.epoch;
  try{await api(op,args);if(epoch!==state.epoch)return;if(after)after();await refreshData();message(success);}catch(e){if(epoch===state.epoch)message(e.message,true);}finally{if(epoch===state.epoch){setBusy(false);applyPermissions();}}
 }
 function renderStock(){
  const body=$('stock-body');body.replaceChildren();for(const s of state.stock){
   const photo=node('div');
   if(s.photo_url){const img=node('img');img.src=s.photo_url;img.alt=s.name;img.className='item-photo';img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{photo.replaceChildren(node('span','Photo unavailable · refresh'));});const open=button('View photo',()=>{$('large-photo').src=s.photo_url;$('large-photo').alt=s.name;$('photo-dialog').showModal();});open.prepend(img);photo.append(open);}else photo.append(node('span','No photo'));
   const action=perm('manage_catalog')?button(s.photo_url?'Replace photo':'Add photo',()=>{photoTarget=s;$('replace-photo').hidden=false;$('photo-item-label').textContent=s.name;$('replace-photo').scrollIntoView({block:'center'});}):'—';
   tableRow(body,[photo,s.name,s.unit,s.current_stock,s.reserved,s.available,action]);
  }if(!state.stock.length)emptyTable(body,7,'No items are registered in this warehouse yet.');
  for(const id of ['receive-item'])options($(id),state.stock,x=>`${x.name} (${x.unit})`);
  options($('catalog-item'),state.catalog,x=>`${x.name} (${x.unit})`);
  options($('request-department'),state.departments,x=>x.name);
  document.querySelectorAll('#request-lines select').forEach(s=>options(s,state.stock,x=>`${x.name} · ${x.available} ${x.unit} available`));
 }
 function renderRequests(){
  const body=$('requests-body');body.replaceChildren();for(const r of state.requests){
   const title=node('div',r.id.slice(0,8));title.append(node('small',r.department),node('small',date(r.created_at)));
   const lines=node('div');for(const l of r.lines||[])lines.append(node('div',`${l.name}: ${l.quantity} ${l.unit}`));
   const who=node('div',r.requester_name||'Member');who.append(node('small',r.reason));const actions=node('div');
   actions.append(button('History',()=>loadHistory(r)));
   if(r.status==='submitted'&&perm('department_approve')&&(perm('admin')||r.requester!==state.context.user_id)){actions.append(button('Approve — Charity Director(a)',()=>review(r,'department_approve')),button('Reject',()=>review(r,'department_reject')));}
   if(r.status==='department_approved'&&perm('logistics_approve')&&(perm('admin')||(r.requester!==state.context.user_id&&r.department_approved_by!==state.context.user_id))){actions.append(button('Authorize — Warehouse Manager',()=>review(r,'logistics_approve')),button('Reject',()=>review(r,'logistics_reject')));}
   if(r.status==='logistics_approved'&&perm('issue'))actions.append(button('Confirm items issued',()=>review(r,'issue_request')));
   if(['submitted','department_approved','logistics_approved'].includes(r.status)&&(perm('admin')||(perm('request')&&r.requester===state.context.user_id)))actions.append(button('Cancel request',()=>review(r,'cancel_request'),'secondary'));
   tableRow(body,[title,lines,who,node('span',statuses[r.status]||r.status,'status'),actions]);
  }if(!state.requests.length)emptyTable(body,5,'No requests visible for your role in this warehouse.');
 }
 async function review(r,op){
  if(state.busy)return;const epoch=state.epoch;let recipient;
  if(op==='issue_request'){
   recipient=window.prompt('Who received these items?');if(recipient===null)return;
   if(!recipient.trim()||recipient.length>200)return message('Enter a recipient name of 1–200 characters.',true);
   if(!window.confirm('Confirm all listed items have physically been issued. This will deduct stock.'))return;
  }
  const reason=window.prompt('Record a reason / reference (5–500 characters):');if(reason===null||epoch!==state.epoch)return;
  if(reason.trim().length<5||reason.length>500)return message('Enter a reason of 5–500 characters.',true);
  await mutate(op,{warehouse_id:r.warehouse_id,request_id:r.id,version:r.version,reason:reason.trim(),...(recipient?{recipient:recipient.trim()}:{})},op==='issue_request'?'Issue confirmed. Stock deducted once.':'Request decision recorded.');
 }
 async function loadHistory(r){if(state.busy)return;try{const rows=await api('request_history',{warehouse_id:r.warehouse_id,request_id:r.id});const body=$('history-body');body.replaceChildren();for(const e of rows){const p=node('div',undefined,'history-entry');p.append(node('strong',e.action.replaceAll('_',' ')),node('p',`${e.actor_name||'Member'} · ${date(e.created_at)}`),node('p',e.note));body.append(p);}$('history-card').hidden=false;}catch(e){message(e.message,true);}}
 function renderMovements(){const body=$('movements-body');body.replaceChildren();for(const m of state.movements)tableRow(body,[date(m.movement_date),m.name,m.movement_type,m.quantity,m.unit,m.request_line_id?'Approved request issue':'Receipt / audited correction / classified history']);if(!state.movements.length)emptyTable(body,6);}
 function renderReports(){const body=$('reports-body');body.replaceChildren();for(const r of state.reports)tableRow(body,[r.province,r.name,r.item_count,r.open_requests,r.issued_requests]);if(!state.reports.length)emptyTable(body,5);}
 function renderAdmin(){
  if(!perm('admin'))return;
  const body=$('users-body');body.replaceChildren();for(const u of state.users)tableRow(body,[u.email||u.display_name,`${roleNames[u.role_code]||u.role_code||'No role'} / ${u.status}`,(u.warehouses||[]).map(id=>state.warehouses.find(w=>w.id===id)?.name||id).join(', ')||'—',(u.departments||[]).map(id=>state.departments.find(d=>d.id===id)?.name||id).join(', ')||'—',u.protected_owner?'Owner protected':'—']);
  options($('role-user'),state.users.filter(x=>!x.protected_owner&&x.portal_id!==state.context.user_id),x=>`${x.email||x.display_name} · ${x.status}`,'Choose account…','portal_id');
  options($('scope-user'),state.users.filter(x=>x.status==='approved'),x=>x.email||x.display_name,'Choose account…','portal_id');
  options($('scope-warehouse'),state.warehouses,x=>`${x.province} / ${x.name}`,'No warehouse change');options($('scope-department'),state.departments,x=>x.name,'No department change');
  $('legacy-target').textContent=state.selected?'Classification destination: '+selectedName():'Select the verified destination warehouse before classifying history.';
  const legacy=$('legacy-body');legacy.replaceChildren();for(const l of state.legacy){const b=button('Classify to selected warehouse',()=>classify(l));b.disabled=!state.selected||state.busy;tableRow(legacy,[`${l.name} (${l.unit})`,l.movement_count,l.unassigned_stock,b]);}if(!state.legacy.length)emptyTable(legacy,4,'No unassigned movement history.');$('legacy-requests').textContent=JSON.stringify(state.legacyRequests,null,2);
 }
 async function classify(row){if(!state.selected||state.busy)return;const warehouse=state.selected;if(!window.confirm(`Only proceed if ALL ${row.movement_count} unassigned movements for ${row.name} belong to ${selectedName()}. This does not split historical records. Continue?`))return;const reason=window.prompt('Verified classification reason (5–500 characters):');if(reason===null)return;if(reason.trim().length<5||reason.length>500)return message('Enter a valid classification reason.',true);await mutate('assign_legacy_item',{warehouse_id:warehouse,item_id:row.id,expected_count:row.movement_count,expected_stock:row.unassigned_stock,confirmed:true,reason:reason.trim()},'Historical movements assigned to the confirmed warehouse.');}
 function renderMembers(){const body=$('member-body');body.replaceChildren();for(const m of state.members){const actions=node('div');if(perm('admin')&&m.status==='pending'){actions.append(button('Approve',()=>reviewMember(m,'approved')),button('Reject',()=>reviewMember(m,'rejected')));}tableRow(body,[m.member_email,roleNames[m.proposed_role]||m.proposed_role,m.reason,m.status,actions]);}if(!state.members.length)emptyTable(body,5,'No membership requests.');}
 async function reviewMember(m,decision){if(!perm('admin')||state.busy)return;let user;if(decision==='approved'){const candidates=state.users.filter(x=>x.email?.toLowerCase()===m.member_email.toLowerCase());if(candidates.length!==1)return message('The member must first sign in to Portal and request Item Movement access. Refresh after they do.',true);user=candidates[0];if(!window.confirm(`Approve verified Portal account ${user.email} (${user.portal_id}) as ${roleNames[m.proposed_role]}?`))return;}const reason=window.prompt('Administrator review reason (5–500 characters):');if(reason===null)return;if(reason.trim().length<5||reason.length>500)return message('Enter a valid review reason.',true);await mutate('review_member',{request_id:m.id,version:m.version,decision,reason:reason.trim(),...(user?{portal_id:user.portal_id,account_version:user.version}:{})},'Membership decision saved. Assign warehouses and departments separately.');}
 function render(){applyPermissions();renderHome();renderStock();renderRequests();renderMovements();renderReports();renderAdmin();renderMembers();}
 function addLine(){
  if($('request-lines').children.length>=50)return;const row=node('div',undefined,'request-line'),itemWrap=node('div'),qtyWrap=node('div');
  const suffix=crypto.randomUUID();const select=node('select');select.id='line-item-'+suffix;select.required=true;const label=node('label','Item');label.htmlFor=select.id;itemWrap.append(label,select);options(select,state.stock,x=>`${x.name} · ${x.available} ${x.unit} available`);
  const input=node('input');input.id='line-quantity-'+suffix;input.type='number';input.min='1';input.max='2147483647';input.step='1';input.value='1';input.required=true;const qlabel=node('label','Quantity');qlabel.htmlFor=input.id;qtyWrap.append(qlabel,input);
  row.append(itemWrap,qtyWrap,button('Remove',()=>{row.remove();state.requestId=null;$('submit-request').dataset.dirty='true';},'secondary'));$('request-lines').append(row);
 }
 function resetRequest(){state.requestId=null;$('submit-request').reset();$('submit-request').dataset.dirty='false';$('request-lines').replaceChildren();addLine();}
 function bindForm(id,op,payload,allowed,success){
  const form=$(id);let operationId=null;
  form.addEventListener('reset',()=>{operationId=null;});
  form.addEventListener('input',()=>{operationId=null;});form.addEventListener('change',()=>{operationId=null;});
  form.addEventListener('submit',async e=>{e.preventDefault();if(state.busy||!allowed())return;if(!form.reportValidity())return;
   try{const epoch=state.epoch,warehouse=state.selected;operationId ||= crypto.randomUUID();const args=await payload(operationId);if(epoch!==state.epoch||warehouse!==state.selected)return;await mutate(op,args,success,()=>{form.reset();operationId=null;if(id==='submit-request')resetRequest();});}catch(error){message(error.message,true);}
  });
 }
 async function encodePhoto(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPEG, PNG or WebP product photo.');
  if(file.size>10*1024*1024)throw Error('Choose a photo smaller than 10 MB.');
  const img=await createImageBitmap(file);
  try{
   if(img.width*img.height>40000000)throw Error('Photo is too large. Choose a smaller image.');
   const canvas=document.createElement('canvas'),scale=Math.min(1,1000/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of [0.8,0.6,0.4,0.25]){const url=canvas.toDataURL('image/jpeg',quality),base64=url.split(',')[1];if(base64&&base64.length<=174760)return base64;}
   throw Error('Photo is too detailed. Choose a smaller image.');
  }finally{img.close();}
 }
 $('new-photo').addEventListener('change',async()=>{
  const epoch=state.epoch;$('new-photo-preview').hidden=true;
  try{const data=await encodePhoto($('new-photo').files?.[0]);if(epoch!==state.epoch)return;$('new-photo-preview').src='data:image/jpeg;base64,'+data;$('new-photo-preview').hidden=false;}catch(e){message(e.message,true);}
 });
 $('create-item').addEventListener('reset',()=>{$('new-photo-preview').hidden=true;$('new-photo-preview').removeAttribute('src');});
 $('replace-photo').addEventListener('reset',()=>{photoTarget=null;$('replace-photo').hidden=true;});
 $('cancel-photo').addEventListener('click',()=>{photoTarget=null;$('replace-photo').reset();$('replace-photo').hidden=true;});
 $('close-photo').addEventListener('click',()=>{$('photo-dialog').close();$('large-photo').removeAttribute('src');});
 const scoped=()=>{if(!state.selected)throw Error('Select a warehouse first.');return{warehouse_id:state.selected};};
 bindForm('create-item','create_item',async operation_id=>({...scoped(),operation_id,photo:await encodePhoto($('new-photo').files?.[0]),name:$('new-name').value.trim(),unit:$('new-unit').value.trim(),reason:$('new-reason').value.trim()}),()=>perm('manage_catalog'),'Item registered with zero stock.');
 bindForm('replace-photo','set_item_photo',async operation_id=>{if(!photoTarget)throw Error('Choose an item.');return{...scoped(),operation_id,item_id:photoTarget.id,photo_version:photoTarget.photo_version,photo:await encodePhoto($('replacement-photo').files?.[0]),reason:$('photo-reason').value.trim()};},()=>perm('manage_catalog'),'Product photo updated.');
 bindForm('attach-item','attach_item',operation_id=>({...scoped(),operation_id,item_id:Number($('catalog-item').value),reason:$('attach-reason').value.trim()}),()=>perm('manage_catalog'),'Catalog item registered in this warehouse.');
 bindForm('receive-stock','receive_stock',operation_id=>({...scoped(),operation_id,item_id:Number($('receive-item').value),quantity:Number($('receive-quantity').value),reason:$('receive-reason').value.trim()}),()=>perm('receive'),'Receipt recorded.');
 bindForm('submit-request','submit_request',request_id=>{const lines=Array.from($('request-lines').children).map(r=>({item_id:Number(r.querySelector('select').value),quantity:Number(r.querySelector('input').value)}));if(!lines.length)throw Error('Add at least one requested item.');if(new Set(lines.map(x=>x.item_id)).size!==lines.length)throw Error('Use one line per item.');return{...scoped(),request_id,department_id:$('request-department').value,reason:$('request-reason').value.trim(),lines};},()=>perm('request'),'Request sent to Charity Director(a). Stock is unchanged.');
 bindForm('member-request','request_member',request_id=>({request_id,email:$('member-email').value.trim(),role:$('member-role').value,reason:$('member-reason').value.trim()}),isManager,'Membership request sent to administrator.');
 bindForm('assign-role','assign_role',()=>{const u=state.users.find(x=>x.portal_id===$('role-user').value);if(!u)throw Error('Choose an account.');return{portal_id:u.portal_id,version:u.version,role:$('role-code').value,status:$('role-status').value,reason:$('role-reason').value.trim()};},()=>perm('admin'),'Role decision saved.');
 bindForm('assign-scope','set_scope',()=>{if(!$('scope-warehouse').value&&!$('scope-department').value)throw Error('Choose at least one warehouse or department.');return{portal_id:$('scope-user').value,warehouse_id:$('scope-warehouse').value||null,department_id:$('scope-department').value||null,grant:$('scope-grant').value==='true',reason:$('scope-reason').value.trim()};},()=>perm('admin'),'Assignments updated.');
 bindForm('create-department','create_department',()=>({name:$('department-name').value.trim()}),()=>perm('admin'),'Department created.');
 function exportCsv(filename,headers,rows){
  const cell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const csv='\uFEFF'+[headers,...rows].map(r=>r.map(cell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 $('export-stock').addEventListener('click',()=>exportCsv('warehouse-stock.csv',['Warehouse','Item','Unit','On hand','Reserved','Available'],state.stock.map(x=>[selectedName(),x.name,x.unit,x.current_stock,x.reserved,x.available])));
 $('export-report').addEventListener('click',()=>exportCsv('warehouse-report.csv',['Province','Warehouse','Registered items','Open requests','Issued requests'],state.reports.map(x=>[x.province,x.name,x.item_count,x.open_requests,x.issued_requests])));
 $('add-line').addEventListener('click',()=>{addLine();$('submit-request').dataset.dirty='true';});$('submit-request').addEventListener('input',()=>{$('submit-request').dataset.dirty='true';});
 $('all-provinces').addEventListener('click',()=>{rememberView();state.province=null;renderHome();});
 document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{if(!state.busy)showPage(b.dataset.page);}));
 $('mobile-menu').addEventListener('click',()=>{const open=$('navigation').classList.toggle('open');$('mobile-menu').setAttribute('aria-expanded',String(open));});
 $('refresh').addEventListener('click',async()=>{if(state.busy)return;setBusy(true);try{await refreshData();message('Access and warehouse data refreshed.');}catch(e){message(e.message,true);}finally{setBusy(false);applyPermissions();}});
 $('back-portal').addEventListener('click',()=>{if(!state.busy)window.TCMSNavigation?.returnToPortal();});
 try{document.documentElement.dataset.theme=localStorage.getItem('tcms-theme')==='dark'?'dark':'light';}catch{}
 $('theme').addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('tcms-theme',theme);}catch{}});
 window.TCMSModuleNavigation={
  isBusy:()=>state.busy,
  home(){if(state.busy)return;rememberView();state.province=null;renderHome();showPage('home',false);$('page-heading').focus();},
  async previous(){
   if(state.busy)return;const view=navStack.pop();if(!view){state.province=null;renderHome();showPage('home',false);return;}
   if(view.selected!==state.selected&&$('submit-request').dataset.dirty==='true'&&!window.confirm('Discard the request draft and return to the previous warehouse?')){navStack.push(view);return;}
   const before=snapshot(),epoch=state.epoch;setBusy(true);
   try{const changed=view.selected!==state.selected;state.selected=view.selected;state.province=view.province;if(changed){resetRequest();await loadWarehouse();}if(epoch!==state.epoch)return;render();showPage(view.page,false);$('page-heading').focus();}
   catch(e){if(epoch===state.epoch){state.selected=before.selected;state.province=before.province;navStack.push(view);message(e.message,true);}}
   finally{if(epoch===state.epoch){setBusy(false);applyPermissions();}}
  }
 };
 function clear(){navStack.length=0;state.epoch++;photoTarget=null;$('replace-photo').hidden=true;$('photo-dialog').close();$('large-photo').removeAttribute('src');state.context=null;state.selected=null;state.province=null;state.stock=[];state.requests=[];state.movements=[];state.warehouses=[];state.users=[];state.members=[];state.legacy=[];state.legacyRequests=[];state.catalog=[];state.departments=[];state.reports=[];state.page='home';state.busy=false;document.querySelectorAll('form').forEach(f=>f.reset());for(const id of ['stock-body','requests-body','movements-body','reports-body','users-body','legacy-body','member-body','history-body','province-cards','warehouse-cards'])$(id).replaceChildren();$('legacy-requests').textContent='';$('history-card').hidden=true;$('shell').hidden=true;$('entry').hidden=false;message('');resetRequest();}
 resetRequest();
 if(!client){$('auth-message').textContent='Open this module from the TCMS Portal to use your existing login.';return;}
 client.auth.onAuthStateChange(async(event,session)=>{
  clear();if(!session)return;const epoch=state.epoch;$('auth-message').textContent='Loading warehouse permissions…';
  try{await refreshData();if(epoch!==state.epoch)return;$('entry').hidden=true;$('shell').hidden=false;showPage('home',false);setBusy(false);applyPermissions();}
  catch(e){if(epoch===state.epoch){$('auth-message').textContent=e.message;$('shell').hidden=true;$('entry').hidden=false;}}
 });
})();
