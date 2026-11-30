export function mountAgency(app,client,trader,run){
 const panel=document.createElement('section');panel.id='agency-hire';
 panel.innerHTML='<h2>'+ 'Hire subcontractors'+'</h2>';
 const form=document.createElement('form');
 form.innerHTML=trader?'<p>Publish times that other traders and agencies can book.</p><label>Trade<input required name="trade" maxlength="120"></label><label>Available from<input required type="datetime-local" name="start"></label><label>Available until<input required type="datetime-local" name="end"></label><button>Publish availability</button>':'';
 const filters=document.createElement('div');filters.innerHTML='<label>Filter by trade<input name="trade" type="search" placeholder="e.g. Plumbing"></label><label>Available on<input name="date" type="date"></label>';
 const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh availability';
 const list=document.createElement('div'),status=document.createElement('p');status.setAttribute('role','status');
 panel.append(form,filters,refresh,status,list);app.querySelector('.dashboard-menu').after(panel);
 let rows=[],busy=false;
 const fmt=v=>new Date(v).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
 function draw(){
 list.replaceChildren();
 for(const r of rows){
 if(!r.own_slot&&!r.booked){
 const date=filters.querySelector('[name=date]').value;
 if(!r.trade_name.toLowerCase().includes(filters.querySelector('[name=trade]').value.trim().toLowerCase()))continue;
 if(date){const from=new Date(date+'T00:00:00'),until=new Date(from);until.setDate(until.getDate()+1);if(new Date(r.ends)<=from||new Date(r.starts)>=until)continue}
 }
 const card=document.createElement('article'),title=document.createElement('h3'),times=document.createElement('p'),state=document.createElement('p'),btn=document.createElement('button');
 title.textContent=r.trade_name+' · '+r.trader_name;times.textContent=fmt(r.starts)+' – '+fmt(r.ends);state.textContent=r.booked?'Booked by '+r.agency_name:'Available';
 const action=r.booked?'cancel':r.own_slot?'withdraw':'book';
 btn.textContent=r.booked?'Cancel booking':r.own_slot?'Withdraw availability':'Book subcontractor';
 const fields=document.createElement('div');
 if(action==='book')fields.innerHTML='<label>Project name<input name="project" maxlength="160" placeholder="e.g. Kitchen refurbishment"></label><label>Work stage<input name="stage" maxlength="160" placeholder="e.g. First-fix plumbing"></label>';
 if(r.booked){const detail=[r.project_name,r.work_stage].filter(Boolean).join(' · ');if(detail)state.textContent+=' · '+detail}
 btn.onclick=()=>{if(confirm(btn.textContent+' for '+times.textContent+'?'))change(action,{p_id:r.slot_id,p_project:fields.querySelector('[name=project]')?.value,p_stage:fields.querySelector('[name=stage]')?.value})};
 card.append(title,times,state,fields);if(new Date(r.starts)>new Date())card.append(btn);list.append(card);
 }
 if(!list.children.length)list.textContent=trader?'No upcoming availability or bookings.':'No matching subcontractor availability or upcoming bookings.';
 }
 async function change(action,args={}){
 if(busy)return;busy=true;panel.setAttribute('aria-busy','true');
 try{rows=await run(client.rpc('subcontract_schedule',{p_action:action,...args}));if(action==='publish')form.reset();draw();status.textContent=({publish:'Availability published.',book:'Booking confirmed.',withdraw:'Availability withdrawn.',cancel:'Booking cancelled.'})[action]||''}
 catch(e){status.textContent=e.message}finally{busy=false;panel.removeAttribute('aria-busy')}
 }
 form.onsubmit=e=>{e.preventDefault();if(trader)change('publish',{p_trade:form.elements.trade.value,p_start:new Date(form.elements.start.value).toISOString(),p_end:new Date(form.elements.end.value).toISOString()})};
 filters.oninput=draw;refresh.onclick=()=>change('list');change('list');
}