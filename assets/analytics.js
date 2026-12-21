// Use civil days so daylight saving changes never add or remove a chart day.
function calendarDay(date){
  return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
}
function reportDate(day){
  return new Date(day*86400000).toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:'UTC'});
}
function sprintReport(sprint,workspace,byPoints){
  const first=Date.parse(sprint.Start)/86400000;
  const last=Date.parse(sprint.End)/86400000;
  const cutoff=Math.min(last,calendarDay(today));
  const weight=task=>byPoints?task.Points||0:1;
  const tasks=sprint.Tasks||[];
  const total=tasks.reduce((sum,task)=>sum+weight(task),0);
  const delivered=tasks.reduce((sum,task)=>sum+(task.Status==='done'?weight(task):0),0);
  const changes=new Map();
  const snapshot=[];
  const historical=sprint.Status==='done'&&last<calendarDay(today);
  let missing=0,carried=0;
  function change(day,delta){
    changes.set(day,(changes.get(day)||0)+delta);
  }
  // Walk backwards from each task's current location, estimate and state.
  for(const bucket of workspace){
    for(const task of bucket.Tasks||[]){
      let location=bucket.ID,points=weight(task),status=task.Status;
      let assignee=task.Assignee,estimate=task.Points||0;
      let closing;
      const history=task.Activity||[];
      const amount=()=>location===sprint.ID&&status!=='done'?points:0;
      let relevant=location===sprint.ID;
      const events=[];
      for(let i=history.length-1;i>=0;i--){
        const event=history[i];
        const when=calendarDay(new Date(event.At));
        if(!closing&&when<=last)closing={location,assignee,estimate,status};
        const after=amount();
        if(event.Field==='Sprint'){
          if(location===sprint.ID&&event.FromID!=='backlog'&&event.Before!=='Backlog')carried++;
          const prior=event.FromID||workspace.find(s=>s.Title===event.Before)?.ID;
          location=prior;
          if(location===sprint.ID)relevant=true;
        }
        if(event.Field==='Status')status=event.Before||'todo';
        if(event.Field==='Assignee')assignee=event.Before;
        if(event.Field==='Points'){
          estimate=Number(event.Before)||0;
          if(byPoints)points=estimate;
        }
        if(event.Field==='Created')location=null;
        const delta=after-amount();
        if(delta)events.push([when,delta]);
      }
      if(!relevant)continue;
      if(closing?.location===sprint.ID)snapshot.push({Assignee:closing.assignee,Points:closing.estimate,Status:closing.status});
      if(!history.some(e=>e.Field==='Created')||(bucket.ID===sprint.ID&&historical&&!closing)){missing++;continue}
      for(const [day,delta] of events)change(day,delta);
    }
  }
  const ordered=[...changes].sort((a,b)=>a[0]-b[0]);
  function remaining(day){
    let value=0;
    for(const [when,delta] of ordered){
      if(when>day)break;
      value+=delta;
    }
    return value;
  }
  const initial=remaining(first-1);
  const useSnapshot=historical&&!missing;
  const scope=useSnapshot?snapshot:tasks;
  return {sprint,first,last,cutoff,scope,initial,remaining,missing,carried,
    total:useSnapshot?scope.reduce((sum,item)=>sum+weight(item),0):total,
    delivered:useSnapshot?scope.reduce((sum,item)=>sum+(item.Status==='done'?weight(item):0),0):delivered,
    unestimated:scope.filter(task=>!task.Points).length,
    days:ordered.map(([day])=>day).filter(day=>day>=first&&day<=cutoff)};
}

function paintBurndown(canvas,report,unit,hover){
  const {first,last,cutoff,initial,remaining}=report;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width)return;
  const scale=window.devicePixelRatio||1;
  canvas.width=width*scale;
  canvas.height=height*scale;
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  const baseline=first-1;
  const days=[baseline,...new Set([...report.days,cutoff])];
  const maximum=Math.max(4,...days.map(remaining));
  const step=Math.ceil(maximum/4);
  const x=d=>36+(d-baseline)/(last-baseline)*(width-60);
  const y=v=>height-32-v/(4*step)*(height-50);
  function line(coords,color,dash=[]){
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.strokeStyle=color;
    ctx.lineWidth=dash.length?1.5:2.5;
    coords.forEach(([a,b])=>ctx.lineTo(a,b));
    ctx.stroke();
  }
  ctx.font='12px Consolas, monospace';
  ctx.fillStyle='#52657b';
  for(let i=0;i<=4;i++){
    ctx.fillStyle='#e1e7ef';
    ctx.fillRect(36,y(i*step),width-60,1);
    ctx.fillStyle='#52657b';
    ctx.fillText(i*step,5,y(i*step)+4);
  }
  const ticks=Math.min(last-first,Math.max(1,Math.floor((width-60)/90)));
  ctx.fillStyle='#52657b';
  ctx.textAlign='center';
  for(let i=0;i<=ticks;i++){
    const day=first+Math.round((last-first)*i/(ticks||1));
    ctx.fillText(reportDate(day),x(day),height-8);
  }
  line([[x(baseline),y(initial)],[x(last),y(0)]],'#8495aa',[6,5]);
  const coords=[[x(baseline),y(initial)]];
  for(const day of days.slice(1)){
    coords.push([x(day),y(remaining(day-1))],[x(day),y(remaining(day))]);
  }
  line(coords,'#225b9f');
  const focus=hover==null?cutoff:Math.min(cutoff,Math.max(first,Math.round(baseline+(hover-36)/(width-60)*(last-baseline))));
  if(hover!=null)line([[x(focus),18],[x(focus),y(0)]],'#768ba4',[3,4]);
  ctx.beginPath();
  ctx.arc(x(focus),y(remaining(focus)),4.5,0,Math.PI*2);
  ctx.fillStyle='#225b9f';
  ctx.fill();
  $('#burnValue').textContent=reportDate(focus)+' · '+remaining(focus)+' '+unit;
}

