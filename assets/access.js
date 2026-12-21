let access={Role:'admin',User:''},applyUpdate,streamState,streamSource;
const roles=()=>({admin:t('Yönetici','Admin'),editor:t('Düzenleyici','Editor'),viewer:t('İzleyici','Viewer')});
const canWrite=()=>access.Role==='admin'||access.Role==='editor';
function seedAccounts(data){
  data.accounts=data.team.map(({Name},i)=>({User:Name,Role:i===0?'admin':[3,6].includes(i)?'viewer':'editor'}));
  data.edition=7;
}
function setupAccess(config){
  access=config.account;
  let demo;
  if(demoActive){
    demoData('sprints');
    demo=JSON.parse(sessionStorage.getItem(demoKey));
    access=demo.accounts.find(a=>a.User===demo.current)||demo.accounts[0]||{User:'Demo',Role:'admin'};
  }
  document.body.dataset.role=access.Role;
  if(!access.Role)return;
  const button=document.createElement('button');
  button.id='sessionInfo';
  button.innerHTML='<i></i><span></span> · '+esc(roles()[access.Role])+' ▾';
  $('#clock').before(button);
  streamState=(message,ok=false)=>{
    button.querySelector('span').textContent=message;
    button.classList.toggle('online',ok);
  };
  streamState(demoActive?'DEMO':t('Bağlanıyor','Connecting'),demoActive);
  button.onclick=()=>{
    const box=popup(t('Çalışma alanı erişimi','Workspace access'));
    const label=access.User||t('Yerel erişim','Open access');
    const descriptions={
      viewer:t('Görevleri, dosyaları ve raporları görüntüleyebilir.','Can view tasks, files and reports.'),
      editor:t('Sprintleri ve görevleri düzenleyebilir, planlama yapabilir ve dosya paylaşabilir.','Can edit sprints and tasks, plan work and share files.'),
      admin:t('Ekip yönetimi ve silme dahil tüm işlemleri yapabilir.','Can perform all actions, including managing members and deleting records.')
    };
    box.insertAdjacentHTML('beforeend',`<b>${esc(label)} · ${roles()[access.Role]}</b>
      <p>${descriptions[access.Role]}</p>
      <div class="component"><strong>${t('Veri deposu','Storage')}</strong>${demoActive?t('Sekmeye özel örnek veriler','Tab-only demo data'):config.PostgreSQL?'PostgreSQL':t('Yerel JSON','Local JSON')}</div>
      <div class="component"><strong>${t('Oturum','Session')}</strong>${demoActive?'DEMO':config.auth?'CAS SSO':t('SSO kapalı','SSO off')}</div>
      ${demoActive?`<label>${t('Demo hesabı','Demo account')}<select>${demo.accounts.map(a=>`<option value="${esc(a.User)}" ${a.User===access.User?'selected':''}>${esc(a.User)} · ${roles()[a.Role]}</option>`).join('')}</select></label>
      <button class="secondary simulate">${t('Ekip güncellemesini simüle et','Simulate team update')}</button><p role="status"></p>`:!config.auth?`<p>${t('SSO kapalıyken erişimi olan herkes yöneticidir.','Everyone with access is an administrator while SSO is off.')}</p>`:''}`);
    box.showModal();
    if(!demoActive)return;
    box.querySelector('select').onchange=e=>{
      const data=JSON.parse(sessionStorage.getItem(demoKey));
      data.current=e.target.value;
      sessionStorage.setItem(demoKey,JSON.stringify(data));
      location.reload();
    };
    box.querySelector('.simulate').onclick=async()=>{
      const data=JSON.parse(sessionStorage.getItem(demoKey));
      const task=data.sprints.filter(s=>s.Status==='active').flatMap(s=>s.Tasks).find(a=>a.Status!=='done');
      const member=demo.accounts.find(a=>a.User!==access.User&&a.Role!=='viewer');
      const status=box.querySelector('[role=status]');
      if(!task||!member){status.textContent=t('Açık bir görev ve ikinci bir hesap gerekli.','An open task and a second account are required.');return}
      try{
        demoPost({TaskID:task.ID,Author:member.User,Text:'@'+access.User+' '+t('Son değişiklikleri inceleyebilir misin?','Can you review the latest changes?')});
        await syncWorkspace();
        status.textContent=member.User+' · '+taskRef(task)+' · '+t('Yeni yorum bildirimlere eklendi.','New comment added to notifications.');
      }catch(err){status.textContent=err.message}
    };
  };
}

let syncSerial=0;
async function syncWorkspace(){
  const seq=++syncSerial;
  const [items,team]=await Promise.all([api('sprints'),api('team')]);
  if(seq!==syncSerial)return;
  applyUpdate?.(items,team);
  window.dispatchEvent(new CustomEvent('freshTasks',{detail:items}));
  refreshInbox();
}
function startSync(){
  if(!streamState||demoActive)return;
  const live=t('Canlı','Live'),offline=t('Bağlantı yok','Offline');
  function expired(){
    streamSource.close();
    streamState(t('Oturum sona erdi','Session expired'));
    $('#sessionInfo').onclick=()=>location.assign('/login');
  }
  streamSource=new EventSource('/api/events');
  streamSource.addEventListener('expired',expired);
  streamSource.onerror=async()=>{
    streamState(offline);
    try{if(!(await api('config')).account.Role)expired()}catch{}
  };
  streamSource.onmessage=async e=>{
    if(e.data==='-1'){streamState(offline);return}
    try{
      await syncWorkspace();
      streamState(live,true);
    }catch{streamState(offline)}
  };
}
function lockViewer(form){
  if(canWrite())return;
  for(const control of form.querySelectorAll('input,textarea,select,button:not(h2 button,.discuss)'))control.disabled=true;
}
