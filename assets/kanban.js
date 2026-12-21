function taskStatuses(){return {
    todo:t('Yapılacak','To do'),
    active:states.active,
    blocked:t('Engellendi','Blocked'),
    review:t('İncelemede','In review'),
    done:states.done
  };
}
function priorityLabels(){return {
    urgent:t('Acil','Urgent'),high:t('Yüksek','High'),
    medium:t('Orta','Medium'),low:t('Düşük','Low')
  };
}
function taskCount(sprint){
  const tasks=sprint.Tasks || [];
  return tasks.filter(task=>task.Status==='done').length+'/'+tasks.length;
}

function setupKanban(getItems,update,editSprint){
  const lanes=taskStatuses(), priorities=priorityLabels();
  const types={
    feature:t('Özellik','Feature'),bug:t('Hata','Bug'),improvement:t('İyileştirme','Improvement'),
    research:t('Araştırma','Research'),debt:t('Teknik borç','Technical debt')
  };
  const add=t('Yeni görev','New task');
  const unassigned=t('Atanmadı','Unassigned');
  const root=$('#kanban'), dialog=$('dialog'), form=$('dialog form');
  let dragged, saving=false;

  function current(){
    return getItems().find(s=>s.ID!=='backlog'&&location.hash==='#board/'+s.ID);
  }
  function options(labels,selected){
    return Object.entries(labels).map(([key,label])=>
      `<option value="${key}" ${key===selected?'selected':''}>${label}</option>`).join('');
  }
  async function save(id,task){
    if(saving)throw Error(t('Kaydediliyor…','Saving…'));
    saving=true;
    root.inert=true;
    try{
      const {Activity,...payload}=task;
      const saved=await api('sprints',{ID:id,Task:payload});
      includeAssignees(saved);
      update(saved);
    }finally{
      saving=false;
      root.inert=false;
    }
  }
  function editor(task,sprint=current()){
    const members=new Set(directory.map(m=>m.Name));
    form.innerHTML=`
      <h2>${task.ID?esc(taskRef(task))+' · '+t('Görevi düzenle','Edit task'):add}<button type="button" aria-label="${t('Kapat','Close')}">×</button></h2>
      ${task.ID?'<button type="button" class="secondary discuss" data-id="'+esc(task.ID)+'">'+discussionLabel(task)+'</button>':''}
      <label>${t('Görev adı','Task title')}<input name="Title" required maxlength="180" autofocus value="${esc(task.Title)}"></label>
      <label>${t('Açıklama','Description')}<textarea name="Description" maxlength="3000">${esc(task.Description)}</textarea></label>
      <div class="dates taskFields">
      <label>${t('Tür','Type')}<select name="Type">${options(types,task.Type||'feature')}</select></label>
      <label>${t('Hikâye puanı','Story points')}<select name="Points">
        <option value="0">${t('Tahmin yok','Unestimated')}</option>
        ${[1,2,3,5,8,13,21,34].map(n=>`<option ${task.Points===n?'selected':''}>${n}</option>`).join('')}
      </select></label>
      <label>${t('Son tarih','Deadline')}<input type="date" name="Deadline" value="${esc(task.Deadline)}"></label>
      <label>${t('Sorumlu','Assignee')}<input name="Assignee" maxlength="70" list="members" value="${esc(task.Assignee)}" placeholder="${t('Ad yazın veya seçin','Type or select a name')}"></label>
      <datalist id="members">${Array.from(members,name=>`<option value="${esc(name)}"></option>`).join('')}</datalist>

        <label>${t('Öncelik','Priority')}<select name="Priority">${options(priorities,task.Priority)}</select></label>
        <label>${t('Durum','Status')}<select name="Status">${options(lanes,task.Status)}</select></label>
      </div>
      ${dependencyPicker(task,getItems())}
      <div class="checkHead"><b>${t('Alt görevler','Subtasks')} <span class="subCount"></span></b>
        <button type="button" class="addSub secondary">＋ ${t('Alt görev ekle','Add subtask')}</button></div>
      <div class="subtasks"></div>
      ${task.ID?taskHistory(task,lanes,types,priorities):''}
      <p role="status" id="feedback"></p>${btn(t('Kaydet','Save'))}`;
    form.querySelector('button').onclick=()=>dialog.close();
    const search=form.querySelector('.depSearch');
    if(search)search.oninput=()=>{
      for(const label of form.querySelectorAll('.dependencies label')){
        label.hidden=!label.textContent.toLocaleLowerCase(locale).includes(search.value.toLocaleLowerCase(locale));
      }
    };
    const readChecklist=checklist(form,task.Subtasks);
    bind(form,async values=>{
      values.DependsOn=new FormData(form).getAll('dep');
      delete values.dep;
      values.Points=Number(values.Points);
      values.Subtasks=readChecklist();
      if(!values.Title.trim()||values.Subtasks.some(item=>!item.Title))throw Error(t('Görev adını girin.','Enter a task title.'));
      await save(sprint.ID,{...task,...values});
      dialog.close();
    });
    if(task.ID){
      form.querySelector('.discuss').onclick=()=>openThread(task);
      addDeleteAction(form,{Kind:'task',SprintID:sprint.ID,TaskID:task.ID,Version:task.Version},task.Title);
    }
    lockViewer(form);
    dialog.showModal();
  }
  function card(task){
    const person=directory.find(m=>nameKey(m.Name)===nameKey(task.Assignee));
    return `<button class="task" draggable="${canWrite()}" data-task="${esc(task.ID)}">
      <span class="taskTop"><code>${esc(taskRef(task))}</code><span class="priority ${task.Priority}">${priorities[task.Priority]}</span></span>
      <span class="kind">${types[task.Type||'feature']}</span>
      <strong>${esc(task.Title)}</strong>
      ${dependencyBadge(task,getItems())}
      <span class="taskMeta">${task.Points?`<b>${task.Points} SP</b>`:''}
        ${task.Subtasks?.length?`<span>☑ ${checklistCount(task.Subtasks)}</span>`:''}${taskDate(task)}</span><span class="discussionCount">${discussionCounts(task)}</span>
      <span class="owner">${person?portrait(person.Avatar):'<i>–</i>'}${esc(task.Assignee||unassigned)}</span>
    </button>`;
  }
  function render(){
    const sprint=current();
    $('#overview').hidden=!!sprint;
    root.hidden=!sprint;
    if(!sprint)return;
    const tasks=sprint.Tasks||[];
    const entries=tasks.flatMap(task=>(task.Activity||[]).map(event=>({
      ...event,Ref:taskRef(task),Title:task.Title
    }))).sort((a,b)=>Date.parse(a.At)-Date.parse(b.At));
    const completed=tasks.filter(task=>task.Status==='done').length;
    root.innerHTML=`
      <a class="back" href="#">← ${pages[path]}</a>
      <div class="title"><h1>${esc(sprint.Title)}</h1>
      <div class="actions"><a class="secondary" href="/planning?source=${esc(sprint.ID)}">${t('Planlama','Planning')}</a><button class="secondary" id="sprintEdit">${t('Sprinti düzenle','Edit sprint')}</button>
      <button data-add="todo">＋ ${add}</button></div></div>
      <div class="summary"><small class="${sprint.Status}">${states[sprint.Status]}</small>
      <time>${esc(sprint.Start)} — ${esc(sprint.End)}</time>
      <span>${tasks.filter(task=>task.Status==='done').reduce((sum,task)=>sum+(task.Points||0),0)} / ${tasks.reduce((sum,task)=>sum+(task.Points||0),0)} SP</span>
      <progress max="${tasks.length||1}" value="${completed}"></progress>
      <span>${taskCount(sprint)} ${t('görev tamamlandı','tasks completed')}</span></div>
      ${taskHistory({Activity:entries},lanes,types,priorities,true)}
      <p role="status" id="moveError"></p>
      <div class="lanes">${Object.entries(lanes).map(([key,label])=>{
        const group=tasks.filter(task=>task.Status===key);
        return `<section class="lane ${key}" data-lane="${key}">
          <h2>${label}<span>${group.length}</span></h2>
          ${group.map(card).join('')}
          <button class="addTask" data-add="${key}">＋ ${t('Görev ekle','Add task')}</button></section>`;
      }).join('')}</div>`;
  }
  window.addEventListener('discussion',({detail})=>{
    const task=getItems().flatMap(s=>s.Tasks||[]).find(a=>a.ID===detail.ID);
    if(!task)return;
    task.Activity=detail.Activity;
    if(form.querySelector('.discuss')?.dataset.id===task.ID){
      form.querySelector('.discuss').textContent=discussionLabel(task);
      form.querySelector('.history').outerHTML=taskHistory(task,lanes,types,priorities);
    }
    if(root)render();
  });
  if(!root)return editor;
  root.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.id==='sprintEdit')editSprint(current());
    if(b.dataset.add)editor({Status:b.dataset.add,Priority:'medium'});
    if(b.dataset.task)editor(current().Tasks.find(task=>task.ID===b.dataset.task));
  };
  root.ondragstart=e=>{
    if(!canWrite())return;
    const card=e.target.closest('[data-task]');
    if(!card)return;
    dragged=current().Tasks.find(task=>task.ID===card.dataset.task);
    e.dataTransfer.setData('text/plain',dragged.ID);
    e.dataTransfer.effectAllowed='move';
  };
  function clearHighlight(){
    root.querySelector('.target')?.classList.remove('target');
  }
  root.ondragover=e=>{
    if(!dragged)return;
    e.preventDefault();
    clearHighlight();
    e.target.closest('.lane')?.classList.add('target');
  };
  root.ondragend=()=>{dragged=null;clearHighlight()};
  root.ondrop=async e=>{
    e.preventDefault();
    clearHighlight();
    const status=e.target.closest('.lane')?.dataset.lane;
    if(!dragged||!status||status===dragged.Status)return;
    try{
      await save(current().ID,{...dragged,Status:status});
    }catch(error){
      $('#moveError').textContent=error.message;
    }finally{
      dragged=null;
    }
  };
  window.addEventListener('hashchange',()=>{
    dialog.close();
    render();
  });
  return render;
}
