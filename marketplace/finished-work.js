export async function mountHistory({app,client,run,action,escape,user,trader,buyer,quotes,jobs,render}) {
  const panel=document.createElement('section');
  panel.id='finished-work';
  panel.innerHTML='<h2>Finished jobs and customer reviews</h2><div class="history-body" aria-live="polite">Loading history…</div>';
  if(trader){
    panel.querySelector('h2').textContent='My job history';
    app.querySelector('.dashboard-menu ~ .grid').after(panel);
  }else{
    app.querySelector('#quotation-list').before(panel);
  }
  const body=panel.querySelector('.history-body');
  try {
    const directory=trader?[{trader_id:user.id,trader_name:'Your finished jobs'}]:await run(client.rpc('history_trader_directory'));
    if(!panel.isConnected)return;
    body.replaceChildren();
    const picker=document.createElement('select');
    for(const person of directory)picker.add(new Option(person.trader_name,person.trader_id));
    if(buyer){
      const label=document.createElement('label');label.append('Choose a trader',picker);body.append(label);
    }
    const list=document.createElement('div');list.className='finished-jobs';body.append(list);
    async function refresh(){
      const id=picker.value;
      if(!id){list.textContent='No traders yet.';return}
      list.textContent='Loading finished jobs…';
      try{
        const rows=await run(client.from('finished_job_history').select('work_type,finished_on,stars,feedback').eq('trader_id',id).order('finished_on',{ascending:false}));
        if(picker.value!==id)return;
        list.innerHTML=rows.map(r=>'<article><strong>'+escape(r.work_type)+'</strong><p>Completed '+escape(r.finished_on)+'</p><p>'+ (r.stars?escape(r.stars)+' / 5 stars'+(r.feedback?' · '+escape(r.feedback):''):'Awaiting customer review')+'</p></article>').join('')||'<p>No customer-confirmed jobs yet.</p>';
      }catch(e){if(picker.value===id)list.textContent=e.message}
    }
    picker.onchange=refresh;await refresh();
    if(!buyer||!panel.isConnected)return;
    for(const q of quotes){
      const card=app.querySelector('[data-call-quote="'+q.id+'"]');
      if(!card)continue;
      const link=document.createElement('button');link.type='button';link.textContent='View trader’s finished jobs';
      link.onclick=()=>{picker.value=q.trader_id;refresh();panel.scrollIntoView()};card.append(link);
      if(q.status!=='accepted'||!jobs.some(j=>j.id===q.job_id&&j.owner_id===user.id))continue;
      const form=document.createElement('form');
      form.innerHTML='<h3>Finished work</h3><label><input type="checkbox" required> I confirm this trader has finished my job.</label><label>Customer rating<select name="stars"><option value="">Leave a review later</option>'+[5,4,3,2,1].map(n=>'<option value="'+n+'">'+n+' / 5</option>').join('')+'</select></label><label>Review highlight<select name="feedback"><option value="">Choose a highlight (optional)</option>'+['Good workmanship','Good communication','Finished on time','Room for improvement'].map(s=>'<option>'+s+'</option>').join('')+'</select></label><button>Save completion and review</button><p role="status"></p>';
      form.onsubmit=action(async d=>{
        if(d.get('feedback')&&!d.get('stars'))throw Error('Choose a star rating for your review.');
        await run(client.rpc('confirm_finished_work',{p_quote:q.id,p_stars:Number(d.get('stars'))||null,p_feedback:d.get('feedback')||null}));
        picker.value=q.trader_id;await refresh();form.querySelector('[role=status]').textContent='Saved to this trader’s finished jobs.';
      });card.append(form);
    }
  }catch(e){body.textContent=e.message}
}