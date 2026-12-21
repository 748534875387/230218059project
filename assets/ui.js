document.documentElement.lang=en?'en':'tr';
const path=location.pathname, main=document.querySelector('main'), pages={'/':t('Genel bakış','Overview'),'/app':t('Sprintler','Sprints'),'/planning':t('Planlama','Planning'),'/analytics':t('Analitik','Analytics'),'/team':t('Ekip','Team'),'/chat':t('AI sohbet','AI chat'),'/mail':t('İletişim','Contact')};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
nav.innerHTML=Object.entries(pages).map(([p,n])=>'<a '+(path===p?'aria-current="page"':'')+' href="'+p+'">'+n+'</a>').join('');
lang.innerHTML=en?'TR / <b>ENG</b>':'<b>TR</b> / ENG';lang.onclick=()=>{localStorage.lang=en?'tr':'en';location.reload()};
faculty.textContent=t('MÜHENDİSLİK FAKÜLTESİ   /   YAZILIM GELİŞTİRME','FACULTY OF ENGINEERING   /   SOFTWARE DEVELOPMENT');
async function api(route,body){
  if(demoActive && (route==='sprints'||route==='team'))return demoData(route,body);
  const res=await fetch('/api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json','X-Track-Sprint':'1'},body:JSON.stringify(body)}:{});if(res.status===403)throw Error(t('Yetkiniz yok.','Permission denied.'));if(res.status===401)throw Error(t('Oturum sona erdi.','Session expired.'));if(res.status===422)throw dependencyError();if(res.status===409)throw Error(t('Kayıt değişti. Sayfayı yenileyin.','Record changed. Refresh the page.'));if(!res.ok)throw Error(t('İşlem tamamlanamadı. Tekrar deneyin.','Request failed. Please try again.'));return res.json()}
