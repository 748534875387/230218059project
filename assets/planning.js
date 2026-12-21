function dependencyError(){
  return Error(t('Bağımlılıkları kontrol edin. Önce gerekli görevleri tamamlayın. Döngüsel bağlantılara ve bağlı bir görevin silinmesine izin verilmez.',
    'Check dependencies. Finish prerequisites before starting work. Circular links and deleting a prerequisite are blocked.'));
}
function validateGraph(items){
  const all=new Map(items.flatMap(s=>(s.Tasks||[]).map(task=>[task.ID,task])));
  const done=new Set(),path=new Set();
  function visit(id){
    if(done.has(id))return;
    if(!all.has(id)||path.has(id))throw dependencyError();
    path.add(id);
    const task=all.get(id);
    for(const dep of task.DependsOn||[]){
      visit(dep);
      if(all.get(dep).Status!=='done'&&!['todo','blocked'].includes(task.Status))throw dependencyError();
    }
    path.delete(id);
    done.add(id);
  }
  all.forEach(task=>visit(task.ID));
}
function dependencyPicker(task,items){
  const choices=items.flatMap(s=>(s.Tasks||[]).filter(other=>other.ID!==task.ID).map(other=>({
    other,group:s.Title,selected:task.DependsOn?.includes(other.ID)||false
  }))).sort((a,b)=>Number(b.selected)-Number(a.selected));
  if(!choices.length)return '';
  return `<details class="dependencies"><summary>${t('Ön koşullar','Prerequisites')} (${task.DependsOn?.length||0})</summary>
    <p>${t('Çalışmaya başlamak için seçilen görevler tamamlanmalı.','Complete selected tasks before starting this one.')}</p>
    <input type="search" placeholder="${t('Görev ara','Find task')}" class="depSearch">
    <div>${choices.map(({other,group,selected})=>`<label><input type="checkbox" name="dep" value="${esc(other.ID)}" ${selected?'checked':''}>
      <span>${esc(taskRef(other))} · ${esc(other.Title)}<em>${esc(group)} · ${other.Status==='done'?states.done:t('Bekliyor','Pending')}</em></span></label>`).join('')}</div></details>`;
}
function dependencyBadge(task,items){
  if(!task.DependsOn?.length)return '';
  const deps=items.flatMap(s=>s.Tasks||[]).filter(other=>task.DependsOn.includes(other.ID));
  const pending=deps.filter(other=>other.Status!=='done');
  return `<span class="depBadge ${pending.length?'waiting':''}">${pending.length?t('Bekliyor','Waiting for'):t('Tamamlandı','Resolved')} · ${(pending.length?pending:deps).map(item=>esc(taskRef(item))).join(', ')}</span>`;
}

