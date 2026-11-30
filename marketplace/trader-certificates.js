export function mountCertificates(app,client,user){
 const panel=document.createElement('section');panel.id='trader-certificates';
 panel.innerHTML='<h2>My certificates</h2><form><label>Upload certificates<input type="file" multiple required accept=".pdf,.jpg,.jpeg,.png,.webp"></label><p>Private to your trader account. Select PDFs or photos, up to 20 MiB each.</p><button>Upload certificates</button></form><p role="status"></p><div class="certificate-list"></div>';
 app.querySelector('#trader-profile').after(panel);
 const bucket=client.storage.from('trader-certificates'),form=panel.querySelector('form'),input=form.querySelector('input'),status=panel.querySelector('[role=status]'),list=panel.querySelector('.certificate-list');
 const types={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
 const display=name=>name.slice(37);
 async function refresh(){
   const items=[];
   for(let offset=0;;offset+=100){
     const {data,error}=await bucket.list(user.id,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
     if(error)throw error;
     items.push(...data);
     if(data.length<100)break;
   }
   list.replaceChildren();
   for(const item of items.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))){
     const card=document.createElement('article'),title=document.createElement('h3'),view=document.createElement('button'),remove=document.createElement('button');
     title.textContent=display(item.name);view.textContent='Open certificate';remove.textContent='Remove';
     const path=user.id+'/'+item.name;
     view.onclick=async()=>{const tab=window.open('about:blank','_blank');if(!tab){status.textContent='Allow a new tab to open the certificate.';return}tab.opener=null;try{const {data,error}=await bucket.createSignedUrl(path,60);if(error)throw error;tab.location.replace(data.signedUrl)}catch(e){tab.close();status.textContent=e.message}};
     remove.onclick=async()=>{if(!confirm('Remove '+title.textContent+'?'))return;remove.disabled=true;try{const {error}=await bucket.remove([path]);if(error)throw error;await refresh();status.textContent='Certificate removed.'}catch(e){status.textContent=e.message}finally{remove.disabled=false}};
     card.append(title,view,' ',remove);list.append(card);
   }
   if(!items.length)list.textContent='No certificates uploaded yet.';
 }
 form.onsubmit=async e=>{
   e.preventDefault();const files=Array.from(input.files),btn=form.querySelector('button');btn.disabled=true;input.disabled=true;
   let uploaded=0;const failures=[];
   try{for(const file of files){
     try{const ext=file.name.split('.').pop().toLowerCase(),type=types[ext];
       if(!type||!file.size||file.size>20971520)throw Error('Choose a PDF, JPG, PNG or WebP up to 20 MiB.');
       const name=file.name.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(-160);
       status.textContent='Uploading '+file.name+'…';
       const {error}=await bucket.upload(user.id+'/'+crypto.randomUUID()+'-'+name,file,{contentType:type,upsert:false});
       if(error)throw error;uploaded++;
     }catch(err){failures.push(file.name+' — '+err.message)}
   }
   form.reset();await refresh();status.textContent=[uploaded+' uploaded.',...failures].join(' ');
   }catch(err){status.textContent=uploaded+' uploaded. '+err.message}finally{btn.disabled=false;input.disabled=false}
 };
 refresh().catch(e=>status.textContent=e.message);
}