const field=(name,label,type='text')=>'<label>'+label+'<input required name="'+name+'" type="'+type+'"></label>';
const area=(name,label,required=true)=>'<label>'+label+'<textarea name="'+name+'" '+(required?'required':'')+'></textarea></label>';
const btn=label=>'<button>'+label+'</button>';
const states={planned:t('Planlandı','Planned'),active:t('Devam ediyor','Active'),done:t('Tamamlandı','Done')};
function bind(form,fn){form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button:not([type=button])');b.disabled=true;try{await fn(Object.fromEntries(new FormData(form)))}catch(err){document.querySelector('#feedback').textContent=err.message}finally{b.disabled=false}}}
function service(c){const chat=path==='/chat',enabled=chat?c.ai:c.mail;main.innerHTML='<h1>'+pages[path]+'</h1><div class="chatlog"></div><form class="panel"><fieldset style="border:0;padding:0" '+(enabled?'':'disabled')+'>'+(chat?'':field('Email',t('E-posta','Email'),'email'))+area('Message',t('Mesaj','Message'))+btn(t('Gönder','Send'))+'</fieldset><p id="feedback" role="status"></p></form>';feedback.textContent=enabled?'':chat?'AI not configured':t('E-posta hizmeti devre dışı.','Mail is disabled.');let history=[];const f=main.querySelector('form');bind(f,async d=>{if(chat){const next=[...history,{role:'user',content:d.Message}],reply=await api('chat',{History:next});history=[...next,{role:'assistant',content:reply}];main.querySelector('.chatlog').innerHTML=history.map(m=>'<p><b>'+ (m.role==='user'?t('Siz','You'):'AI')+'</b><br>'+esc(m.content)+'</p>').join('');feedback.textContent=''}else{await api('mail',d);feedback.textContent=t('Mesaj gönderildi.','Message sent.')}f.reset()})}
const $ = selector => document.querySelector(selector);
const locale = en ? 'en-GB' : 'tr-TR';
const heading = t('Sprint kontrol paneli','Sprint dashboard');
const createLabel = t('Yeni sprint','New sprint');
const filters = {all:t('Toplam sprint','Total sprints'), active:states.active, planned:states.planned, done:states.done};
const dateLabel = date => date.toLocaleDateString(locale,{day:'numeric',month:'short'});
const today = new Date();
today.setHours(0,0,0,0);

function updateClock(){
  $('#clock').textContent = new Date().toLocaleString(locale,{dateStyle:'medium',timeStyle:'medium'});
}
updateClock();
setInterval(updateClock,1000);

function diagnostics(c){
  const components = ['PostgreSQL','Redis','RustFS'].map(key =>
    `<div class="component"><strong>${key}</strong><small class="${c[key]?'done':''}">${c[key]?t('Yapılandırıldı','Configured'):t('Tanımsız','Unset')}</small></div>`
  ).join('');
  return `<div class="rail">
    ${path==='/app'?`<section><h2>${t('Çalışma alanı','Workspace')}</h2><div class="component"><strong>${t('Depolama','Storage')}</strong>${demoActive?'DEMO':c.PostgreSQL?'PostgreSQL':t('Yerel JSON','Local JSON')}</div>
    <div class="component"><strong>${t('Erişim','Access')}</strong>${esc(roles()[access.Role]||'—')}</div></section>`:''}
    <section class="terminal"><h2> &gt;_ &nbsp;${t('Sistem konsolu','System console')} <small>DEMO</small></h2><div id="stream"></div></section>
    <section><h2>${t('Sistem bileşenleri','System components')}</h2>${components}</section>
    <section class="department ${path==='/'?'pcbHero':''}"><div><h2>${t('Yazılım geliştirme','Software development')}</h2>
    <p>${t('Bölüm ekipleri sprint hedeflerini, teslim tarihlerini ve çalışma notlarını burada paylaşır.','Department teams share sprint goals, deadlines and work notes here.')}</p></div>
    <img src="/assets/board.svg" alt="${t('Baskılı devre kartı','Printed circuit board')}"></section>
  </div>`;
}

function consoleFeed(){
  const stream = $('#stream');
  const events = ['workspace.init','scheduler.tick','board.sync','console.heartbeat','queue.idle','worker.ready'];
  let index = 0;
  function append(time){
    const stamp = time.toTimeString().slice(0,8);
    stream.insertAdjacentHTML('beforeend',`<div><time>${stamp}</time> ${events[index++%events.length]} <b>OK</b></div>`);
    if(stream.children.length>30) stream.firstChild.remove();
    stream.scrollTop=stream.scrollHeight;
  }
  for(let i=5;i>=0;i--) append(new Date(Date.now()-i*3000));
  setInterval(()=>append(new Date()),3000);
}

async function board(c){
  const result = demoActive ? null : await fetch('/api/sprints');
  if(result?.status===401){
    main.innerHTML=`<div class="layout"><section class="panel"><h1>${heading}</h1><a class="btn" href="/login">${t('Oturum aç','Sign in')}</a></section>${diagnostics(c)}</div>`;
    consoleFeed();
    return;
  }
  if(result && !result.ok){
    main.innerHTML=`<div class="layout"><section class="panel"><h1>${heading}</h1><p role="alert">${t('Veri deposuna ulaşılamıyor.','Workspace storage is unavailable.')}</p><a class="btn" href="${path}">${t('Tekrar dene','Retry')}</a></section>${diagnostics(c)}</div>`;
    consoleFeed();
    return;
  }
  let items = demoActive ? demoData('sprints') : await result.json();
  directory = await api('team');
  let filter='all';
  main.innerHTML=`
    <div id="overview"><div class="title"><h1>${pages[path]}</h1><button id="create">＋ &nbsp;${createLabel}</button></div>
    <div class="layout"><div class="work ${path==="/app"?"registry":""}">
      <section id="metrics"></section>
      <section><h2>${t('Sprint takvimi','Sprint schedule')}
        <span class="period"><span id="range"></span>
        <button id="prev" aria-label="${t('Önceki hafta','Previous week')}">‹</button>
        <button id="now">${t('Bugün','Today')}</button>
        <button id="next" aria-label="${t('Sonraki hafta','Next week')}">›</button></span>
      </h2><div class="scroll" role="region" tabindex="0" aria-label="${t('Sprint takvimi','Sprint schedule')}"><div id="timeline"></div></div></section>
      <section><h2>${t('Sprint kayıtları','Sprint records')}<input type="search" id="search" placeholder="${t('Sprint ara…','Search sprints…')}"></h2>
        <div id="records"></div></section>
    </div>${diagnostics(c)}</div>
    </div><div id="kanban" hidden></div><dialog><form></form></dialog>`;
  consoleFeed();
  const dialog=$('dialog'), form=$('dialog form');
  function edit(s){
    const statusOptions=Object.entries(states).map(([key,label])=>
      `<option value="${key}" ${key===s?.Status?'selected':''}>${label}</option>`).join('');
    form.innerHTML=`<h2>${s?esc(s.Title):createLabel}<button type="button" aria-label="${t('Kapat','Close')}">×</button></h2>
      ${s?`<small>${s.Start} — ${s.End}</small><p>${esc(s.Goal)}</p>
      <div class="notes">${s.Logs.map(esc).join('\n')}</div>
      <label>${t('Durum','Status')}<select name="Status">${statusOptions}</select></label>
      ${area('Note',t('Gelişme notu','Progress note'),false)}`:
      field('Title',t('Sprint adı','Sprint name'))+area('Goal',t('Hedef','Goal'),false)+
      '<div class="dates">'+field('Start',t('Başlangıç','Start'),'date')+field('End',t('Bitiş','End'),'date')+'</div>'}
      <p role="status" id="feedback"></p>${btn(s?t('Kaydet','Save'):t('Sprint oluştur','Create sprint'))}`;
    $('dialog h2 button').onclick=()=>dialog.close();
    if(s){
      const count=s.Tasks?.length||0;
      addDeleteAction(form,{Kind:'sprint',SprintID:s.ID,Version:s.Revision||0},s.Title,
        t(`Bu sprintin tüm görevleri (${count}) ve gelişme notları da silinecek.`,
          `All tasks in this sprint (${count}) and its progress notes will also be deleted.`));
    }
    if(!s) form.Start.onchange=()=>form.End.min=form.Start.value;
    bind(form,async data=>{
      items=await api('sprints',s?{...data,ID:s.ID,Revision:s.Revision||0}:data);
      filter='all';
      $('#search').value='';
      if(!s) timeline.focus(data.Start);
      draw();
      dialog.close();
    });
    lockViewer(form);
    dialog.showModal();
  }
  applyUpdate=(fresh,people)=>{items=fresh;directory=people;includeAssignees(items);draw()};
  const timeline=createTimeline();
  const renderBoard=setupKanban(()=>items,updated=>{items=updated;draw()},edit);
  function draw(){
    renderBoard();
    const scheduled=items.filter(s=>s.ID!=='backlog');
    $('#metrics').innerHTML=Object.entries(filters).map(([key,label])=>
      `<button class="${key}" aria-pressed="${filter===key}" data-filter="${key}">
       <span>${label}</span><strong>${scheduled.filter(s=>key==='all'||s.Status===key).length}</strong></button>`).join('');
    const query=$('#search').value.toLocaleLowerCase(locale);
    const shown=scheduled.filter(s=>(filter==='all'||s.Status===filter)&&
      (s.Title+' '+s.Goal).toLocaleLowerCase(locale).includes(query));
    timeline.render(shown);
    $('#records').innerHTML=shown.map(s=>`
      <div class="sprintRow"><button class="record" data-id="${esc(s.ID)}"><span><strong>${esc(s.Title)}</strong>
      <em>${esc(s.Logs.at(-1)||s.Goal)}</em></span>
      <time>${dateLabel(new Date(s.Start+'T00:00:00'))} – ${dateLabel(new Date(s.End+'T00:00:00'))}</time>
      <small class="${s.Status}">${states[s.Status]}</small><b>›</b></button>
      <a class="boardLink" href="#board/${esc(s.ID)}">Kanban <span>${taskCount(s)}</span> ↗</a></div>`).join('')||
      `<p>${scheduled.length?t('Eşleşen sprint yok.','No matching sprints.'):t('Henüz sprint yok.','No sprints yet.')}</p>`;
  }
  $('.work').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.id)return edit(items.find(s=>s.ID===b.dataset.id));
    if(b.dataset.filter)filter=b.dataset.filter;
    if(b.id==='prev')return timeline.move(-1);
    if(b.id==='next')return timeline.move(1);
    if(b.id==='now')return timeline.move(0);
    draw();
  };
  $('#search').oninput=draw;
  $('#create').onclick=()=>edit();
  draw();
}
(async()=>{
  const config=await api('config');
  setupAccess(config);
  const dashboard=path==='/'||path==='/app';
  if(dashboard) await board(config);
  else if(path==='/analytics') await analyticsPage();
  else if(path==='/planning') await planningPage();
  else if(path==='/team') await teamPage();
  else service(config);
  if(!document.querySelector('main a[href="/login"]')){setupInbox();startSync()}
  if(config.auth && config.account.User && !document.querySelector('main a[href="/login"]')){
    nav.insertAdjacentHTML('beforeend','<a href="/logout">'+t('Çıkış','Logout')+'</a>');
  }
})().catch(error=>main.append(document.createTextNode(error.message)));