async function planningPage(){
  let items=await api('sprints');
  directory=await api('team');
  includeAssignees(items);
  const backlogName=t('İş havuzu','Backlog');
  function normalize(){
    if(!items.some(s=>s.ID==='backlog'))items.push({ID:'backlog',Tasks:[],Status:'backlog'});
    items.find(s=>s.ID==='backlog').Title=backlogName;
  }
  normalize();
  const sourceID=new URLSearchParams(location.search).get('source');
  let from=items.find(s=>s.ID===sourceID)?.ID||'backlog';
  let to=items.find(s=>s.Status==='planned'&&s.ID!==from)?.ID||items.find(s=>s.Status==='active'&&s.ID!==from)?.ID||'';
  const selected=new Set();
  const points=tasks=>tasks.reduce((n,item)=>n+(item.Points||0),0);
  const get=id=>items.find(s=>s.ID===id);
  const options=(groups,id)=>groups.map(s=>`<option value="${esc(s.ID)}" ${s.ID===id?'selected':''}>${esc(s.Title)}</option>`).join('');
  main.innerHTML=`<div class="title"><h1>${pages[path]}</h1><button id="addBacklog">＋ ${t('Havuza görev ekle','Add backlog task')}</button></div>
    <div class="planner"><section><h2>${t('Görev seçimi','Select work')}</h2>
      <label>${t('Kaynak','Source')}<select id="source"></select></label>
      <div class="planTools"><button class="secondary" id="selectAll">${t('Tümünü seç','Select all')}</button><span id="selected"></span></div>
      <div id="pool"></div></section>
      <section id="destination"><h2>${t('Sprint kapasitesi','Sprint capacity')}</h2>
        <label>${t('Hedef','Destination')}<select id="target"></select></label>
        <div id="capacity"></div>
        <div class="actions"><button id="move"></button><button class="secondary" id="limits">${t('Kapasiteyi düzenle','Edit capacity')}</button></div>
        <p id="planMessage" role="status"></p>
      </section></div><dialog><form></form></dialog>`;
  const edit=setupKanban(()=>items,updated=>{items=updated;normalize();draw()});
  applyUpdate=(fresh,people)=>{
    items=fresh;directory=people;includeAssignees(items);normalize();
    if(!get(from))from='backlog';
    draw();
  };
  function draw(){
    $('#source').innerHTML=options([get('backlog'),...items.filter(s=>s.ID!=='backlog')],from);
    const candidates=items.filter(s=>s.ID!==from&&s.Status!=='done');
    if(!candidates.some(s=>s.ID===to))to=candidates.find(s=>s.Status==='planned')?.ID||candidates[0]?.ID||'';
    $('#target').innerHTML=options(candidates,to);
    const tasks=(get(from).Tasks||[]).filter(task=>task.Status!=='done'||from==='backlog');
    selected.forEach(id=>{if(!tasks.some(task=>task.ID===id))selected.delete(id)});
    $('#pool').innerHTML=tasks.map(task=>`<div class="poolRow" draggable="${canWrite()}" data-key="${esc(task.ID)}">
      <input type="checkbox" ${task.Status==='done'?'disabled':''} aria-label="${esc(taskRef(task))}" ${selected.has(task.ID)?'checked':''}>
      <button><code>${esc(taskRef(task))}</code> <span class="priority ${task.Priority}">${priorityLabels()[task.Priority]}</span>
      <strong>${esc(task.Title)}</strong><em>${esc(task.Assignee||t('Atanmadı','Unassigned'))} · ${task.Points||'—'} SP · ${taskStatuses()[task.Status]}</em>
      ${dependencyBadge(task,items)}</button></div>`).join('')||`<p>${t('Taşınabilecek açık görev yok.','No unfinished work to move.')}</p>`;
    $('#selectAll').disabled=!tasks.length;
    preview();
  }
  function chosen(){
    return (get(from).Tasks||[]).filter(task=>selected.has(task.ID));
  }
  function preview(){
    const tasks=chosen(),target=get(to);
    $('#planMessage').textContent='';
    $('#selected').textContent=`${tasks.length} ${t('seçili','selected')} · ${points(tasks)} SP`;
    $('#move').disabled=!to||!tasks.length;
    $('#move').textContent=to==='backlog'?t('Havuza taşı','Return to backlog'):from==='backlog'?t('Sprinte ekle','Add to sprint'):t('Devret','Carry over');
    $('#limits').hidden=!target||to==='backlog';
    $('#selectAll').textContent=selected.size?t('Seçimi temizle','Clear selection'):t('Tümünü seç','Select all');
    if(!target||to==='backlog'){
      $('#capacity').innerHTML=target?`<p>${t('Seçilen görevler sprintten çıkarılır.','Selected tasks will leave their sprint.')}</p>`:`<a class="btn" href="/app">${t('Önce bir sprint oluşturun','Create a sprint first')}</a>`;
      return;
    }
    const existing=target.Tasks||[];
    const combined=[...existing,...tasks];
    const limits=target.Capacity||{};
    const total=directory.every(m=>limits[m.Name]!=null)&&directory.length?directory.reduce((sum,m)=>sum+limits[m.Name],0):'—';
    const unknown=combined.filter(task=>!task.Points).length;
    const unassigned=combined.filter(task=>!task.Assignee);
    const planned=points(combined);
    const remaining=(n)=>n==null?'—':n<0?t(`${-n} fazla`,`${-n} over`):n===0?t('Dolu','Full'):n;
    const free=typeof total==='number'?total-planned:null;
    const rows=directory.map(member=>{
      const owns=task=>nameKey(task.Assignee)===nameKey(member.Name);
      const current=points(existing.filter(owns)),added=points(tasks.filter(owns));
      const limit=limits[member.Name];
      return {member,current,added,limit,left:limit==null?null:limit-current-added};
    });
    const excess=rows.filter(r=>r.left<0);
    const labels=[t('Üye','Member'),t('Atanan','Assigned'),t('Seçilen','Selected'),t('Kapasite','Capacity'),t('Kalan','Left')];
    $('#capacity').innerHTML=`
      <div class="planTotal"><b>${t('Seçim sonrası','After selection')} · ${t('Hikâye puanı','Story points')} (SP)</b>
        <a href="/app#board/${esc(to)}">Kanban ↗</a></div>
      <div class="capStats" aria-live="polite">
        <div>${t('Toplam iş','Planned work')}<strong>${planned} SP</strong></div>
        <div>${t('Ekip kapasitesi','Team capacity')}<strong>${total==='—'?'—':total+' SP'}</strong></div>
        <div class="${free<0?'excess':''}">${free<0?t('Kapasite aşımı','Over capacity'):t('Kalan kapasite','Points left')}<strong>${free==null?'—':Math.abs(free)+' SP'}</strong></div>
      </div>
      ${excess.length?`<p class="capWarning" role="status">${t('Kapasitesini aşan üyeler','Over capacity')} · ${excess.map(r=>esc(r.member.Name)+' (+'+(-r.left)+' SP)').join(', ')}</p>`:''}
      <table class="capTable"><thead><tr>${labels.map(l=>'<th scope="col">'+l+'</th>').join('')}</tr></thead>
      <tbody>${rows.map(({member,current,added,limit,left})=>{
        const width=n=>limit?Math.min(100,n*100/limit):0;
        return `<tr class="${left<0?'excess':''}"><th scope="row"><div class="capName">${portrait(member.Avatar)}
        <div>${esc(member.Name)}<div class="capBar" aria-hidden="true"><i style="width:${width(current)}%"></i><i style="width:${width(added)}%"></i></div></div></div></th>
        <td>${current}</td><td class="${added?'added':''}">${added?'+'+added:'0'}</td><td>${limit??'—'}</td>
        <td><b>${remaining(left)}</b></td></tr>`;
      }).join('')}</tbody></table>
      ${unassigned.length?`<p>${t('Atanmamış görevler toplama dahildir','Unassigned tasks included in total')} · ${unassigned.length} (${points(unassigned)} SP)</p>`:''}
      ${unknown?`<p>${t('Puanı olmayan görevler toplama dahil değil','Unestimated tasks excluded from points')} · ${unknown}</p>`:''}
      ${free==null?`<p>${t('— Tüm üyeler için kapasite girilmedi.','— Set capacity for every member to show team totals.')}</p>`:''}`;
  }
  async function commit(plan){
    const updated=await api('sprints',{Plan:plan});
    items=updated;
    normalize();
    selected.clear();
    draw();
  }
  $('#limits').onclick=()=>{
    const dialog=$('dialog'),form=$('dialog form'),sprint=get(to);
    form.innerHTML=`<h2>${esc(sprint.Title)} · SP<button type="button">×</button></h2>
      ${directory.map((m,i)=>`<label>${esc(m.Name)}<input name="p${i}" type="number" min="0" max="999" value="${sprint.Capacity?.[m.Name]??''}"></label>`).join('')}
      <p id="feedback" role="status"></p>${btn(t('Kaydet','Save'))}`;
    form.querySelector('button').onclick=()=>dialog.close();
    bind(form,async values=>{
      const Capacity=Object.fromEntries(directory.flatMap((m,i)=>values['p'+i]===''?[]:[[m.Name,Number(values['p'+i])]]));
      await commit({Target:to,Capacity,Revision:sprint.Revision||0});
      dialog.close();
    });
    dialog.showModal();
  };
  $('#addBacklog').onclick=()=>edit({Priority:'medium',Status:'todo'},get('backlog'));
  $('#source').onchange=e=>{from=e.target.value;selected.clear();$('#planMessage').textContent='';draw()};
  $('#target').onchange=e=>{to=e.target.value;$('#planMessage').textContent='';preview()};
  $('#selectAll').onclick=()=>{
    if(selected.size)selected.clear();
    else for(const task of get(from).Tasks||[])if(task.Status!=='done')selected.add(task.ID);
    draw();
  };
  $('#pool').onchange=e=>{
    const id=e.target.closest('.poolRow').dataset.key;
    if(e.target.checked)selected.add(id);else selected.delete(id);
    preview();
  };
  $('#pool').onclick=e=>{
    const button=e.target.closest('button');
    if(button)edit(get(from).Tasks.find(task=>task.ID===button.parentElement.dataset.key),get(from));
  };
  $('#pool').ondragstart=e=>e.dataTransfer.setData('text/plain',e.target.closest('.poolRow').dataset.key);
  $('#destination').ondragover=e=>e.preventDefault();
  $('#destination').ondrop=e=>{
    if(!canWrite())return;
    e.preventDefault();
    const id=e.dataTransfer.getData('text/plain');
    if(get(from).Tasks?.some(task=>task.ID===id&&task.Status!=='done')){selected.add(id);draw()}
  };
  $('#move').onclick=async()=>{
    const Tasks=Object.fromEntries(chosen().map(task=>[task.ID,task.Version]));
    const planner=$('.planner');
    planner.inert=true;
    try{
      await commit({Source:from,Target:to,Tasks});
      $('#planMessage').textContent=t('Görevler taşındı.','Tasks moved.');
    }catch(error){$('#planMessage').textContent=error.message}
    finally{planner.inert=false}
  };
  draw();
}
