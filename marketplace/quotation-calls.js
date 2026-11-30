export function mountCalls(client,app,user,quotes){
 const panel=document.createElement('aside');panel.className='call-panel';panel.hidden=true;document.body.append(panel);
 const state=document.createElement('span'),local=document.createElement('video'),remote=document.createElement('video'),actions=document.createElement('div');
 state.setAttribute('role','status');local.muted=true;local.setAttribute('muted','');for(const v of [local,remote]){v.autoplay=true;v.playsInline=true}remote.controls=true;panel.append(state,local,remote,actions);
 let active=null,disposed=false,polling=false;
 const rpc=async(name,args)=>{const {data,error}=await client.rpc(name,args);if(error)throw error;return data};
 function button(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b}
 function reset(message=''){const a=active;active=null;a?.stream?.getTracks().forEach(t=>t.stop());a?.pc?.close();local.srcObject=null;remote.srcObject=null;actions.replaceChildren();state.textContent=message;panel.hidden=!message;if(message)button(actions,'Dismiss',()=>reset());}
 async function end(message='Call ended.'){const id=active?.id;reset(message);if(id)await rpc('end_quote_call',{cid:id}).catch(()=>{});}
 async function negotiate(a,row){
   try{
    actions.replaceChildren();button(actions,'End call',()=>end());state.textContent='Connecting '+a.kind+' call…';panel.hidden=false;
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:a.kind==='video'});
    if(active!==a){stream.getTracks().forEach(t=>t.stop());return}
    a.stream=stream;local.srcObject=stream;local.hidden=a.kind==='voice';
    const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});a.pc=pc;
    stream.getTracks().forEach(track=>pc.addTrack(track,stream));
    pc.ontrack=e=>{remote.srcObject=e.streams[0];remote.play().catch(()=>{});};
    pc.onconnectionstatechange=()=>{if(active!==a)return;if(pc.connectionState==='connected')state.textContent='Connected · '+a.kind+' call';if(pc.connectionState==='failed')end('Connection failed. Try a different network.');};
    if(row)await pc.setRemoteDescription({type:'offer',sdp:row.offer});
    await pc.setLocalDescription(row?await pc.createAnswer():await pc.createOffer());
    await new Promise(resolve=>{const timer=setTimeout(resolve,3500);pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve()}};if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve()}});
    if(active!==a)return;
    if(row){await rpc('answer_quote_call',{cid:a.id,sdp:pc.localDescription.sdp});a.answered=true}
    else{const id=await rpc('start_quote_call',{qid:a.quote,mode:a.kind,sdp:pc.localDescription.sdp});if(active!==a){await rpc('end_quote_call',{cid:id});return}a.id=id;state.textContent='Calling… waiting for an answer.'}
   }catch(err){if(active===a)await end(err.message||'Camera or microphone unavailable.')}
 }
 for(const card of app.querySelectorAll('[data-call-quote]')){
   const q=quotes.find(item=>item.id===card.dataset.callQuote);
   if(!q||!['submitted','accepted'].includes(q.status))continue;
   for(const kind of ['voice','video'])button(card,kind==='video'?'Video call':'Voice call',()=>{if(active){panel.hidden=false;return}active={kind,quote:q.id,start:Date.now()};negotiate(active,null)});
 }
 async function poll(){
   if(disposed||polling)return;polling=true;
   try{
    const a=active;
    if(a?.id){
      const {data:r,error}=await client.from('quote_calls').select('ended,answer').eq('id',a.id).maybeSingle();
      if(disposed||a!==active||error)return;
      if(!r||r.ended){reset('Call ended.');return}
      if(r.answer&&a.pc&&a.pc.signalingState==='have-local-offer'){await a.pc.setRemoteDescription({type:'answer',sdp:r.answer});a.answered=true}
      if(!a.answered&&Date.now()-a.start>75000)await end('Call timed out.');
    }else if(!a){
      const {data}=await client.from('quote_calls').select('*').eq('recipient',user.id).eq('ended',false).is('answer',null).gt('created_at',new Date(Date.now()-70000).toISOString()).order('created_at',{ascending:false}).limit(1);
      const r=data?.[0];if(disposed||active||!r)return;
      active={id:r.id,kind:r.kind,start:Date.parse(r.created_at)};panel.hidden=false;state.textContent='Incoming '+r.kind+' call about your quotation';actions.replaceChildren();button(actions,'Answer',()=>negotiate(active,r));button(actions,'Decline',()=>end('Call declined.'));
    }
   }catch{if(active)await end('Call connection interrupted.')}finally{polling=false}
 }
 const timer=setInterval(poll,3000);poll();
 return ()=>{disposed=true;clearInterval(timer);end('');panel.remove()};
}