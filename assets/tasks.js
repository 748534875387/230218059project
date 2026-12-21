function taskRef(task){
  const sample=task.ID.match(/^demo-(\d+)-(\d+)$/);
  const key=sample?sample[1]+sample[2].padStart(2,'0'):task.ID.replaceAll('-','').slice(0,10).toUpperCase();
  return 'TS-'+key;
}
function checklistCount(items=[]){
  return items.filter(item=>item.Done).length+'/'+items.length;
}
function taskDate(task){
  if(!task.Deadline)return '';
  const due=new Date(task.Deadline+'T00:00:00');
  const late=task.Status!=='done'&&due<today;
  return `<time class="${late?'late':''}" title="${esc(task.Deadline)}">${late?t('Gecikti · ','Overdue · '):''}${dateLabel(due)}</time>`;
}
function taskHistory(task,lanes,types,priorities,board=false){
  const fields={
    Comment:t('Yorum','Comment'),Attachment:t('Dosya eklendi','Attached file'),Sprint:'Sprint',Dependencies:t('Ön koşullar','Prerequisites'),Created:t('Görev oluşturuldu','Task created'),Title:t('Görev adı','Title'),
    Assignee:t('Sorumlu','Assignee'),Priority:t('Öncelik','Priority'),
    Status:t('Durum','Status'),Type:t('Tür','Type'),Points:t('Hikâye puanı','Story points'),
    Deadline:t('Son tarih','Deadline'),Description:t('Açıklama güncellendi','Description updated'),
    Subtasks:t('Alt görevler','Subtasks')
  };
  const labels={Status:lanes,Type:types,Priority:priorities};
  const events=(task.Activity||[]).slice().reverse().map(event=>{
    function value(raw){
      if(!raw)return event.Field==='Assignee'?t('Atanmadı','Unassigned'):'—';
      return labels[event.Field]?.[raw]||raw;
    }
    const change=event.Author?' · '+esc(event.Author)+' · '+esc(event.After):event.Before||event.After?
      ` · ${esc(value(event.Before))} → ${esc(value(event.After))}`:'';
    return `<li><time>${new Date(event.At).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'})}</time>
      <span>${board?`<b>${esc(event.Ref)} · ${esc(event.Title)}</b><br>`:''}${esc(fields[event.Field])}${change}</span></li>`;
  });
  return `<details class="history ${board?'boardHistory':''}"><summary>${t('Etkinlik geçmişi','Activity history')} (${events.length})</summary>
    <ol>${events.join('')||`<li>${t('Henüz kayıt yok.','No activity recorded yet.')}</li>`}</ol></details>`;
}

function checklist(form,initial){
  const list=form.querySelector('.subtasks');
  const add=form.querySelector('.addSub');
  function refresh(){
    const completed=list.querySelectorAll('input:checked').length;
    form.querySelector('.subCount').textContent=completed+'/'+list.children.length;
    add.disabled=list.children.length>=50;
  }
  function append(item){
    const row=document.createElement('div');
    row.innerHTML=`<input type="checkbox" aria-label="${t('Tamamlandı','Completed')}" ${item.Done?'checked':''}>
      <input required maxlength="140" aria-label="${t('Alt görev adı','Subtask title')}" value="${esc(item.Title)}">
      <button type="button" aria-label="${t('Alt görevi kaldır','Remove subtask')}">×</button>`;
    row.querySelector('button').onclick=()=>{row.remove();refresh()};
    list.append(row);
    refresh();
    return row;
  }
  for(const item of initial||[])append(item);
  add.onclick=()=>append({}).children[1].focus();
  list.onchange=refresh;
  refresh();
  return ()=>Array.from(list.children,row=>({Title:row.children[1].value.trim(),Done:row.children[0].checked}));
}
