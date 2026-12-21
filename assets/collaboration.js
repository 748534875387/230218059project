const collabFields=()=>({Comment:t('Yorum','Comment'),Attachment:t('Dosya','File'),Assignee:t('Sorumlu','Assignee'),Status:t('Durum','Status'),Sprint:'Sprint',Priority:t('Öncelik','Priority'),Deadline:t('Son tarih','Deadline')});
const isPost=e=>e.Field==='Comment'||e.Field==='Attachment';
function discussionCounts(task){
  const posts=(task.Activity||[]).filter(isPost);
  const files=posts.filter(e=>e.FileID).length;
  return posts.length?[posts.length-files?t((posts.length-files)+' yorum',(posts.length-files)+' comments'):'',files?t(files+' dosya',files+' files'):''].filter(Boolean).join(' · '):'';
}
function discussionLabel(task){
  return [t('Yorumlar ve dosyalar','Comments and files'),discussionCounts(task)].filter(Boolean).join(' · ');
}
function popup(title){
  const box=document.createElement('dialog');
  box.className='collab';
  box.innerHTML='<h2><span>'+esc(title)+'</span><button type="button" aria-label="'+t('Kapat','Close')+'">×</button></h2>';
  document.body.append(box);
  box.querySelector('button').onclick=()=>box.close();
  box.onclose=()=>box.remove();
  return box;
}
const postTime=e=>new Date(e.At).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'});
function demoPost(post){
  const data=JSON.parse(sessionStorage.getItem(demoKey));
  const task=data.sprints.flatMap(s=>s.Tasks).find(a=>a.ID===post.TaskID);
  const At=new Date().toISOString(),Author=post.Author,events=[];
  if(post.Text)events.push({At,Author,Field:'Comment',After:post.Text});
  if(post.Data)events.push({At,Author,Field:'Attachment',After:post.Filename,FileID:crypto.randomUUID(),Data:post.Data,Size:atob(post.Data).length});
  (task.Activity??=[]).push(...events);
  try{sessionStorage.setItem(demoKey,JSON.stringify(data))}
  catch{throw Error(t('Demo depolama alanı dolu.','Demo storage is full.'))}
  return events;
}
let refreshInbox=()=>{};
async function openThread(task){
  const box=popup(taskRef(task)+' · '+task.Title);
  const key=demoActive?'demo.author':'track.author';
  const store=demoActive?sessionStorage:localStorage;
  box.insertAdjacentHTML('beforeend',`
    <div class="thread"></div>
    <form>
    <div class="postFields"><label>${t('Görünen ad','Display name')}<input required maxlength="70" list="authors" value="${esc(access.User||store.getItem(key))}" ${access.User?'readonly':''} name="author"></label>
    <datalist id="authors"></datalist>
    <label>${t('@ Ekip üyesi ekle','@ Mention teammate')}<select><option value="">${t('Üye seçin','Select member')}</option></select></label></div>
    <textarea maxlength="2000" rows="3" aria-label="${t('Yorum','Comment')}" placeholder="${t('Yorum yazın…','Write a comment…')}"></textarea>
    <label>${t('Dosya ekle','Attach file')} · ${demoActive?1:5} MB
    <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md,.csv,.docx,.xlsx,.json"></label>
    <small>PNG · JPG · WebP · PDF · TXT · MD · CSV · DOCX · XLSX · JSON</small>
    <p role="alert"></p><button>${t('Paylaş','Post')}</button></form>`);
  const form=box.querySelector('form'),list=box.querySelector('.thread'),input=form.querySelector('textarea'),pick=form.querySelector('select');
  const alert=form.querySelector('[role=alert]');
  let names=[];
  function render(){
    list.replaceChildren();
    const posts=(task.Activity||[]).filter(isPost);
    if(!posts.length)list.textContent=t('Henüz yorum veya dosya yok.','No comments or files yet.');
    for(const e of posts){
      const row=document.createElement('article');
      row.innerHTML='<b>'+esc(e.Author)+'</b><time>'+postTime(e)+'</time>';
      if(e.FileID){
        const a=document.createElement('a');
        a.download=e.After;
        a.href=demoActive?'data:application/octet-stream;base64,'+e.Data:'/api/discussion?file='+encodeURIComponent(e.FileID);
        a.textContent='↓ '+e.After+' · '+Math.ceil(e.Size/1024)+' KB';
        row.append(a);
      }else{
        const p=document.createElement('p');
        let rest=e.After;
        while(rest.includes('@')){
          const at=rest.indexOf('@');
          p.append(rest.slice(0,at));
          rest=rest.slice(at+1);
          const name=names.find(n=>rest.startsWith(n));
          if(name){
            const mark=document.createElement('strong');
            mark.textContent='@'+name;
            p.append(mark);
            rest=rest.slice(name.length);
          }else p.append('@');
        }
        p.append(rest);
        row.append(p);
      }
      list.append(row);
    }
    list.scrollTop=list.scrollHeight;
  }
  if(!canWrite())form.remove();
  const receive=({detail})=>{
    const fresh=detail.flatMap(s=>s.Tasks||[]).find(a=>a.ID===task.ID);
    if(fresh&&(fresh.Activity||[]).length>(task.Activity||[]).length){
      task.Activity=fresh.Activity;render();
    }
  };
  window.addEventListener('freshTasks',receive);
  box.addEventListener('close',()=>window.removeEventListener('freshTasks',receive));
  box.showModal();
  render();
  pick.onchange=()=>{
    if(pick.value)input.setRangeText((input.selectionStart?' ':'')+'@'+pick.value+' ',input.selectionStart,input.selectionEnd,'end');
    pick.value='';
    input.focus();
  };
  form.onsubmit=async ev=>{
    ev.preventDefault();
    if(!canWrite())return;
    const Author=form.elements.author.value.trim(),Text=input.value.trim(),file=form.querySelector('[type=file]').files[0];
    if(!Author||(!Text&&!file)){alert.textContent=t('Ad ve bir yorum veya dosya gerekli.','Enter a name and a comment or file.');return}
    if(file&&(!file.size||file.size>(demoActive?1:5)*1048576||new TextEncoder().encode(file.name).length>255||!(/\.(png|jpe?g|webp|pdf|txt|md|csv|docx|xlsx|json)$/i.test(file.name)))){
      alert.textContent=t('Dosya türünü, adını ve boyutunu kontrol edin.','Check file type, name and size.');return
    }
    form.inert=true;
    alert.textContent='';
    try{
      const post={Author,Text,TaskID:task.ID};
      if(file){
        post.Filename=file.name;
        post.Data=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result.split(',')[1]);
          reader.onerror=()=>reject(reader.error);
          reader.readAsDataURL(file);
        });
      }
      const events=demoActive?demoPost(post):await api('discussion',{Post:post});
      (task.Activity??=[]).push(...events);
      store.setItem(key,Author);
      input.value='';
      form.querySelector('[type=file]').value='';
      render();
      window.dispatchEvent(new CustomEvent('discussion',{detail:task}));
      refreshInbox();
    }catch(err){alert.textContent=err.message}
    finally{form.inert=false}
  };
  try{
    const [team,items]=await Promise.all([api('team'),api('sprints')]);
    names=team.map(m=>m.Name).sort((a,b)=>b.length-a.length);
    for(const n of names){
      pick.add(new Option(n,n));
      box.querySelector('datalist').append(new Option(n,n));
    }
    const fresh=items.flatMap(s=>s.Tasks||[]).find(a=>a.ID===task.ID);
    if(fresh&&(fresh.Activity||[]).length>(task.Activity||[]).length)task.Activity=fresh.Activity;
    render();
  }catch(err){alert.textContent=err.message}
}

