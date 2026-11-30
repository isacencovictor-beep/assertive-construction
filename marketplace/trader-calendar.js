const pad=n=>String(n).padStart(2,'0');
const dayKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const localTime=d=>dayKey(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
export function mountCalendar(app,client,user,run){
 const panel=document.createElement('section');
 panel.id='calendar';
 panel.innerHTML='<h2>My calendar</h2><div class="calendar-nav"><button data-prev aria-label="Previous month">‹</button><strong></strong><button data-next aria-label="Next month">›</button><button data-today>Today</button><label>Go to date<input type="date" data-date></label><button data-go>Go</button></div><div class="calendar-grid"></div><h3></h3><div class="agenda"></div><form><h4>Add a calendar entry</h4><label>Entry type<select name="kind"><option value="appointment">Appointment</option><option value="note">Day note</option></select></label><label>Title<input name="title" maxlength="160" required placeholder="Site visit, job or time off"></label><label>Notes<textarea name="notes" rows="3"></textarea></label><label>Starts<input name="start" type="datetime-local" required></label><label>Ends<input name="end" type="datetime-local" required></label><small></small><p><button>Save entry</button> <button type="button" data-cancel hidden>Cancel edit</button></p></form><p role="status"></p>';
 app.querySelector('#trader-map').before(panel);
 const get=s=>panel.querySelector(s),form=get('form'),status=get('[role=status]'),grid=get('.calendar-grid');
 form.querySelector('small').textContent='Times shown in '+Intl.DateTimeFormat().resolvedOptions().timeZone;
 const now=new Date();
 let day=new Date(now.getFullYear(),now.getMonth(),now.getDate()),rows=[],revision=0,editing=null;
 function syncKind(){
   for(const field of [form.elements.start,form.elements.end]){
     field.disabled=form.elements.kind.value==='note';field.closest('label').hidden=field.disabled;
   }
 }
 form.elements.kind.onchange=syncKind;
 function reset(){
   editing=null;form.reset();syncKind();get('h4').textContent='Add a calendar entry';get('[data-cancel]').hidden=true;
   form.elements.start.value=dayKey(day)+'T09:00';form.elements.end.value=dayKey(day)+'T10:00';
 }
 function overlaps(r,date){
   const next=new Date(date);next.setDate(next.getDate()+1);
   return new Date(r.starts_at)<next&&new Date(r.ends_at)>date;
 }
 function button(text,click){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=click;return b}
 function draw(){
   const y=day.getFullYear(),m=day.getMonth(),first=new Date(y,m,1);
   get('.calendar-nav strong').textContent=day.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
   get('[data-date]').value=dayKey(day);
   grid.replaceChildren();
   for(const name of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){const el=document.createElement('small');el.textContent=name;grid.append(el)}
   for(let i=0;i<(first.getDay()+6)%7;i++)grid.append(document.createElement('span'));
   for(let i=1;i<=new Date(y,m+1,0).getDate();i++){
     const date=new Date(y,m,i),count=rows.filter(r=>overlaps(r,date)).length;
     const b=button(i+(count?' •':''),()=>{day=date;reset();draw()});
     b.setAttribute('aria-label',date.toDateString()+', '+count+' entries');b.setAttribute('aria-pressed',String(i===day.getDate()));grid.append(b);
   }
   get('h3').textContent=day.toLocaleDateString('en-GB',{dateStyle:'full'});
   const agenda=get('.agenda');agenda.replaceChildren();
   for(const r of rows.filter(r=>overlaps(r,day))){
     const card=document.createElement('article'),title=document.createElement('strong'),time=document.createElement('p');
     title.textContent=r.title;const fmt=v=>new Date(v).toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short'});time.textContent=fmt(r.starts_at)+' – '+fmt(r.ends_at);
     if(r.day_note)time.textContent='Day note';
     card.append(title,time);
     if(r.notes){const note=document.createElement('p');note.style.whiteSpace='pre-wrap';note.textContent=r.notes;card.append(note)}
     card.append(button('Edit',()=>{editing=r.id;form.elements.kind.value=r.day_note?'note':'appointment';syncKind();form.elements.notes.value=r.notes;form.elements.title.value=r.title;form.elements.start.value=localTime(new Date(r.starts_at));form.elements.end.value=localTime(new Date(r.ends_at));get('h4').textContent='Edit calendar entry';get('[data-cancel]').hidden=false;form.elements.title.focus()}),button('Remove',async()=>{if(!confirm('Remove this calendar entry?'))return;try{await run(table().delete().eq('id',r.id).eq('trader_id',user.id).select('id').single());reset();await refresh()}catch(e){status.textContent=e.message}}));agenda.append(card);
   }
   if(!agenda.children.length)agenda.textContent='No entries for this day.';
 }
 const table=()=>client.from('trader_calendar_entries');
 async function refresh(){
   const token=++revision,y=day.getFullYear(),m=day.getMonth();
   rows=[];draw();status.textContent='Loading calendar…';
   try{const data=await run(table().select('id,title,notes,day_note,starts_at,ends_at').eq('trader_id',user.id).lt('starts_at',new Date(y,m+1,1).toISOString()).gt('ends_at',new Date(y,m,1).toISOString()).order('starts_at'));if(token===revision){rows=data;draw();status.textContent=''}}catch(e){if(token===revision){get('.agenda').textContent='';status.textContent=e.message}}
 }
 function move(date){day=date;reset();refresh()}
 get('[data-go]').onclick=()=>{const field=get('[data-date]');if(!field.value||!field.reportValidity())return;move(new Date(field.value+'T00:00:00'))};
 get('[data-prev]').onclick=()=>move(new Date(day.getFullYear(),day.getMonth()-1,1));
 get('[data-next]').onclick=()=>move(new Date(day.getFullYear(),day.getMonth()+1,1));
 get('[data-today]').onclick=()=>{const d=new Date();move(new Date(d.getFullYear(),d.getMonth(),d.getDate()))};
 get('[data-cancel]').onclick=reset;
 form.onsubmit=async e=>{e.preventDefault();const isNote=form.elements.kind.value==='note',start=isNote?new Date(day):new Date(form.elements.start.value),end=isNote?new Date(day):new Date(form.elements.end.value);
 if(isNote)end.setDate(end.getDate()+1);
 const title=form.elements.title.value.trim();
 if(!title||!(end>start)){status.textContent='Enter an appointment name and an end time after the start.';return}
 const save=form.querySelector('button');save.disabled=true;
 try{const data={title,notes:form.elements.notes.value.trim(),day_note:isNote,starts_at:start.toISOString(),ends_at:end.toISOString()};await run((editing?table().update(data).eq('id',editing).eq('trader_id',user.id):table().insert({...data,trader_id:user.id})).select('id').single());day=new Date(start.getFullYear(),start.getMonth(),start.getDate());reset();await refresh()}catch(err){status.textContent=err.message}finally{save.disabled=false}};
 reset();refresh();
}