export const levelFor=xp=>1+Math.floor(xp/300);
export function tally(history){
 const skills=new Map();
 for(const job of history)skills.set(job.work_type,(skills.get(job.work_type)||0)+100);
 return {xp:history.length*100,skills};
}
export async function mountGuild(app,client,user,role,jobs,quotes){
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
 const history=[];for(let offset=0;;offset+=500){const {data,error}=await client.from('finished_job_history').select('job_id,work_type').eq('trader_id',user.id).order('job_id').range(offset,offset+499);if(error)throw error;history.push(...data);if(data.length<500)break}
 if(!panel.isConnected)return;
 const {xp,skills}=tally(history);body.replaceChildren();
 const meter=(label,value)=>{const wrap=el('div','');wrap.className='guild-meter';wrap.append(el('strong',label+' · Level '+levelFor(value)),el('span',value+' XP'));const bar=document.createElement('progress');bar.max=300;bar.value=value%300;bar.setAttribute('aria-label',label+' progress towards next level');wrap.append(bar,el('small',(300-value%300)+' XP to next level'));return wrap};
 body.append(meter('Trader',xp),el('p','Earn 100 XP per customer-confirmed job, in the trade completed. Every 300 XP unlocks a level.'));
 body.append(el('h3','Trade skills'));if(!skills.size)body.append(el('p','Your first confirmed job unlocks its trade skill.'));
 for(const [skill,value] of [...skills].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])))body.append(meter(skill,value));
 body.append(el('h3','Quest log'));quest('Submit a quotation',quotes.some(q=>q.trader_id===user.id),'#opportunities');quest('Finish your first job',history.length>0,'#finished-work');
 body.append(el('h3','Achievements'));for(const [name,count,goal] of [['First finish',history.length,1],['Multi-trade',skills.size,3],['Ten jobs completed',history.length,10]]){const badge=el('span',(count>=goal?'★ ':'☆ ')+name+' · '+Math.min(count,goal)+'/'+goal);badge.className='guild-badge';body.append(badge)}
 }catch(e){body.textContent='Trade record unavailable. '+e.message}
}