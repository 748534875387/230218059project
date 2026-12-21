let directory=[];
function nameKey(name){
  return name.trim().replace(/\s+/g,' ').toLocaleLowerCase('tr').replaceAll('ı','i');
}
function includeAssignees(sprints){
  for(const {Tasks} of sprints){
    for(const {Assignee} of Tasks||[]){
      if(Assignee && !directory.some(m=>nameKey(m.Name)===nameKey(Assignee))){
        directory.push({Name:Assignee,Role:'',Avatar:directory.length%9,Version:0});
      }
    }
  }
}
function portrait(index){
  return `<span aria-hidden="true" class="portrait" style="background-position:${index%3*50}% ${Math.floor(index/3)*50}%"></span>`;
}
async function teamPage(){
  let sprints=(await api('sprints')).filter(s=>s.ID!=='backlog');
  directory=await api('team');
  includeAssignees(sprints);
  const statuses={todo:t('Yapılacak','To do'),active:states.active,blocked:t('Engellendi','Blocked'),review:t('İncelemede','In review'),done:states.done};
  const priorities={urgent:t('Acil','Urgent'),high:t('Yüksek','High'),medium:t('Orta','Medium'),low:t('Düşük','Low')};
  const add=t('Üye ekle','Add member');
  const role=t('Rol','Role');
  let assignments=sprints.flatMap(sprint=>(sprint.Tasks||[]).map(task=>({...task,sprint})));
  const tasksFor=person=>assignments.filter(task=>nameKey(task.Assignee)===nameKey(person.Name));
  const job=person=>esc(person.Role||t('Rol atanmadı','No role assigned'));
  let selected=0;
  let scope='current';
  main.innerHTML=`
    <div class="title"><h1>${t('Ekip yönetimi','Team management')}</h1><button id="addMember">＋ ${add}</button></div>
    <div class="teamTabs"><a href="#members">${t('Üyeler','Members')}</a><a href="#analysis">${t('Analiz','Analysis')}</a></div>
    <div class="teamLayout">
      <section><h2>${t('Ekip üyeleri','Members')}<span id="count"></span></h2>
      <div id="people"></div></section>
      <section id="profile"></section>
    </div><dialog><form></form></dialog>`;
  function draw(){
    const report=location.hash==='#analysis';
    for(const link of document.querySelectorAll('.teamTabs a')){
      link.setAttribute('aria-current',String(link.hash===(report?'#analysis':'#members')));
    }
    $('#count').textContent=directory.length;
    $('#people').innerHTML=directory.map((person,i)=>`
      <button class="person" aria-pressed="${i===selected}" data-index="${i}">
        ${portrait(person.Avatar)}<span>${esc(person.Name)}<em>${job(person)}</em></span>
        <b>${tasksFor(person).filter(task=>task.Status!=='done').length} ${t('açık','open')}</b>
      </button>`).join('');
    const person=directory[selected];
    if(!person){
      $('#profile').innerHTML=`<p>${t('İlk ekip üyenizi ekleyin.','Add your first team member.')}</p>`;
      return;
    }
    const tasks=tasksFor(person);
    $('#profile').innerHTML=`
      <div class="identity">${portrait(person.Avatar)}
        <div><strong>${esc(person.Name)}</strong><em>${job(person)}</em></div>
        <button class="secondary" id="editMember">${t('Profili düzenle','Edit profile')}</button>
      </div>
      ${report?performanceReport(sprints,tasks,statuses,scope):`<div class="workload">${Object.entries(statuses).map(([key,label])=>`
        <div><small class="${key}">${label}</small><b>${tasks.filter(task=>task.Status===key).length}</b></div>`).join('')}</div>
      <h2>${t('Tüm sprintlerdeki görevler','Tasks across all sprints')}<span>${tasks.length}</span></h2>
      ${tasks.map(task=>`<a class="assignment" href="/app#board/${esc(task.sprint.ID)}">
        <span><code>${esc(taskRef(task))}</code> ${esc(task.Title)}<em>${esc(task.sprint.Title)}</em></span>
        <span class="priority ${task.Priority}">${priorities[task.Priority]}</span>
        <small class="${task.Status}">${statuses[task.Status]}</small><b>↗</b>
      </a>`).join('')||`<p>${t('Henüz görev atanmadı.','No tasks assigned yet.')}</p>`}`}`;
    if(report) $('#scope').onchange=event=>{scope=event.target.value;draw()};
    $('#editMember').onclick=()=>editor(person);
  }
  function editor(person){
    const dialog=$('dialog'), form=$('dialog form');
    const avatars=Array.from({length:9},(_,i)=>i);
    const initial=person?.Avatar??avatars.find(i=>!directory.some(m=>m.Avatar===i))??directory.length%9;
    const roles=en?['Developer','Tech lead','Product owner','Scrum master','Designer','QA engineer']:
      ['Yazılım geliştirici','Teknik lider','Ürün sahibi','Scrum master','Tasarımcı','Test mühendisi'];
    form.innerHTML=`<h2>${person?t('Profili düzenle','Edit profile'):add}<button type="button" aria-label="${t('Kapat','Close')}">×</button></h2>
      <label>${t('Ad soyad','Full name')}<input name="Name" required maxlength="70" value="${esc(person?.Name)}" ${person?'readonly':'autofocus'}></label>
      <label>${role}<input name="Role" required maxlength="70" list="roles" value="${esc(person?.Role)}" placeholder="${t('Seçin veya yazın','Select or type a role')}"></label>
      <datalist id="roles">${roles.map(label=>`<option value="${label}"></option>`).join('')}</datalist>
      <fieldset class="portraits"><legend>${t('Profil fotoğrafı','Profile picture')}</legend>
      ${avatars.map(i=>`<label><input type="radio" name="Avatar" value="${i}" aria-label="Avatar ${i+1}" ${i===initial?'checked':''}>${portrait(i)}</label>`).join('')}</fieldset>
      <p id="feedback" role="status"></p>${btn(t('Kaydet','Save'))}`;
    form.querySelector('button').onclick=()=>dialog.close();
    bind(form,async values=>{
      if(!person && directory.some(m=>nameKey(m.Name)===nameKey(values.Name))){
        throw Error(t('Bu ad zaten ekipte. Mevcut profili düzenleyin.','This name is already on the team. Edit the existing profile.'));
      }
      directory=await api('team',{Member:{...values,Avatar:Number(values.Avatar),Version:person?.Version||0}});
      selected=directory.findIndex(m=>nameKey(m.Name)===nameKey(values.Name));
      draw();
      dialog.close();
    });
    if(person){
      addDeleteAction(form,{Kind:'member',Name:person.Name,Version:person.Version},person.Name);
    }
    dialog.showModal();
  }
  $('#people').onclick=event=>{
    const button=event.target.closest('button');
    if(button){selected=Number(button.dataset.index);draw()}
  };
  applyUpdate=(items,people)=>{
    const name=directory[selected]?.Name;
    sprints=items.filter(s=>s.ID!=='backlog');
    directory=people;
    includeAssignees(sprints);
    selected=Math.max(0,directory.findIndex(m=>m.Name===name));
    assignments=sprints.flatMap(sprint=>(sprint.Tasks||[]).map(task=>({...task,sprint})));
    draw();
  };
  window.addEventListener('hashchange',draw);
  $('#addMember').onclick=()=>editor();
  draw();
}
function performanceReport(sprints,tasks,statuses,scope){
  const periods={
    current:t('Aktif ve tamamlanan sprintler','Active and completed sprints'),
    active:t('Aktif sprintler','Active sprints'),
    done:t('Tamamlanan sprintler','Completed sprints'),
    all:t('Tüm sprintler','All sprints')
  };
  const included=sprints.filter(s=>{
    if(scope==='current')return s.Status==='active'||s.Status==='done';
    return scope==='all'||scope===s.Status;
  }).sort((a,b)=>b.Start.localeCompare(a.Start));
  const scoped=tasks.filter(task=>included.includes(task.sprint));
  const count=(group,key)=>group.filter(task=>task.Status===key).length;
  const completed=count(scoped,'done');
  const important=scoped.filter(task=>task.Status!=='done'&&['urgent','high'].includes(task.Priority));
  const rate=scoped.length?Math.round(100*completed/scoped.length)+'%':'—';
  const metrics=[
    [t('Atanan görev','Assigned'),scoped.length],
    [t('Tamamlanan','Completed'),completed],
    [t('Tamamlanma oranı','Completion rate'),rate],
    [t('Açık yüksek / acil','Open high / urgent'),important.length]
  ];
  const rows=included.map(sprint=>{
    const group=scoped.filter(task=>task.sprint===sprint);
    if(!group.length)return '';
    const bars=Object.entries(statuses).map(([key,label])=>{
      const n=count(group,key);
      return n?`<span class="${key}" style="width:${100*n/group.length}%" title="${label} · ${n}">${n}</span>`:'';
    }).join('');
    return `<a class="reportRow" href="/app#board/${esc(sprint.ID)}">
      <span>${esc(sprint.Title)}<em>${esc(sprint.Start)} — ${esc(sprint.End)}</em></span>
      <div class="statusBar">${bars}</div>
      <b>${count(group,'done')} / ${group.length}</b>
    </a>`;
  }).join('');
  return `<div class="reportHeader"><strong>${t('Performans raporu','Performance report')}</strong>
    <select id="scope" aria-label="${t('Rapor kapsamı','Report scope')}">
    ${Object.entries(periods).map(([key,label])=>`<option value="${key}" ${scope===key?'selected':''}>${label}</option>`).join('')}
    </select></div>
    <div class="workload">${metrics.map(([label,value])=>`<div><span>${label}</span><b>${value}</b></div>`).join('')}</div>
    <p class="definition">${t('Tamamlanma oranı, seçilen sprintlerde tamamlanan görevlerin atanan görevlere oranıdır. Her görev eşit sayılır.','Completion rate is the share of assigned tasks marked done in the selected sprints. Each task counts equally.')}</p>
    <h2>${t('Sprint bazında ilerleme','Progress by sprint')}<span>${t('Biten / Atanan','Done / Assigned')}</span></h2>
    <div class="legend">${Object.entries(statuses).map(([k,label])=>`<small class="${k}">${label} · ${count(scoped,k)}</small>`).join('')}</div>
    ${rows||`<p>${t('Bu kapsamda atanmış görev yok.','No assigned tasks in this scope.')}</p>`}`;
}