function addDeleteAction(form,request,title,impact=''){
  if(access.Role!=='admin')return;
  const labels={
    sprint:t('Sprinti sil','Delete sprint'),
    task:t('Görevi sil','Delete task'),
    member:t('Üyeyi sil','Delete member')
  };
  const label=labels[request.Kind];
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.className='deleteAction';
  trigger.textContent=label;
  form.append(trigger);
  trigger.onclick=()=>{
    if(form.querySelector('button[type=submit],button:not([type])')?.disabled)return;
    const confirm=document.createElement('dialog');
    confirm.className='confirmDelete';
    confirm.setAttribute('aria-labelledby','deleteTitle');
    confirm.setAttribute('aria-describedby','deleteWarning');
    confirm.innerHTML=`
      <h2 id="deleteTitle">${label}</h2>
      <div id="deleteWarning">
        <p>${t('Bu kaydı silmek istediğinizden emin misiniz?','Are you sure you want to delete this?')}</p>
        <strong>${esc(title)}</strong>
        ${impact?`<p>${esc(impact)}</p>`:''}
        <p>${t('Bu veriler kalıcı olarak silinecek ve geri alınamayacak.','This data will be permanently deleted and cannot be recovered.')}</p>
      </div>
      <p role="alert"></p>
      <div class="actions">
        <button type="button" class="secondary" autofocus>${t('İptal','Cancel')}</button>
        <button type="button" class="permanent">${t('Kalıcı olarak sil','Delete permanently')}</button>
      </div>`;
    let recipient;
    if(request.Kind==='member'){
      const label=document.createElement('label');
      label.textContent=t('Tüm sprintlerdeki görevleri','Tasks across all sprints');
      recipient=document.createElement('select');
      recipient.add(new Option(t('Atanmamış bırak','Leave unassigned'),''));
      for(const member of directory){
        if(nameKey(member.Name)!==nameKey(request.Name)){
          recipient.add(new Option(member.Name,member.Name));
        }
      }
      label.append(recipient);
      confirm.querySelector('#deleteWarning').after(label);
    }
    document.body.append(confirm);
    const [cancel,remove]=confirm.querySelectorAll('button');
    confirm.onclose=()=>confirm.remove();
    cancel.onclick=()=>confirm.close();
    confirm.oncancel=event=>{if(cancel.disabled)event.preventDefault()};
    remove.onclick=async()=>{
      cancel.disabled=remove.disabled=true;
      try{
        if(recipient)recipient.disabled=true;
        const deletion=recipient?{...request,ReassignTo:recipient.value}:request;
        await api(request.Kind==='member'?'team':'sprints',{Delete:deletion});
        if(request.Kind==='sprint'&&location.hash==='#board/'+request.SprintID){
          history.replaceState(null,'',location.pathname);
        }
        location.reload();
      }catch(error){
        confirm.querySelector('[role=alert]').textContent=error.message;
        cancel.disabled=false;
      }
    };
    confirm.showModal();
  };
}