function setupInbox(){
  const label=t('Bildirimler','Notifications');
  const bell=document.createElement('button');
  bell.id='inbox';
  bell.title=label;
  bell.setAttribute('aria-label',label);
  bell.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 20a2 2 0 0 0 4 0M5 10a7 7 0 1 1 14 0v4l2 3H3l2-3Z"/></svg><b></b>';
  $('.switches').prepend(bell);
  const store=demoActive?sessionStorage:localStorage;
  const key=(demoActive?'demo.read.':'track.read.')+access.User;
  const fields=collabFields();
  let entries=[],box,seen;
  function draw(){
    const count=entries.filter(x=>!seen.has(x.id)).length;
    bell.lastChild.textContent=count||'';
    if(!box?.open)return;
    const member=box.querySelector('select').value;
    const visible=entries.filter(({task,e,id})=>
      (!member||task.Assignee===member||e.Field==='Comment'&&e.After.includes('@'+member)||e.Field==='Assignee'&&e.After===member)
      &&(!box.querySelector('input').checked||!seen.has(id)));
    const list=box.querySelector('.alerts');
    list.replaceChildren();
    box.querySelector('.readAll').disabled=!visible.some(x=>!seen.has(x.id));
    function read(rows){
      for(const row of rows)seen.add(row.id);
      store.setItem(key,JSON.stringify([...seen].slice(-500)));
      draw();
    }
    box.querySelector('.readAll').onclick=()=>read(visible);
    if(!visible.length)list.textContent=t('Bildirim yok.','No notifications.');
    for(const row of visible){
      const {e,task,id,sprint}=row;
      const b=document.createElement('button');
      b.className=seen.has(id)?'':'unread';
      const value=({Status:taskStatuses(),Priority:priorityLabels()})[e.Field]?.[e.After]||e.After||'—';
      b.innerHTML=`<time>${postTime(e)}</time><small>${esc(sprint.Title)} · ${taskRef(task)}</small>
      <strong>${esc(task.Title)}</strong><span>${esc(e.Author?e.Author+' · ':'')}${fields[e.Field]} · ${esc(value)}</span>`;
      b.onclick=()=>{read([row]);openThread(task)};
      list.append(b);
    }
  }
  refreshInbox=async()=>{
    try{
      const items=await api('sprints');
      const rows=[];
      for(const sprint of items)for(const task of sprint.Tasks||[]){
        for(const [i,e] of (task.Activity||[]).entries()){
          if(!fields[e.Field])continue;
          rows.push({sprint,task,e,id:task.ID+'-'+i+'-'+e.At});
        }
      }
      entries=rows.sort((a,b)=>Date.parse(b.e.At)-Date.parse(a.e.At)).slice(0,500);
      seen=new Set(JSON.parse(store.getItem(key)||'[]'));
      if(store.getItem(key)===null){
        for(const x of entries)if(!isPost(x.e))seen.add(x.id);
        store.setItem(key,JSON.stringify([...seen]));
      }
      draw();
    }catch{
      if(box?.open)box.querySelector('.alerts').textContent=t('Bildirimler yüklenemedi.','Notifications unavailable.');
    }
  };
  bell.onclick=async()=>{
    box=popup(label);
    box.insertAdjacentHTML('beforeend',`<div class="alertTools">
      <select aria-label="${t('Üye','Member')}"><option value="">${t('Tüm ekip','Whole team')}</option></select>
      <label><input type="checkbox"> ${t('Okunmamış','Unread')}</label>
      <button class="secondary readAll">${t('Okundu işaretle','Mark visible as read')}</button></div><div class="alerts"></div>`);
    box.onchange=draw;
    box.showModal();
    await refreshInbox();
    for(const m of await api('team'))box.querySelector('select').add(new Option(m.Name,m.Name));
  };
  refreshInbox();
  if(demoActive)setInterval(()=>{if(!document.hidden)refreshInbox()},45000);
}
function seedDiscussion(data){
  const pick=(tr,en)=>data.english?en:tr;
  const tasks=data.sprints.flatMap(s=>s.Tasks);
  function add(id,minutes,Author,tr,en,file){
    const task=tasks.find(a=>a.ID==='demo-'+id);
    if(!task)return;
    const At=new Date(Date.now()-minutes*60000).toISOString();
    const event={At,Author,After:pick(tr,en),Field:'Comment',Sample:minutes};
    if(file){
      const Data=btoa(file[1]);
      Object.assign(event,{After:file[0],Field:'Attachment',Data,Size:file[1].length,FileID:'sample-'+minutes});
    }
    task.Activity.push(event);
    task.Activity.sort((a,b)=>Date.parse(a.At)-Date.parse(b.At));
  }
  add('14-0',55,'Mina Chen','@Mert Demir İlk yanıt kaybolduğunda aynı sipariş için iki tahsilat görüyorum.','@Mert Demir I see two charges for one order when the first response is lost.');
  add('14-0',54,'Mina Chen','','',['retry-trace.csv','time_ms,order,attempt,key,result\n0,842,1,A,timeout\n3200,842,2,B,charged\n4200,842,1,A,charged\n']);
  add('14-0',12,'Mert Demir','Anahtar artık siparişle saklanıyor. @Mina Chen Kesinti testini tekrar çalıştırabilir misin?','The key now persists with the order. @Mina Chen Could you rerun the network drop test?');
  add('14-1',86,'Ece Aydın','@Selin Yılmaz Fatura adresi farklıysa ikinci formu açalım.','@Selin Yılmaz Show the second form only when the billing address differs.');
  add('14-2',125,'Daniel Brooks','@Emre Kaya Son 7 günlük veriye göre 900 ms eşiği uygun görünüyor.','@Emre Kaya The last seven days suggest a 900 ms threshold.');
  add('14-2',124,'Daniel Brooks','','',['alerts.json','{"metric":"checkout.p95","threshold_ms":900,"window_min":5}']);
  add('14-3',9,'Mina Chen','@Mert Demir Teste geciken ilk yanıtı da ekliyorum.','@Mert Demir I am adding a delayed first response to the test.');
  add('15-0',300,'Kerem Şahin','@Emre Kaya Planlama öncesinde bağımlılıkları kontrol edelim.','@Emre Kaya Let’s check dependencies before planning.');
  add('80-0',480,'Emre Kaya','@Kerem Şahin Bir sonraki planlama için kabul ölçütlerini ekler misin?','@Kerem Şahin Could you add acceptance criteria for the next planning session?');
  data.edition=6;
}
