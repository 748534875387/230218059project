const en=localStorage.lang==='en', t=(tr,eng)=>en?eng:tr;
function sampleWorkspace(english=en){
  const t=(tr,eng)=>english?eng:tr;
  const team=[
    ['Emre Kaya',t('Teknik lider','Tech lead')],
    ['Selin Yılmaz',t('Ön yüz geliştirici','Frontend developer')],
    ['Daniel Brooks',t('Platform mühendisi','Platform engineer')],
    ['Ece Aydın',t('Ürün tasarımcısı','Product designer')],
    ['Mert Demir',t('Arka uç geliştirici','Backend developer')],
    ['Mina Chen',t('Test mühendisi','QA engineer')],
    ['Kerem Şahin',t('Ürün sahibi','Product owner')],
    ['Amara Cole',t('Veri mühendisi','Data engineer')]
  ].map(([Name,Role],Avatar)=>({Name,Role,Avatar,Version:1}));

  function date(offset){
    const d=new Date();
    d.setDate(d.getDate()+offset);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  function sprint(number,start,Status,title,Goal,work){
    const ID='demo-'+number;
    const Tasks=work.map(([person,Priority,Status,Title],index)=>({
      ID:ID+'-'+index,Title,Priority,Status,Assignee:team[person].Name,Version:1
    }));
    return {ID,Title:'Sprint '+number+' · '+title,Goal,Status,Start:date(start),End:date(start+13),Logs:[],Tasks};
  }
  const sprints=[
    sprint(14,-6,'active',t('Ödeme akışı','Checkout'),
      t('Mobil cihazlarda ödeme sürecini üç adıma indirip çift tahsilatı önleyin.','Reduce mobile checkout to three steps and prevent duplicate charges.'),[
        [4,'urgent','active',t('Ödeme tekrarlarında aynı işlem anahtarını kullan','Reuse the transaction key on payment retries')],
        [1,'high','active',t('Teslimat ve fatura adresi formlarını birleştir','Merge shipping and billing address forms')],
        [2,'high','review',t('Ödeme gecikmesi için alarm eşiklerini ayarla','Tune payment latency alerts')],
        [5,'high','todo',t('Bağlantı kesintisi sonrası ödeme testini otomatikleştir','Automate checkout tests after a network drop')],
        [7,'medium','active',t('Sepeti terk etme oranını cihaz türüne göre ölç','Measure cart abandonment by device')],
        [3,'medium','done',t('Kart reddi için hata ekranını tasarla','Design the declined card screen')],
        [0,'high','review',t('Banka geri çağrılarının imza kontrolünü doğrula','Verify signature checks for bank callbacks')],
        [6,'medium','done',t('Misafir ödemesi kabul kriterlerini netleştir','Define guest checkout acceptance criteria')],
        [1,'low','todo',t('Sipariş özetine indirim satırı ekle','Show discounts in the order summary')]
      ]),
    sprint(15,8,'planned',t('Sipariş takibi','Order tracking'),
      t('Müşteriler kargo durumunu ve tahmini teslim gününü sipariş detayında görebilsin.','Show shipment status and expected delivery date on each order.'),[
        [0,'high','todo',t('Kargo durumları için ortak olay şemasını tanımla','Define a common shipment event schema')],
        [4,'high','todo',t('Kargo sağlayıcısının bildirimlerini işle','Process carrier updates')],
        [3,'medium','todo',t('Teslimat zaman çizelgesini tasarla','Design the delivery timeline')],
        [1,'medium','todo',t('Sipariş detayına kargo bilgilerini ekle','Add tracking details to the order page')],
        [5,'high','todo',t('Sırasız gelen kargo bildirimlerini test et','Test out-of-order shipment events')],
        [6,'low','todo',t('Gecikme bildirimlerinin metnini hazırla','Write delayed shipment messages')]
      ]),
    sprint(13,-20,'done',t('Stok doğruluğu','Inventory accuracy'),
      t('Eşzamanlı siparişlerde stok aşımını önleyin ve süresi dolan rezervasyonları bırakın.','Prevent overselling during concurrent orders and release expired reservations.'),[
        [4,'urgent','done',t('Stok rezervasyonunu tek işlemde tamamla','Reserve inventory in one transaction')],
        [2,'high','done',t('Süresi geçen rezervasyonlar için işçi servisi kur','Deploy the expired reservation worker')],
        [7,'medium','done',t('Depo ve mağaza stok farklarını raporla','Report warehouse and storefront stock mismatches')],
        [5,'high','done',t('Son ürün için eşzamanlı sipariş testi yaz','Test concurrent orders for the last item')],
        [0,'medium','done',t('Yoğun trafik yük testi sonuçlarını incele','Review peak traffic load test results')]
      ])
  ];
  const history=[
    [12,t('Ürün arama','Product search'),
      t('Yazım hatalarında ilgili sonuçları gösterin ve filtreleri hızlandırın.','Return relevant results for misspellings and accelerate catalog filters.'),[
        [0,'high','Arama dizini geçişini planla','Plan search index migration'],
        [1,'medium','Seçili filtreleri URL ile eşleştir','Sync selected filters with the URL'],
        [2,'high','Arama kümesi için yedek düğüm kur','Add a replica to the search cluster'],
        [3,'medium','Sonuç bulunamadı ekranını tasarla','Design the empty search state'],
        [4,'high','Türkçe karakterleri arama dizininde normalize et','Normalize Turkish characters in the index'],
        [5,'medium','Hatalı yazılan marka adlarını test et','Test misspelled brand names'],
        [6,'low','En sık aranan kategorileri önceliklendir','Prioritize frequently searched categories'],
        [7,'high','Sonuçsuz aramaları raporla','Report searches with zero results'],
        [7,'medium','Arama süresi dağılımını ölç','Measure search latency distribution']
      ]],
    [11,t('İade süreci','Returns'),
      t('Müşteriler destek talebi açmadan kısmi iade başlatabilsin.','Allow partial returns without contacting support.'),[
        [3,'high','Ürün bazlı iade akışını çiz','Map the item-level return flow'],
        [1,'high','İade adedi seçicisini ekle','Build the return quantity selector'],
        [4,'high','İade tutarını indirimlere göre hesapla','Prorate discounts on refunds'],
        [0,'urgent','Çift iade riskini işlem kilidiyle gider','Lock transactions to prevent duplicate refunds'],
        [5,'high','Kısmi iade senaryolarını otomatikleştir','Automate partial refund scenarios'],
        [6,'medium','İade uygunluk kurallarını belgele','Document return eligibility rules'],
        [3,'medium','Kargo kodu ekranını sadeleştir','Simplify the return label screen'],
        [2,'medium','İade kuyruğuna hata alarmı ekle','Alert on failed return jobs']
      ]],
    [10,t('Mobil hız','Mobile performance'),
      t('Mobil ürün sayfasının ana içeriğini 2,5 saniye içinde yükleyin.','Load the main product content within 2.5 seconds on mobile.'),[
        [2,'high','Görsel önbellek sürelerini ayarla','Tune image cache lifetimes'],
        [1,'high','Ürün görselleri için duyarlı boyutlar ekle','Serve responsive product images'],
        [1,'medium','Yorum bileşenini gecikmeli yükle','Defer the review widget'],
        [3,'medium','Ürün kartı yükleme durumunu tasarla','Design product card loading states'],
        [7,'medium','Mobil yükleme sürelerini tarayıcıya göre ayır','Segment mobile load times by browser'],
        [5,'high','Yavaş bağlantıda performans testi çalıştır','Run performance tests on slow connections'],
        [0,'high','Derleme boyutu sınırlarını belirle','Define bundle size budgets']
      ]],
    [9,t('Hesap erişimi','Account access'),
      t('Oturum yönetimini yenileyin ve şifre sıfırlama taleplerini izleyin.','Update session management and monitor password reset requests.'),[
        [0,'high','Oturum süresi politikasını gözden geçir','Review session expiry policy'],
        [4,'urgent','Sıfırlama bağlantılarını tek kullanımlık yap','Make password reset links single use'],
        [2,'high','E-posta teslim hatalarını izle','Monitor email delivery failures'],
        [5,'high','Süresi dolan bağlantıları test et','Test expired reset links'],
        [6,'medium','Hesap kurtarma metinlerini onayla','Approve account recovery copy'],
        [6,'low','Destek ekibi için geçiş notlarını hazırla','Prepare rollout notes for support'],
        [7,'medium','Başarısız giriş eğilimlerini raporla','Report failed sign-in trends'],
        [1,'medium','Oturum listesine cihaz adlarını ekle','Display device names in session history']
      ]]
  ];
  for(const [number,title,goal,tasks] of history){
    const work=tasks.map(([owner,priority,tr,eng])=>[owner,priority,'done',t(tr,eng)]);
    sprints.push(sprint(number,(number-14)*14-6,'done',title,goal,work));
  }
  seedDetails(sprints,english);
  const workspace={team,sprints,english};
  seedPlanning(workspace);
  seedAnalytics(workspace);
  seedDiscussion(workspace);
  seedAccounts(workspace);
  return workspace;
}

const demoKey='trackSprint.demo';
const demoActive=sessionStorage.getItem(demoKey)!==null;
const demoButton=document.getElementById('demo');
demoButton.setAttribute('aria-pressed',String(demoActive));
demoButton.title=demoActive?t('Kendi verilerime dön','Return to my data'):t('Örnek verileri yükle','Load sample data');
demoButton.onclick=()=>{
  for(const k of Object.keys(sessionStorage))if(k.startsWith('demo.read'))sessionStorage.removeItem(k);
  if(demoActive) sessionStorage.removeItem(demoKey);
  else sessionStorage.setItem(demoKey,JSON.stringify(sampleWorkspace()));
  if(location.hash.startsWith('#board/'))history.replaceState(null,'',location.pathname);
  location.reload();
};
window.addEventListener('pageshow',()=>{
  if(demoActive!==(sessionStorage.getItem(demoKey)!==null))location.reload();
});

// Only the tab's sample workspace receives edits while the toggle is on.
function demoData(route,body){
  const data=JSON.parse(sessionStorage.getItem(demoKey));
  if(!data.edition){
    const added=sampleWorkspace(data.english).sprints.slice(3).filter(s=>s.ID!=='backlog');
    data.sprints.push(...added);
    data.edition=2;
    sessionStorage.setItem(demoKey,JSON.stringify(data));
  }
  if(data.edition<3){
    const samples=sampleWorkspace(data.english).sprints.flatMap(s=>s.Tasks);
    for(const task of data.sprints.flatMap(s=>s.Tasks)){
      const example=samples.find(item=>item.ID===task.ID);
      if(example&&task.Version===1&&task.Assignee===example.Assignee)Object.assign(task,example);
      else Object.assign(task,{Type:'feature',Description:'',Points:0,Deadline:'',Subtasks:[],Activity:[]});
    }
    data.edition=3;
    sessionStorage.setItem(demoKey,JSON.stringify(data));
  }
  if(data.edition<4){
    seedPlanning(data);
    sessionStorage.setItem(demoKey,JSON.stringify(data));
  }
  if(data.edition<5){
    seedAnalytics(data);
    sessionStorage.setItem(demoKey,JSON.stringify(data));
  }
  if(data.edition<6){
    seedDiscussion(data);
    sessionStorage.setItem(demoKey,JSON.stringify(data));
  }
  if(data.edition<7){
    seedAccounts(data);
    sessionStorage.setItem(demoKey,JSON.stringify(data));
  }
  if(data.english!==en){
    const original=sampleWorkspace(data.english);
    const translated=sampleWorkspace(en);
    data.team.forEach(member=>{
      const i=original.team.findIndex(m=>m.Name===member.Name);
      if(member.Role===original.team[i]?.Role)member.Role=translated.team[i].Role;
    });
    const oldTasks=original.sprints.flatMap(s=>s.Tasks);
    const newTasks=translated.sprints.flatMap(s=>s.Tasks);
    for(const sprint of data.sprints){
      const index=original.sprints.findIndex(s=>s.ID===sprint.ID);
      if(index>=0){
        sprint.Title=translated.sprints[index].Title;
        sprint.Goal=translated.sprints[index].Goal;
      }
      for(const task of sprint.Tasks||[]){
        const i=oldTasks.findIndex(item=>item.ID===task.ID);
        if(i<0)continue;
        for(const event of task.Activity||[]){
          if(event.Sample)event.After=newTasks[i].Activity.find(e=>e.Sample===event.Sample)?.After||event.After;
        }
        for(const field of ['Title','Description']){
          if(task[field]===oldTasks[i][field])task[field]=newTasks[i][field];
        }
        task.Subtasks.forEach((step,j)=>{
          if(step.Title===oldTasks[i].Subtasks[j]?.Title)step.Title=newTasks[i].Subtasks[j].Title;
        });
      }
    }
    data.english=en;
    sessionStorage.setItem(demoKey,JSON.stringify(data));
  }
  if(!body)return data[route];
  if(!canWrite()||access.Role!=='admin'&&(route==='team'||body.Delete))throw Error(t('Yetkiniz yok.','Permission denied.'));
  if(body.Plan){
    moveDemoTasks(data.sprints,body.Plan);
    sessionStorage.setItem(demoKey,JSON.stringify(data));
    return data.sprints;
  }
  if(body.Delete){
    const request=body.Delete;
    if(request.Kind==='member'){
      const key=nameKey(request.Name);
      const remaining=directory.filter(m=>nameKey(m.Name)!==key);
      const recipient=remaining.find(m=>m.Name===request.ReassignTo);
      if(request.ReassignTo&&!recipient)throw Error(t('Üye bulunamadı.','Member not found.'));
      data.team=remaining;
      for(const s of data.sprints)if(s.Capacity)delete s.Capacity[request.Name];
      for(const sprint of data.sprints){
        for(const task of sprint.Tasks){
          if(nameKey(task.Assignee)===key){
            const previous={...task};
            task.Assignee=recipient?.Name||'';
            logDemoChange(task,previous);
            task.Version++;
          }
        }
      }
    }else if(request.Kind==='sprint'){
      data.sprints=data.sprints.filter(s=>s.ID!==request.SprintID);
    }else if(request.Kind==='task'){
      const sprint=data.sprints.find(s=>s.ID===request.SprintID);
      sprint.Tasks=sprint.Tasks.filter(task=>task.ID!==request.TaskID);
    }
    validateGraph(data.sprints);
    sessionStorage.setItem(demoKey,JSON.stringify(data));
    return data[route];
  }
  if(route==='team'){
    const member=body.Member;
    const index=data.team.findIndex(m=>nameKey(m.Name)===nameKey(member.Name));
    member.Version++;
    if(index<0)data.team.push(member);
    else data.team[index]=member;
  }else if(!body.ID){
    if(!body.Title.trim()||body.End<body.Start)throw Error(t('Sprint bilgilerini kontrol edin.','Check the sprint details.'));
    data.sprints.unshift({...body,ID:crypto.randomUUID(),Status:'planned',Logs:[],Tasks:[]});
  }else{
    const sprint=data.sprints.find(s=>s.ID===body.ID);
    if(body.Task){
      const task=body.Task;
      if(!task.Title.trim())throw Error(t('Görev adı gerekli.','A task title is required.'));
      logDemoChange(task,sprint.Tasks.find(item=>item.ID===task.ID));
      task.Version=(task.Version||0)+1;
      if(task.ID)sprint.Tasks=sprint.Tasks.map(item=>item.ID===task.ID?task:item);
      else sprint.Tasks.push({...task,ID:crypto.randomUUID()});
    }else{
      sprint.Status=body.Status;
      if(body.Note?.trim())sprint.Logs.push(new Date().toISOString().slice(0,10)+' · '+body.Note);
    }
  }
  validateGraph(data.sprints);
  sessionStorage.setItem(demoKey,JSON.stringify(data));
  return data[route];
}






function logDemoChange(task,old){
  const events=task.Activity=[...(old?.Activity||[])];
  function record(Field,Before='',After=''){
    events.push({Field,Before:String(Before),After:String(After),At:new Date().toISOString()});
  }
  if(!old)record('Created');
  const keys=old?['Title','Assignee','Priority','Status','Points','Type','Deadline']:['Assignee','Status'];
  for(const key of keys){
    if((old?.[key]??'')!==(task[key]??''))record(key,old?.[key],task[key]);
  }
  if(JSON.stringify(old?.DependsOn||[])!==JSON.stringify(task.DependsOn||[]))record('Dependencies',old?.DependsOn?.length||0,task.DependsOn?.length||0);
  if(old&&old.Description!==task.Description)record('Description');
  if(JSON.stringify(old?.Subtasks||[])!==JSON.stringify(task.Subtasks||[])){
    record('Subtasks',checklistCount(old?.Subtasks),checklistCount(task.Subtasks));
  }
}

function seedDetails(sprints,english){
  const tr=(turkish,englishText)=>english?englishText:turkish;
  const criteria={
    'demo-14':[
      ['bug','Tekrarlanan isteklerde tek ödeme kaydı oluşmalı.','Repeated requests must create one charge.','Zaman aşımını üret','Reproduce timeout','Banka kayıtlarını karşılaştır','Compare bank records'],
      ['improvement','Aynı adresi kullan seçeneği form değerlerini korumalı.','Keep entered values when switching between shared and separate addresses.','Adres doğrulama','Address validation','Mobil düzen','Mobile layout'],
      ['debt','P95 gecikmesi beş dakika boyunca iki saniyeyi aşarsa uyar.','Alert when p95 latency exceeds two seconds for five minutes.','Eşiği yapılandır','Configure threshold','Deneme alarmı gönder','Send test alert'],
      ['bug','Test ortamında banka yanıtı bekleniyor. Bağlantı geri geldiğinde sipariş durumunu doğrula.','Waiting on sandbox bank responses. Verify the order state after reconnecting.','Ağ kesintisini simüle et','Simulate network loss','Siparişi doğrula','Verify order'],
      ['research','Mobil ve masaüstü dönüşüm oranlarını son yedi gün için karşılaştır.','Compare mobile and desktop conversion over the last seven days.','Olayları grupla','Group events','Oranları karşılaştır','Compare conversion'],
      ['improvement','Kart reddedildiğinde sepeti koru ve farklı kart öner.','Keep the cart and suggest a different card after a decline.','Hata metni','Error copy','Prototip testi','Prototype test'],
      ['bug','Geçersiz imzalı bildirimler ödeme durumunu değiştirmemeli.','Callbacks with invalid signatures must leave payment status intact.','Test verisi hazırla','Prepare fixtures','Olumsuz senaryoyu çalıştır','Run negative test'],
      ['research','Hesap açmadan ödeme ve e-posta onayı adımlarını belgele.','Document guest checkout and email confirmation steps.','Senaryoları yaz','Draft scenarios','Ekip onayı al','Collect feedback'],
      ['feature','İndirim tutarını vergiden önce ayrı bir satırda göster.','Display the discount on a separate line before tax.','Tutarı hesapla','Calculate discount','Özeti güncelle','Update summary']
    ]
  };
  const checks=[
    ['Kabul kriterlerini doğrula','Verify acceptance criteria','Test sonucunu kaydet','Record test outcome'],
    ['Mevcut akışı incele','Inspect current flow','Değişikliği doğrula','Validate change'],
    ['Örnek veri hazırla','Prepare sample data','Sonuçları paylaş','Share results']
  ];
  for(const sprint of sprints){
    sprint.Tasks.forEach((task,i)=>{
      const detail=criteria[sprint.ID]?.[i];
      const fallback=checks[i%checks.length];
      task.Type=detail?.[0]||['feature','improvement','debt','research','bug'][i%5];
      task.Description=detail?tr(detail[1],detail[2]):task.Title+'. '+sprint.Goal;
      task.Points=[8,5,3,5,3,2,5,2,1][i%9];
      if(task.ID==='demo-14-3')task.Status='blocked';
      const start=new Date(sprint.Start+'T00:00:00Z');
      const dateAt=offset=>new Date(+start+offset*86400000);
      task.Deadline=dateAt(task.Status==='blocked'?5:7+i%7).toISOString().slice(0,10);
      const steps=detail?detail.slice(3):fallback;
      task.Subtasks=[0,2].map(k=>({Title:tr(steps[k],steps[k+1]),
        Done:task.Status==='done'||(task.Status!=='todo'&&k===0)}));
      task.Activity=[];
      function event(day,Field,Before='',After=''){
        const timestamp=dateAt(day);
        timestamp.setUTCHours(9,i*4+task.Activity.length);
        task.Activity.push({At:timestamp.toISOString(),Field,Before,After});
      }
      const created=task.Status==='todo'?-10:-2;
      event(created,'Created');
      event(created,'Assignee','',task.Assignee);
      event(created,'Status','','todo');
      if(task.Status!=='todo'){
        event(0,'Status','todo','active');
        event(1,'Subtasks','0/2','1/2');
        if(task.Priority==='urgent')event(2,'Priority','high','urgent');
        if(task.Status==='done'){
          event(3,'Status','active','review');
          event(4,'Subtasks','1/2','2/2');
          event(5,'Status','review','done');
        }else if(task.Status!=='active')event(3,'Status','active',task.Status);
      }
    });
  }
}


function seedPlanning(data){
  const text=(turkish,english)=>data.english?english:turkish;
  const ideas=[
    ['Mobil cüzdan desteği','Mobile wallet support','feature','high',8,1],
    ['İade taleplerini CSV olarak dışa aktar','Export return requests as CSV','feature','medium',3,7],
    ['Kargo takibi için erişilebilirlik testi','Accessibility test for shipment tracking','improvement','high',5,5],
    ['Ödeme kuyruğunda tekrarları önle','Deduplicate payment queue events','debt','high',5,4],
    ['Arama dizini maliyet analizi','Search index cost analysis','research','low',3,2],
    ['Kaydedilen adreslerde ilçe hatası','Incorrect district in saved addresses','bug','medium',2,0],
    ['Teslimat seçeneklerini karşılaştır','Compare delivery options','research','medium',null,null]
  ];
  const backlog={ID:'backlog',Status:'backlog',Title:'Backlog',Logs:[],Tasks:ideas.map(([tr,en,type,priority,points,person],i)=>({
    ID:'demo-80-'+i,Version:1,Title:text(tr,en),Assignee:data.team[person]?.Name||'',Priority:priority,
    Status:'todo',Type:type,Points:points||0,Description:'',Deadline:'',Subtasks:[],Activity:[
      {Field:'Created',At:new Date(Date.now()-(i+2)*86400000).toISOString()}
    ]
  }))};
  data.sprints.push(backlog);
  const tasks=data.sprints.flatMap(s=>s.Tasks||[]);
  function link(id,dependency){
    const task=tasks.find(item=>item.ID===id);
    if(task&&tasks.some(item=>item.ID===dependency)&&['todo','blocked'].includes(task.Status)){
      task.DependsOn=[dependency];
    }
  }
  link('demo-14-3','demo-14-0');
  link('demo-14-8','demo-14-7');
  link('demo-15-1','demo-15-0');
  link('demo-15-3','demo-15-2');
  link('demo-80-2','demo-15-3');
  link('demo-80-0','demo-80-3');
  for(const sprint of data.sprints.filter(s=>s.ID==='demo-14'||s.ID==='demo-15')){
    sprint.Capacity=Object.fromEntries(data.team.map((member,i)=>[member.Name,[8,8,5,5,8,5,3,5][i]??5]));
  }
  const carried=tasks.find(task=>task.ID==='demo-14-0');
  if(carried){
    carried.Activity.splice(3,0,{At:carried.Activity[2]?.At||new Date().toISOString(),Field:'Sprint',Before:'Sprint 13',After:'Sprint 14'});
  }
  data.edition=4;
}

function moveDemoTasks(items,plan){
  const target=items.find(s=>s.ID===plan.Target);
  if(!target||target.Status==='done')throw Error(t('Hedef geçersiz.','Invalid destination.'));
  if(plan.Capacity){
    target.Capacity=plan.Capacity;
    return;
  }
  const source=items.find(s=>s.ID===plan.Source);
  const moving=source.Tasks.filter(task=>Object.hasOwn(plan.Tasks,task.ID));
  if(source===target||moving.length!==Object.keys(plan.Tasks).length||
    moving.some(task=>task.Status==='done'||task.Version!==plan.Tasks[task.ID])){
    throw Error(t('Görevler değişti. Sayfayı yenileyin.','Tasks changed. Refresh the page.'));
  }
  for(const task of moving){
    task.Activity??=[];
    task.Activity.push({At:new Date().toISOString(),Field:'Sprint',Before:source.Title,After:target.Title,FromID:source.ID,ToID:target.ID});
    task.Version++;
    target.Tasks.push(task);
  }
  source.Tasks=source.Tasks.filter(task=>!Object.hasOwn(plan.Tasks,task.ID));
}




// Spread sample work over the sprint, retaining any edits made in older demo tabs.
function seedAnalytics(data){
  for(const sprint of data.sprints){
    if(!/^demo-1[0-5]$|^demo-9$/.test(sprint.ID))continue;
    const number=Number(sprint.ID.slice(5));
    if(!sprint.Capacity){
      sprint.Capacity=Object.fromEntries(data.team.map((member,i)=>[member.Name,3+((number+i*3)%6)]));
    }
    const stamp=(offset,hour)=>new Date(Date.parse(sprint.Start)+(offset*24+hour)*3600000).toISOString();
    sprint.Tasks.forEach((task,i)=>{
      if(task.Version!==1||!task.ID.startsWith(sprint.ID+'-'))return;
      const finished=number===14?i===5?2:5:2+(i*3+number)%12;
      const days={Created:-2,Assignee:-2,Priority:1};
      for(const event of task.Activity){
        let day=days[event.Field];
        if(event.Field==='Status'){
          day={todo:-2,active:Math.max(0,finished-4),review:finished-1,done:finished,blocked:3}[event.After];
          if(number===14&&event.After==='active')day=i%2;
          if(number===14&&event.After==='review')day=Math.min(4,day);
        }
        if(event.Field==='Subtasks')day=event.After==='2/2'?finished:number===14?1:Math.max(0,finished-3);
        if(number===15||task.Status==='todo')day=-10;
        if(day!=null)event.At=stamp(day,event.Field==='Status'&&event.After==='done'?15:8+i%5);
      }
      if(task.ID==='demo-14-0'){
        for(const event of task.Activity){
          if(event.Field==='Sprint')Object.assign(event,{FromID:'demo-13',ToID:'demo-14',At:stamp(0,5)});
          if(['Created','Assignee'].includes(event.Field)||event.After==='todo')event.At=stamp(-15,9);
        }
      }
      if(task.ID==='demo-14-1'||number<14&&i===1){
        task.Activity.push({At:stamp(1,13),Field:'Points',Before:'3',After:String(task.Points)});
      }
      task.Activity.sort((a,b)=>Date.parse(a.At)-Date.parse(b.At));
    });
  }
  data.edition=5;
}
