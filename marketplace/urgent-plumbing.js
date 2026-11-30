export function mountUrgent(app,client,user,trader,run,categories){
 const panel=document.createElement('section');
 panel.id='urgent-plumbing';panel.style.borderTop='4px solid #a52a22';
 app.querySelector('.dashboard-menu').after(panel);
 if(!trader){
 panel.innerHTML='<details><summary class="revise-quote" style="background:#982b20">Emergency call-out</summary><form><p>Choose the trade you need. Available traders in that postcode district will receive an in-app alert. A response is not guaranteed.</p><label>Which trade do you need?<select name="trade" required><option value="">Choose a trade</option></select></label><label>Postcode district<input required maxlength="4" name="district" placeholder="e.g. NN11"></label><label>What needs urgent attention?<textarea required maxlength="1000" name="issue" placeholder="For example, water is leaking under the kitchen sink."></textarea></label><button>Post job and alert traders</button></form><p role="status"></p></details>';
 const form=panel.querySelector('form');for(const c of categories)form.elements.trade.add(new Option(c.name,c.id));let id=crypto.randomUUID();form.oninput=()=>{id=crypto.randomUUID()};
 form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('button'),status=panel.querySelector('[role=status]');btn.disabled=true;
 try{const n=await run(client.rpc('request_urgent_trade',{p_trade:Number(form.elements.trade.value),p_id:id,p_district:form.elements.district.value,p_issue:form.elements.issue.value}));status.textContent=n?'Job posted. In-app alerts sent to '+n+' local trader'+(n===1?'':'s')+'.':'Job posted. No available traders matched this trade and district.';form.reset();id=crypto.randomUUID()}catch(err){status.textContent=err.message}finally{btn.disabled=false}};return;
 }
 panel.innerHTML='<h2>Emergency job alerts</h2><div aria-live="polite"></div>';
 const list=panel.querySelector('div');async function refresh(){
 try{const alerts=await run(client.from('urgent_plumbing_alerts').select('request_id,trade_name,description,postcode,created_at').eq('trader_id',user.id).gt('created_at',new Date(Date.now()-86400000).toISOString()).order('created_at',{ascending:false}));
 list.replaceChildren();for(const a of alerts){const card=document.createElement('article'),label=document.createElement('strong'),body=document.createElement('p'),link=document.createElement('a');label.textContent='Urgent '+a.trade_name+' · '+a.postcode;body.textContent=a.description;link.textContent='View job and quote';link.href='#job-'+a.request_id;link.onclick=async e=>{const target=document.getElementById('job-'+a.request_id);if(target){target.hidden=false;return}e.preventDefault();location.hash=link.hash;location.reload()};card.append(label,body,link);list.append(card)}if(!alerts.length)list.textContent='No call-outs in the past 24 hours.';
 }catch(err){list.textContent=err.message}}
 async function tick(){if(!panel.isConnected)return;if(!document.hidden)await refresh();if(panel.isConnected)setTimeout(tick,30000)}tick();
}