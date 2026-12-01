export function mountProjects(app,client,run,user,categories){
 const panel=document.createElement('section');panel.id='trader-projects';
 panel.innerHTML='<h2>This week</h2><div class="week-plan"></div><h3>Stage invitations</h3><div class="invites"></div><button type="button" class="reload-plan">Refresh schedule</button><h2>My projects</h2><details><summary class="revise-quote">Create a project</summary><form><label>Project name<input name="name" maxlength="160" required></label><label>Work to be done<textarea name="brief" maxlength="2000" required></textarea></label><button>Create project</button></form></details><p role="status"></p><div class="project-list"></div><datalist id="project-trades"></datalist>';
 app.querySelector('.dashboard-menu').after(panel);
 const status=panel.querySelector('[role=status]'),list=panel.querySelector('.project-list'),newProject=panel.querySelector('form');
 function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node}
 async function save(btn,fn){btn.disabled=true;try{await fn();await refresh();status.textContent='Saved.'}catch(e){status.textContent=e.message}finally{btn.disabled=false}}
 newProject.onsubmit=e=>{e.preventDefault();save(e.submitter,async()=>{await run(client.from('trader_projects').insert({id:crypto.randomUUID(),owner_id:user.id,name:newProject.elements.name.value.trim(),brief:newProject.elements.brief.value.trim()}));newProject.reset();newProject.parentElement.open=false})};
 panel.querySelector('.reload-plan').onclick=()=>refresh().catch(e=>status.textContent=e.message);
 async function refresh(){
 const [projects,stages,slots,materials,inbox,directory]=await Promise.all([run(client.from('trader_projects').select('*').order('name')),run(client.from('project_work_stages').select('*').order('starts_at')),run(client.rpc('subcontract_schedule',{p_action:'list'})),run(client.from('project_materials').select('*').order('delivery_date',{nullsFirst:false}).order('material')),run(client.rpc('stage_inbox')),run(client.rpc('history_trader_directory'))]);
 const options=panel.querySelector('datalist');options.replaceChildren(...Array.from(new Set([...categories.map(c=>c.name),...slots.map(s=>s.trade_name)])).sort().map(n=>new Option(n,n)));
 const week=panel.querySelector('.week-plan'),inv=panel.querySelector('.invites');week.replaceChildren();inv.replaceChildren();
 const monday=new Date();monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);const next=new Date(monday);next.setDate(next.getDate()+7);
 const pending=w=>!w.fee_gbp?'Choose fee and shortlist':!w.active?'Matching paused':inbox.some(i=>i.stage===w.id)?'Awaiting confirmation':'Waiting for availability';
 const events=[];
 for(const w of stages){const date=new Date(w.starts_at);if(date<next&&new Date(w.ends_at)>monday){const slot=slots.find(s=>s.slot_id===w.slot_id);events.push([date,w.task+' · '+(w.slot_id?'Confirmed · '+(slot?.trader_name||'subcontractor'):pending(w))])}}
 for(const s of slots.filter(s=>s.booked&&!stages.some(w=>w.slot_id===s.slot_id))){const date=new Date(s.starts);if(date<next&&new Date(s.ends)>monday)events.push([date,s.trade_name+' · Confirmed · '+s.trader_name])}
 for(const m of materials){const date=new Date(m.delivery_date+'T12:00:00');if(date>=monday&&date<next)events.push([date,m.material+' · '+m.quantity+' · '+m.delivery_status])}
 for(const [date,title] of events.sort((a,b)=>a[0]-b[0]))week.append(element('p',date.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})+' · '+title));
 if(!events.length)week.textContent='No scheduled work or deliveries this week.';
 for(const i of inbox){const row=document.createElement('article');row.append(element('strong',i.project+' · '+i.task),element('p',new Date(i.starts).toLocaleString('en-GB')+' – '+new Date(i.ends).toLocaleString('en-GB')+' · £'+Number(i.fee).toFixed(2)));
 if(i.incoming){for(const yes of [true,false]){const b=element('button',yes?'Accept booking':'Decline');b.onclick=()=>save(b,()=>run(client.rpc('answer_stage_invite',{p_stage:i.stage,p_accept:yes})));row.append(b)}}else row.append(element('p','Awaiting '+i.worker_name));inv.append(row)}
 if(!inbox.length)inv.textContent='No open invitations.';
 function terms(form){const fee=element('label','Agreed stage price (£)'),input=document.createElement('input');input.name='fee';input.type='number';input.min='0.01';input.step='0.01';input.required=true;fee.append(input);const box=document.createElement('fieldset');box.append(element('legend','Approved subcontractors'));for(const person of directory.filter(x=>x.trader_id!==user.id)){const label=element('label',person.trader_name),check=document.createElement('input');check.type='checkbox';check.name='worker';check.value=person.trader_id;label.prepend(check);box.append(label)}form.querySelector('button').before(fee,box)}
 const chosen=form=>Array.from(form.querySelectorAll('[name=worker]:checked'),c=>c.value);
 list.replaceChildren();
 for(const p of projects){
 const card=document.createElement('article');card.append(element('h3',p.name),element('p',p.brief));

 function editor(parent,label,markup,values,write){
   const box=document.createElement('details'),summary=element('summary',label),form=document.createElement('form');
   summary.className='revise-quote';form.innerHTML=markup+'<button>Save</button>';
   for(const field of form.elements){if(field.name&&values[field.name]!=null)field.value=values[field.name]}
   form.onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));save(e.submitter,()=>write(data))};
   box.append(summary,form);parent.append(box);
 }
 editor(card,'Edit project','<label>Project name<input name="name" required maxlength="160"></label><label>Work to be done<textarea name="brief" required maxlength="2000"></textarea></label>',p,data=>run(client.from('trader_projects').update({name:data.name.trim(),brief:data.brief.trim()}).eq('id',p.id).select('id').single()));
 const supplies=document.createElement('section');supplies.append(element('h4','Materials and deliveries'));card.append(supplies);
 const materialFields='<label>Material<input name="material" required maxlength="160"></label><label>Quantity and unit<input name="quantity" required maxlength="80" placeholder="e.g. 12 sheets"></label><label>Supplier<input name="supplier" maxlength="160"></label><label>Expected delivery<input type="date" name="delivery_date"></label><label>Status<select name="delivery_status"><option>Needed</option><option>Ordered</option><option>Delivered</option></select></label><label>Delivery notes<textarea name="notes" maxlength="1000"></textarea></label>';
 const items=materials.filter(item=>item.project_id===p.id);
 if(!items.length)supplies.append(element('p','No materials added yet.'));
 for(const item of items){
   const line=document.createElement('article');
   line.append(element('strong',item.material+' · '+item.quantity),element('p',[item.delivery_status,item.delivery_date?'Delivery '+new Date(item.delivery_date+'T12:00:00').toLocaleDateString('en-GB'):'Delivery date to confirm',item.supplier].filter(Boolean).join(' · ')));
   if(item.notes)line.append(element('p',item.notes));
   editor(line,'Edit material',materialFields,item,data=>run(client.from('project_materials').update({...data,delivery_date:data.delivery_date||null}).eq('id',item.id).select('id').single()));
   const remove=element('button','Remove material');remove.onclick=()=>{if(confirm('Remove '+item.material+' from this project?'))save(remove,()=>run(client.from('project_materials').delete().eq('id',item.id).select('id').single()))};line.append(remove);supplies.append(line);
 }
 editor(supplies,'Add material',materialFields,{},data=>run(client.from('project_materials').insert({...data,delivery_date:data.delivery_date||null,project_id:p.id})));
 for(const w of stages.filter(s=>s.project_id===p.id)){
 const row=document.createElement('section'),slot=slots.find(s=>s.slot_id===w.slot_id),past=new Date(w.starts_at)<=new Date();
 row.append(element('strong',w.trade+' · '+w.task),element('p',new Date(w.starts_at).toLocaleString('en-GB')+' – '+new Date(w.ends_at).toLocaleString('en-GB')),element('p',w.slot_id?'Booked'+(slot?' · '+slot.trader_name:''):past?'Unbooked':pending(w)));
 if(!w.slot_id&&!past&&!w.fee_gbp){const form=document.createElement('form');form.innerHTML='<button>Set terms and invite</button>';terms(form);form.onsubmit=e=>{e.preventDefault();save(e.submitter,()=>run(client.rpc('configure_stage_invites',{p_stage:w.id,p_fee:Number(form.elements.fee.value),p_list:chosen(form)})))};row.append(form)}
 if(!w.slot_id&&!past){for(const active of (w.active?[false,true]:[true])){const b=element('button',active?(w.active?'Check again':'Resume automatic booking'):'Pause automatic booking');b.onclick=()=>save(b,()=>run(client.rpc('set_stage_matching',{p_stage:w.id,p_active:active})));row.append(b)}}card.append(row);
 }
 const details=document.createElement('details');details.innerHTML='<summary class="revise-quote">Add a work stage</summary><form><label>Trade<input name="trade" list="project-trades" maxlength="120" required></label><label>Work for this trader<input name="task" placeholder="First-fix plumbing" maxlength="160" required></label><label>Start<input type="datetime-local" name="start" required></label><label>Finish<input type="datetime-local" name="end" required></label><p>Shortlisted traders with matching availability receive the offer. The first to accept confirms the booking.</p><button>Add stage and invite</button></form>';
 const f=details.querySelector('form');terms(f);f.onsubmit=e=>{e.preventDefault();const start=new Date(f.elements.start.value),end=new Date(f.elements.end.value);if(!chosen(f).length){status.textContent='Choose at least one subcontractor.';return}if(start<=new Date()||end<=start){status.textContent='Choose a future start and a later finish.';return}save(e.submitter,()=>run(client.from('project_work_stages').insert({id:crypto.randomUUID(),project_id:p.id,fee_gbp:Number(f.elements.fee.value),shortlist:chosen(f),trade:f.elements.trade.value.trim(),task:f.elements.task.value.trim(),starts_at:start.toISOString(),ends_at:end.toISOString()})))};
 card.append(details);list.append(card);
 }
 if(!projects.length)list.textContent='Create a project to schedule your first work stage.';
 }
 refresh().catch(e=>status.textContent=e.message);
}