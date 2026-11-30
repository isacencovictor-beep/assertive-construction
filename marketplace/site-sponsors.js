export function mountSponsors(app,client,user,admin){
 const panel=document.createElement('section');panel.id='sponsors';
 panel.innerHTML='<h2>Sponsored placements</h2><div class="ads"></div><details><summary class="revise-quote">Advertise with Assertive</summary><p>Promote your construction business here. Assertive will contact you to agree a price and campaign dates.</p></details><p role="status"></p>';
 app.append(panel);
 const ads=panel.querySelector('.ads'),details=panel.querySelector('details'),status=panel.querySelector('[role=status]');
 const node=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;return el};
 const run=async q=>{const {data,error}=await q;if(error)throw error;return data};
 async function loadAds(){
 const rows=await run(client.rpc('current_sponsors'));ads.replaceChildren();
 for(const r of rows){const url=new URL(r.website);if(url.protocol!=='https:')continue;const card=document.createElement('article'),link=node('a','Visit '+r.business);link.href=url.href;link.target='_blank';link.rel='sponsored noopener noreferrer';card.append(node('small','Advertisement'),node('h3',r.business),node('p',r.message),link);ads.append(card)}
 }
 if(user){
 const form=document.createElement('form');form.innerHTML='<label>Business name<input name="business" required maxlength="90"></label><label>Advert text<textarea name="message" required maxlength="220"></textarea></label><label>Website<input type="url" name="website" placeholder="https://" required maxlength="2048"></label><label>Contact email<input type="email" name="contact_email" required></label><button>Request a paid placement</button>';details.append(form);
 form.onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const data=Object.fromEntries(new FormData(form));const url=new URL(data.website);if(url.protocol!=='https:'||url.username||url.password)throw Error('Enter an HTTPS business website.');await run(client.from('site_sponsorships').insert(data));form.reset();status.textContent='Request sent. Assertive can contact you at the email you provided.';if(admin)await manage()}catch(err){status.textContent=err.message}finally{b.disabled=false}};
 }else details.append(node('p','Sign in or create an account above to request a placement.'));
 const queue=document.createElement('div');
 async function manage(){
 const rows=await run(client.from('site_sponsorships').select('*').order('created_at',{ascending:false}));queue.replaceChildren(node('h3','Manage advertising'));
 if(!rows.length)queue.append(node('p','No placement requests yet.'));
 for(const r of rows){const card=document.createElement('article');card.append(node('h4',r.business),node('p',r.message),node('p',r.website),node('p',r.contact_email));
 const active=r.live_until&&new Date(r.live_until)>new Date();
 card.append(node('p',active?'Live until '+new Date(r.live_until).toLocaleString():r.live_until?'Expired':'Offline'));
 const form=document.createElement('form');form.innerHTML='<label>Payment received (£)<input type="number" name="amount" min="0.01" step="0.01" required></label><label>Display until<input type="datetime-local" name="end" required></label><button>Confirm payment and publish</button>';
 form.onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const end=new Date(form.elements.end.value);if(end<=new Date())throw Error('Choose a future end date.');await run(client.from('site_sponsorships').update({paid_gbp:Number(form.elements.amount.value),live_until:end.toISOString()}).eq('id',r.id).select('id').single());await Promise.all([loadAds(),manage()])}catch(err){status.textContent=err.message}finally{b.disabled=false}};
 card.append(form);if(active){const stop=node('button','Take advert offline');stop.onclick=async()=>{try{await run(client.from('site_sponsorships').update({live_until:null}).eq('id',r.id).select('id').single());await Promise.all([loadAds(),manage()])}catch(err){status.textContent=err.message}};card.append(stop)}queue.append(card)}
 }
 if(admin){panel.append(queue);manage().catch(e=>status.textContent=e.message)}
 loadAds().catch(e=>status.textContent=e.message);
}