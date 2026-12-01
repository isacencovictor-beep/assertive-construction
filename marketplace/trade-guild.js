export const levelFor=xp=>1+Math.floor(xp/300);
export function tally(history){
 const skills=new Map();
 for(const job of history)skills.set(job.work_type,(skills.get(job.work_type)||0)+100);
 return {xp:history.length*100,skills};
}
export function professionRecord(history){
 const counts=new Map();
 for(const job of history){
   if(Number(job.stars)<4||job.stars==null)continue;
   const trade=job.work_type.trim().toLowerCase();
   counts.set(trade,(counts.get(trade)||0)+1);
 }
 const successes=Array.from(counts.values()).reduce((sum,n)=>sum+n,0);
 return {counts,successes,rank:1+Math.floor((successes+5*counts.size)/10)};
}
export function kitchenSteps(counts,notes){
 const steps=[
 {label:'Kitchen installation',trade:'kitchen fitting',goal:1},
 {label:'Plumbing',trade:'plumbing',goal:1},
 {label:'Basic electrical coordination',key:'kitchen-electrical',description:'Record a training or project example and what you learned about coordinating with the electrician.'},
 {label:'Basic gas coordination',key:'kitchen-gas',description:'Record a training or project example and what you learned about coordinating with the gas specialist.'},
 {label:'Decorating and finishing',trade:'painting and decorating',goal:1},
 {label:'Kitchen Inspector experience',trade:'kitchen fitting',goal:101}
 ];
 let open=true;
 return steps.map(step=>{
 const count=step.trade?(counts.get(step.trade)||0):Number(notes.has(step.key));
 const unlocked=open&&count>=(step.goal||1);
 const row={...step,count,open,unlocked,description:step.description||('Customer-confirmed '+step.trade+' work rated four or five stars.')};
 open=unlocked;return row;
 });
}
export async function mountGuild(app,client,user,role,jobs,quotes,categories){
 const trader=role==='trader',panel=document.createElement('section');panel.id='guild';
 panel.className='guild-panel';app.querySelector('.dashboard-menu').after(panel);
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
 panel.append(el('h2',trader?'Trade guild':'Project quest log'));
 const body=document.createElement('div');panel.append(body);
 const quest=(title,complete,anchor)=>{const link=el('a',(complete?'✓ ':'◇ ')+title);link.href=anchor;link.className='guild-quest';body.append(link)};
 if(!trader){
 const mine=jobs.filter(j=>j.owner_id===user.id),ids=new Set(mine.map(j=>j.id)),received=quotes.filter(q=>ids.has(q.job_id));
 quest('Post a real job',mine.length>0,'#job');quest('Receive your first quotation',received.length>0,'#quotation-list');quest('Agree a quotation',received.some(q=>q.status==='accepted'),'#quotation-list');return;
 }
 body.textContent='Loading trade record…';
 try{
 const history=[];for(let offset=0;;offset+=500){const {data,error}=await client.from('finished_job_history').select('job_id,work_type,stars').eq('trader_id',user.id).order('job_id').range(offset,offset+499);if(error)throw error;history.push(...data);if(data.length<500)break}
 if(!panel.isConnected)return;
 const {data:entries,error:logError}=await client.from('trader_learning_log').select('skill,reflection').eq('trader_id',user.id);
 if(logError)throw logError;
 const notes=new Map(entries.map(e=>[e.skill,e.reflection]));
 const {xp,skills}=tally(history);body.replaceChildren();
 const meter=(label,value)=>{const wrap=el('div','');wrap.className='guild-meter';wrap.append(el('strong',label+' · Level '+levelFor(value)),el('span',value+' XP'));const bar=document.createElement('progress');bar.max=300;bar.value=value%300;bar.setAttribute('aria-label',label+' progress towards next level');wrap.append(bar,el('small',(300-value%300)+' XP to next level'));return wrap};
 body.append(meter('Trader',xp),el('p','Earn 100 XP per customer-confirmed job, in the trade completed. Every 300 XP unlocks a level.'));
 const professions=document.createElement('section');professions.id='guild-professions';professions.style.cssText='background:#173d38;color:inherit;border-color:#7d967f';
 const record=professionRecord(history);
 professions.append(el('h3','Professions'),el('strong','Guild rank '+record.rank),el('p',record.successes+' jobs rated 4 or 5 stars across '+record.counts.size+' trades. Earn one rank point per such job and five extra points for each distinct trade demonstrated. Every ten points raises your guild rank.'));
 const label=el('label','Explore a profession'),picker=document.createElement('select'),result=el('div','');
 const names=[...new Set(['Kitchen fitting',...categories.map(c=>c.name),...skills.keys()])];
 for(const name of names)picker.add(new Option(name,name));
 function achievementMeter(name,count,goal,unit){
   const row=el('div','');row.className='guild-meter';
   const earned=Math.min(count,goal),left=goal-earned;
   const bar=document.createElement('progress');bar.max=goal;bar.value=earned;bar.setAttribute('aria-label',name);
   row.append(el('strong',(left?'☆ ':'★ ')+name),el('span',earned+' / '+goal),bar,el('small',left?left+' more '+unit+(left===1?'':'s')+' to unlock':'Unlocked'));
   return row;
 }
 function showProfession(){
   const name=picker.value,n=record.counts.get(name.toLowerCase())||0;
   const title=name.toLowerCase()==='kitchen fitting'?'Kitchen Inspector':name+' Inspector';
   if(name.toLowerCase()==='kitchen fitting'){
     const steps=kitchenSteps(record.counts,notes),done=steps.filter(step=>step.unlocked).length;
     result.replaceChildren(achievementMeter(title,done,steps.length,'skill step'),el('p','Your skill log opens each step in order. Earlier work still counts when you reach that step.'));
     const log=document.createElement('ol');log.id='guild-skill-log';
     for(const step of steps){
       const item=document.createElement('li');
       item.append(el('strong',step.label+' · '+(step.unlocked?'Unlocked':step.open?'Current step':'Locked')),el('p',step.description));
       if(step.trade){const progress=document.createElement('progress');progress.max=step.goal;progress.value=Math.min(step.count,step.goal);progress.setAttribute('aria-label',step.label);item.append(progress,el('span',' '+Math.min(step.count,step.goal)+' / '+step.goal))}
       if(step.key&&(step.open||step.unlocked)){
         const form=document.createElement('form'),label=el('label','Learning note'),input=document.createElement('textarea'),button=el('button','Save learning note'),status=el('p','');
         input.required=true;input.minLength=10;input.maxLength=1200;input.value=notes.get(step.key)||'';label.append(input);form.append(label,button,status);
         form.onsubmit=async e=>{e.preventDefault();button.disabled=true;try{const reflection=input.value.trim();if(reflection.length<10)throw Error('Write at least 10 characters.');const {error}=await client.from('trader_learning_log').upsert({trader_id:user.id,skill:step.key,reflection},{onConflict:'trader_id,skill'});if(error)throw error;notes.set(step.key,reflection);showProfession()}catch(err){status.textContent=err.message}finally{button.disabled=false}};item.append(form);
       }
       log.append(item);
     }
     result.append(log);
   }else result.replaceChildren(achievementMeter(title,n,101,'highly rated '+name.toLowerCase()+' job'));
 }
 picker.onchange=showProfession;label.append(picker);result.setAttribute('aria-live','polite');professions.append(label,result,el('small','Inspector is an in-app achievement based on customer reviews.'));showProfession();body.append(professions);
 body.append(el('h3','Trade skills'));if(!skills.size)body.append(el('p','Your first confirmed job unlocks its trade skill.'));
 for(const [skill,value] of [...skills].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])))body.append(meter(skill,value));
 body.append(el('h3','Quest log'));quest('Submit a quotation',quotes.some(q=>q.trader_id===user.id),'#opportunities');quest('Finish your first job',history.length>0,'#finished-work');
 body.append(el('h3','Achievements'));
 const fiveStar=history.filter(job=>Number(job.stars)===5).length;
 for(const [name,count,goal,unit] of [
   ['First finish',history.length,1,'confirmed job'],['Ten jobs completed',history.length,10,'confirmed job'],
   ['Site regular',history.length,25,'confirmed job'],['Seasoned trader',history.length,50,'confirmed job'],
   ['Century of work',history.length,100,'confirmed job'],['Multi-trade',skills.size,3,'distinct trade'],
   ['Versatile craftsperson',skills.size,5,'distinct trade'],['Customer favourite',fiveStar,5,'five-star review'],
   ['Five-star veteran',fiveStar,25,'five-star review'],['Consistent quality',record.successes,50,'highly rated job']
 ])body.append(achievementMeter(name,count,goal,unit));
 }catch(e){body.textContent='Trade record unavailable. '+e.message}
}