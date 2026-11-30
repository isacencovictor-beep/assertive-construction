export function mountProjects(app,client,run,user,categories){
 const panel=document.createElement('section');panel.id='trader-projects';
 panel.innerHTML='<h2>My projects</h2><details><summary class="revise-quote">Create a project</summary><form><label>Project name<input name="name" maxlength="160" required></label><label>Work to be done<textarea name="brief" maxlength="2000" required></textarea></label><button>Create project</button></form></details><p role="status"></p><div class="project-list"></div><datalist id="project-trades"></datalist>';
 app.querySelector('.dashboard-menu').after(panel);
 const status=panel.querySelector('[role=status]'),list=panel.querySelector('.project-list'),newProject=panel.querySelector('form');
 function element(tag,text){const node=document.createElement(tag);node.textContent=text;return node}
 async function save(btn,fn){btn.disabled=true;try{await fn();await refresh();status.textContent='Saved.'}catch(e){status.textContent=e.message}finally{btn.disabled=false}}
 newProject.onsubmit=e=>{e.preventDefault();save(e.submitter,async()=>{await run(client.from('trader_projects').insert({id:crypto.randomUUID(),owner_id:user.id,name:newProject.elements.name.value.trim(),brief:newProject.elements.brief.value.trim()}));newProject.reset();newProject.parentElement.open=false})};
 async function refresh(){
 const [projects,stages,slots]=await Promise.all([run(client.from('trader_projects').select('*').order('name')),run(client.from('project_work_stages').select('*').order('starts_at')),run(client.rpc('subcontract_schedule',{p_action:'list'}))]);
 const options=panel.querySelector('datalist');options.replaceChildren(...Array.from(new Set([...categories.map(c=>c.name),...slots.map(s=>s.trade_name)])).sort().map(n=>new Option(n,n)));
 list.replaceChildren();
 for(const p of projects){
 const card=document.createElement('article');card.append(element('h3',p.name),element('p',p.brief));
 for(const w of stages.filter(s=>s.project_id===p.id)){
 const row=document.createElement('section'),slot=slots.find(s=>s.slot_id===w.slot_id),past=new Date(w.starts_at)<=new Date();
 row.append(element('strong',w.trade+' · '+w.task),element('p',new Date(w.starts_at).toLocaleString('en-GB')+' – '+new Date(w.ends_at).toLocaleString('en-GB')),element('p',w.slot_id?'Booked'+(slot?' · '+slot.trader_name:''):past?'Unbooked':w.active?'Waiting for availability':'Matching paused'));
 if(!w.slot_id&&!past){for(const active of (w.active?[false,true]:[true])){const b=element('button',active?(w.active?'Check again':'Resume automatic booking'):'Pause automatic booking');b.onclick=()=>save(b,()=>run(client.rpc('set_stage_matching',{p_stage:w.id,p_active:active})));row.append(b)}}card.append(row);
 }
 const details=document.createElement('details');details.innerHTML='<summary class="revise-quote">Add a work stage</summary><form><label>Trade<input name="trade" list="project-trades" maxlength="120" required></label><label>Work for this trader<input name="task" placeholder="First-fix plumbing" maxlength="160" required></label><label>Start<input type="datetime-local" name="start" required></label><label>Finish<input type="datetime-local" name="end" required></label><p>The first available subcontractor with the same trade and exact start and finish times will be booked automatically. Matching continues until the stage starts or you pause it.</p><button>Add stage and auto-book</button></form>';
 const f=details.querySelector('form');f.onsubmit=e=>{e.preventDefault();const start=new Date(f.elements.start.value),end=new Date(f.elements.end.value);if(start<=new Date()||end<=start){status.textContent='Choose a future start and a later finish.';return}save(e.submitter,()=>run(client.from('project_work_stages').insert({id:crypto.randomUUID(),project_id:p.id,trade:f.elements.trade.value.trim(),task:f.elements.task.value.trim(),starts_at:start.toISOString(),ends_at:end.toISOString()})))};
 card.append(details);list.append(card);
 }
 if(!projects.length)list.textContent='Create a project to schedule your first work stage.';
 }
 refresh().catch(e=>status.textContent=e.message);
}