async function analyticsPage(workspace,team){
  workspace??=await api('sprints');
  team??=await api('team');
  let resize;
  applyUpdate=(items,people)=>{
    const id=$('#reportSprint')?.value,unit=$('#unit')?.value;
    resize?.disconnect();
    analyticsPage(items,people);
    if($('#unit')&&unit){
      $('#unit').value=unit;
      if(items.some(s=>s.ID===id))$('#reportSprint').value=id;
      $('#unit').onchange();
    }
  };
  includeRoster();
  function includeRoster(){
    for(const sprint of workspace){
      for(const name of [...Object.keys(sprint.Capacity||{}),...(sprint.Tasks||[]).map(task=>task.Assignee)]){
        if(name&&!team.some(m=>nameKey(m.Name)===nameKey(name)))team.push({Name:name});
      }
    }
  }
  const sprints=workspace.filter(s=>s.ID!=='backlog').sort((a,b)=>a.Start.localeCompare(b.Start));
  if(!sprints.length){
    main.innerHTML=`<h1>${pages[path]}</h1><p>${t('Raporlar için bir sprint oluşturun veya demo verilerini açın.','Create a sprint or enable demo data to view reports.')}</p><a class="btn" href="/app">${pages['/app']}</a>`;
    return;
  }
  const selected=sprints.find(s=>s.Status==='active')||sprints.filter(s=>s.Status==='done').at(-1)||sprints[0];
  const hasPoints=sprints.some(s=>s.Tasks?.some(task=>task.Points));
  main.innerHTML=`<div class="title"><h1>${pages[path]}</h1><div class="actions">
    <select id="reportSprint" aria-label="Sprint">${sprints.map(s=>`<option value="${esc(s.ID)}" ${s===selected?'selected':''}>${esc(s.Title)}</option>`).join('')}</select>
    <select id="unit" aria-label="${t('Ölçü','Unit')}"><option value="points">${t('Hikâye puanı','Story points')}</option><option value="tasks" ${hasPoints?'':'selected'}>${t('Görevler','Tasks')}</option></select>
    </div></div><div id="reports"></div>`;
  function draw(){
    resize?.disconnect();
    const byPoints=$('#unit').value==='points';
    const unit=byPoints?'SP':t('görev','tasks');
    const reports=sprints.map(s=>sprintReport(s,workspace,byPoints));
    const current=reports.find(r=>r.sprint.ID===$('#reportSprint').value);
    const closed=reports.filter(r=>r.sprint.Status==='done');
    const average=closed.length?(closed.reduce((sum,r)=>sum+r.delivered,0)/closed.length).toLocaleString(locale,{maximumFractionDigits:1}):'—';
    const peak=Math.max(1,...closed.map(r=>r.delivered));
    const canPlot=current.cutoff>=current.first&&!current.missing&&current.scope.length;
    const noHistory=current.cutoff<current.first?t('Sprint henüz başlamadı.','This sprint has not started.'):
      current.missing?t('Bazı görevlerin başlangıç kaydı eksik. Günlük ilerleme hesaplanamıyor.','Some tasks lack creation history. Daily progress is unavailable.'):t('Bu sprintte görev yok.','No tasks in this sprint.');
    $('#reports').innerHTML=`
      <div class="reportCharts">
        <section><h2>${t('Kalan iş','Burndown')} · ${unit}<span id="burnValue"></span></h2>
          <div class="plotKey"><b>${t('Gerçek','Actual')}</b><span>${t('İdeal','Ideal')}</span> · ${esc(current.sprint.Title)}</div>
          ${canPlot?`<canvas id="burn" aria-label="${t('Günlük kalan iş','Daily work remaining')}"></canvas>`:`<p>${noHistory}</p>`}
          ${byPoints&&current.unestimated?`<p>${t('Tahminsiz görev','Unestimated tasks')} · ${current.unestimated}</p>`:''}
        </section>
        <section><h2>${t('Sprint hızı','Velocity')} · ${unit}<span>${t('Ortalama','Average')} ${average}</span></h2>
          <div class="plotKey">${t('Tamamlanan sprintlerde bitirilen iş','Work delivered in completed sprints')}</div>
          ${closed.length?`<div class="velocity">${closed.map(r=>`<button data-report="${esc(r.sprint.ID)}" title="${esc(r.sprint.Title)}">
          <b>${r.delivered}</b><i style="height:${Math.max(1,160*r.delivered/peak)}px"></i><span>${esc(r.sprint.Title.split(' · ')[0])}</span></button>`).join('')}</div>`:`<p>${t('Tamamlanan sprint yok.','No completed sprints yet.')}</p>`}
        </section>
      </div>
      <section><h2>${t('İş yükü ısı haritası','Workload heatmap')}<span>${t('Atanan / Kapasite · SP','Assigned / Capacity · SP')}</span></h2>
      <div class="heatKey"><span class="lightLoad">1–60%</span><span class="midLoad">61–85%</span><span class="fullLoad">86–100%</span><span class="excess">&gt;100%</span>
        ${t('— Kapasite belirtilmedi','— Capacity unset')}</div>
      <div class="tableScroll"><table class="heat"><thead><tr><th>${t('Üye','Member')}</th>
      ${sprints.map(s=>`<th><button data-report="${esc(s.ID)}" title="${esc(s.Title)}">${esc(s.Title.split(' · ')[0])}</button></th>`).join('')}</tr></thead>
      <tbody>${team.map(member=>`<tr><th>${esc(member.Name)}</th>${sprints.map(s=>{
        const assigned=reports.find(r=>r.sprint===s).scope.filter(task=>nameKey(task.Assignee)===nameKey(member.Name));
        const load=assigned.reduce((sum,task)=>sum+(task.Points||0),0);
        const limit=s.Capacity?.[member.Name];
        const ratio=load/limit;
        const shade=limit==null||!load?'':ratio>1?'excess':ratio>.85?'fullLoad':ratio>.6?'midLoad':'lightLoad';
        const unknown=assigned.some(task=>!task.Points);
        return `<td class="${shade}" title="${esc(s.Title)} · ${esc(member.Name)}">${load}${unknown?'*':''} / ${limit??'—'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>
      <p>${t('* Tahminsiz görevler puan toplamına dahil edilmez.','* Unestimated tasks are excluded from point totals.')}</p></section>
      <section><h2>${t('Geçmiş sprint raporları','Sprint history')}<span>${unit}</span></h2>
      <div class="tableScroll"><table><thead><tr>${['Sprint',t('Tarihler','Dates'),t('Durum','Status'),t('Başlangıçta kalan','Opening work'),t('Kapsam','Scope'),t('Bitirilen','Delivered'),t('Kalan','Remaining'),t('Devralınan görev','Carried in tasks')].map(label=>`<th>${label}</th>`).join('')}</tr></thead>
      <tbody>${reports.slice().reverse().map(r=>`<tr class="${r===current?'focusReport':''}">
        <th><button data-report="${esc(r.sprint.ID)}">${esc(r.sprint.Title)}</button></th>
        <td>${r.sprint.Start} – ${r.sprint.End}</td><td>${states[r.sprint.Status]}</td>
        <td>${r.missing||r.first>r.cutoff?'—':r.initial}</td><td>${r.total}</td><td>${r.delivered}</td><td>${r.total-r.delivered}</td><td>${r.carried}</td></tr>`).join('')}</tbody></table></div>
      <p>${t('Biten sprintler için dönem sonu, diğerleri için güncel kayıtlar kullanılır. Başlangıç değeri ilk günden önceki açık iştir. Eksik geçmişte güncel değerler gösterilir.','Finished sprints use end-of-sprint records. Other sprints and incomplete histories use current values. Opening work is the unfinished work before day one.')}</p></section>`;
    const canvas=$('#burn');
    if(canvas){
      const paint=event=>paintBurndown(canvas,current,unit,event?.offsetX);
      resize=new ResizeObserver(()=>paint());
      resize.observe(canvas);
      canvas.onpointermove=paint;
      canvas.onpointerleave=()=>paint();
      paint();
    }
  }
  $('#unit').onchange=draw;
  $('#reportSprint').onchange=draw;
  $('#reports').onclick=event=>{
    const button=event.target.closest('[data-report]');
    if(!button)return;
    $('#reportSprint').value=button.dataset.report;
    draw();
    main.scrollIntoView({block:'start'});
  };
  draw();
}
