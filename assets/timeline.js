function createTimeline(){
  const viewport=$('.scroll');
  const chart=$('#timeline');
  const monthFormat=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'});
  const weekFormat=new Intl.DateTimeFormat(locale,{weekday:'short'});
  const year=today.getFullYear();
  const origin=indexOf(year+'-01-01');
  const size=indexOf((year+1)+'-01-01')-origin;
  function clampStart(target){
    return Math.max(origin,Math.min(target,origin+size-columns));
  }
  let first=-2, width=0, columns=0, tasks=[], drag;
  function day(index){
    const date=new Date(today);
    date.setDate(date.getDate()+index);
    return date;
  }
  function indexOf(date){
    return Math.round((new Date(date+'T00:00:00')-today)/86400000);
  }
  const laneCount=3;
  let lanes=Array(laneCount).fill(null);
  let page=0;
  const pager=document.createElement('span');
  pager.className='lanePager';
  pager.innerHTML=`<button type="button" aria-label="${t('Önceki sprintler','Previous sprints')}">↑</button>
    <span></span><button type="button" aria-label="${t('Sonraki sprintler','Next sprints')}">↓</button>`;

  pager.onclick=event=>{
    if(event.target.tagName!=='BUTTON')return;
    event.stopPropagation();
    page+=event.target===pager.firstElementChild?-1:1;
    showRows();
  };

  function showRows(){
    const last=first+columns-1;
    $('#prev').disabled=first===origin;
    $('#next').disabled=last===origin+size-1;
    $('#range').textContent=dateLabel(day(first))+' – '+dateLabel(day(last));
    const visible=tasks.filter(row=>row.end>=first&&row.start<=last);
    const pages=Math.ceil(visible.length/laneCount);
    page=Math.max(0,Math.min(page,pages-1));
    pager.hidden=pages<=1;
    pager.firstElementChild.disabled=page===0;
    pager.lastElementChild.disabled=page>=pages-1;
    pager.querySelector('span').textContent=(page+1)+' / '+pages;

    // Keep overlapping sprints anchored when another enters or leaves the view.
    const group=visible.slice(page*laneCount,(page+1)*laneCount);
    lanes=lanes.map(previous=>group.find(row=>row.sprint.ID===previous?.sprint.ID)||null);
    for(const row of group){
      if(!lanes.includes(row))lanes[lanes.indexOf(null)]=row;
    }
    $('#tracks').innerHTML=lanes.map((row,index)=>{
      if(!row){
        const message=!visible.length&&index===0?t('Bu dönemde sprint yok.','No sprints in this period.'):'';
        return `<div class="track vacant"><span class="trackName">${message}</span></div>`;
      }
      const {sprint,start,end}=row;
      const left=Math.max(0,start-origin);
      const right=Math.min(size,end-origin+1);
      return `<button class="track ${sprint.Status}" data-id="${esc(sprint.ID)}" title="${esc(sprint.Title)} · ${sprint.Start} — ${sprint.End}">
        <span class="trackName"><strong>${esc(sprint.Title)}</strong><span>${states[sprint.Status]} · ${taskCount(sprint)}</span></span>
        <span class="duration" style="left:calc(var(--label) + ${left*width}px);width:${(right-left)*width}px"></span>
      </button>`;
    }).join('');
  }
  function build(){
    if(!viewport.clientWidth)return;
    const label=Math.min(228,Math.max(115,Math.round(viewport.clientWidth*.225)));
    const available=viewport.clientWidth-label;
    columns=Math.max(3,Math.min(16,Math.floor(available/46)));
    width=available/columns;
    first=clampStart(first);

    chart.style.setProperty('--label',label+'px');
    chart.style.width=(label+size*width)+'px';
    const months=[];
    let cells='';
    for(let i=0;i<size;i++){
      const date=day(origin+i);
      const tone=['slate','sea','indigo'][date.getMonth()%3];
      if(i===0||date.getDate()===1)months.push({title:monthFormat.format(date),tone,length:0});
      months.at(-1).length++;
      const weekend=date.getDay()===0||date.getDay()===6;
      const classes=[tone,weekend?'weekend':'',date.getDate()===1?'boundary':'',origin+i===0?'today':''].join(' ');
      cells+=`<div class="dateCell ${classes}" style="width:${width}px"><span>${weekFormat.format(date)}</span><b>${date.getDate()}</b></div>`;
    }
    chart.innerHTML=`<div class="timeHead">
      <div class="corner">Sprint</div>
      <div class="months">${months.map(m=>`<div class="month ${m.tone}" style="width:${m.length*width}px"><span>${m.title}</span></div>`).join('')}</div>
      <div class="datesGrid">${cells}</div>
    </div><div id="tracks"></div>`;
    chart.querySelector('.corner').append(pager);
    viewport.scrollLeft=(first-origin)*width;
    showRows();
  }
  function jump(target){
    first=target;
    build();
  }
  viewport.onscroll=()=>{
    if(!width||!viewport.clientWidth)return;
    const next=clampStart(origin+Math.round(viewport.scrollLeft/width));
    if(next!==first){
      first=next;
      showRows();
    }
  };
  viewport.onpointerdown=e=>{
    if(e.target.closest('button')||e.pointerType!=='mouse'||e.button!==0||!e.target.closest('.timeHead'))return;
    drag={x:e.clientX,left:viewport.scrollLeft};
    viewport.setPointerCapture(e.pointerId);
    viewport.classList.add('dragging');
  };
  viewport.onpointermove=e=>{
    if(drag)viewport.scrollLeft=drag.left+drag.x-e.clientX;
  };
  viewport.onlostpointercapture=()=>{
    drag=null;
    viewport.classList.remove('dragging');
  };
  viewport.onkeydown=e=>{
    if(e.key==='Home'||e.key==='End'){
      e.preventDefault();
      viewport.scrollLeft=e.key==='Home'?0:viewport.scrollWidth;
    }
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      viewport.scrollLeft+=e.key==='ArrowRight'?width:-width;
    }
  };
  let measured=0;
  new ResizeObserver(()=>{
    if(measured!==viewport.clientWidth){
      measured=viewport.clientWidth;
      build();
    }
  }).observe(viewport);
  return {
    render(sprints){
      tasks=sprints.map(sprint=>({sprint,start:indexOf(sprint.Start),end:indexOf(sprint.End)}))
        .sort((a,b)=>a.start-b.start);
      if(!width)build();
      else showRows();
    },
    focus(date){jump(indexOf(date)-2)},
    move(direction){
      const target=clampStart(direction===0?-2:first+direction*7);

      viewport.scrollTo({left:(target-origin)*width,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  };
}


