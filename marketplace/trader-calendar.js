const pad=n=>String(n).padStart(2,'0');
const dayKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const localTime=d=>dayKey(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
export function mountCalendar(app,client,user,run){
 const panel=document.createElement('section');
 panel.id='calendar';
 panel.innerHTML='<h2>My calendar</h2><div class="calendar-nav"><button data-prev aria-label="Previous month">‹</button><strong></strong><button data-next aria-label="Next month">›</button><button data-today>Today</button></div><div class="calendar-grid"></div><h3></h3><div class="agenda"></div><form><h4>Add an appointment</h4><label>Job or appointment<input name="title" maxlength="160" required placeholder="Site visit, job or time off"></label><label>Starts<input name="start" type="datetime-local" required></label><label>Ends<input name="end" type="datetime-local" required></label><small></small><p><button>Save appointment</button> <button type="button" data-cancel hidden>Cancel edit</button></p></form><p role="status"></p>';
 app.querySelector('#trader-map').before(panel);
 const get=s=>panel.querySelector(s),form=get('form'),status=get('[role=status]'),grid=get('.calendar-grid');
 form.querySelector('small').textContent='Times shown in '+Intl.DateTimeFormat().resolvedOptions().timeZone;
 const now=new Date();
 let day=new Date(now.getFullYear(),now.getMonth(),now.getDate()),rows=[],revision=0,editing=null;
 function reset(){
   editing=null;form.reset();get('h4').textContent='Add an appointment';get('[data-cancel]').hidden=true;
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
   grid.replaceChildren();
   for(const name of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){const el=document.createElement('small');el.textContent=name;grid.append(el)}
   for(let i=0;i<(first.getDay()+6)%7;i++)grid.append(document.createElement('span'));
   for(let i=1;i<=new Date(y,m+1,0).getDate();i++){
     const date=new Date(y,m,i),count=rows.filter(r=>overlaps(r,date)).length;
     const b=button(i+(count?' •':''),()=>{day=date;reset();draw()});
     b.setAttribute('aria-label',date.toDateString()+', '+count+' appointments');b.setAttribute('aria-pressed',String(i===day.getDate()));grid.append(b);
   }
   get('h3').textContent=day.toLocaleDateString('en-GB',{dateStyle:'full'});
   const agenda=get('.agenda');agenda.replaceChildren();
   for(const r of rows.filter(r=>overlaps(r,day))){
     const card=document.createElement('article'),title=document.createElement('strong'),time=document.createElement('p');
     title.textContent=r.title;const fmt=v=>new Date(v).toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short'});time.textContent=fmt(r.starts_at)+' – '+fmt(r.ends_at);
     card.append(title,time,button('Edit',()=>{editing=r.id;form.elements.title.value=r.title;form.elements.start.value=localTime(new Date(r.starts_at));form.elements.end.value=localTime(new Date(r.ends_at));get('h4').textContent='Edit appointment';get('[data-cancel]').hidden=false;form.elements.title.focus()}),button('Remove',async()=>{if(!confirm('Remove this appointment?'))return;try{await run(table().delete().eq('id',r.id).eq('trader_id',user.id).select('id').single());reset();await refresh()}catch(e){status.textContent=e.message}}));agenda.append(card);
   }
   if(!agenda.children.length)agenda.textContent='No appointments for this day.';
 }
 const table=()=>client.from('trader_calendar_entries');
 async function refresh(){
   const token=++revision,y=day.getFullYear(),m=day.getMonth();
   rows=[];draw();status.textContent='Loading calendar…';
   try{const data=await run(table().select('id,title,starts_at,ends_at').eq('trader_id',user.id).lt('starts_at',new Date(y,m+1,1).toISOString()).gt('ends_at',new Date(y,m,1).toISOString()).order('starts_at'));if(token===revision){rows=data;draw();status.textContent=''}}catch(e){if(token===revision){get('.agenda').textContent='';status.textContent=e.message}}
 }
 function move(date){day=date;reset();refresh()}
 get('[data-prev]').onclick=()=>move(new Date(day.getFullYear(),day.getMonth()-1,1));
 get('[data-next]').onclick=()=>move(new Date(day.getFullYear(),day.getMonth()+1,1));
 get('[data-today]').onclick=()=>{const d=new Date();move(new Date(d.getFullYear(),d.getMonth(),d.getDate()))};
 get('[data-cancel]').onclick=reset;
 form.onsubmit=async e=>{e.preventDefault();const start=new Date(form.elements.start.value),end=new Date(form.elements.end.value),title=form.elements.title.value.trim();
 if(!title||!(end>start)){status.textContent='Enter an appointment name and an end time after the start.';return}
 const save=form.querySelector('button');save.disabled=true;
 try{const data={title,starts_at:start.toISOString(),ends_at:end.toISOString()};await run((editing?table().update(data).eq('id',editing).eq('trader_id',user.id):table().insert({...data,trader_id:user.id})).select('id').single());day=new Date(start.getFullYear(),start.getMonth(),start.getDate());reset();await refresh()}catch(err){status.textContent=err.message}finally{save.disabled=false}};
 reset();refresh();
}