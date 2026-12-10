/* Inspector Hub: Inspector day planners, shared via Google Sheets append-only event log. */
(function(){
'use strict';
const $=id=>document.getElementById(id),str=v=>String(v??'').trim();
const esc=v=>str(v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const SHEET='Inspector Day Planner',CACHE='inspectorDayPlannerCloudCacheV1',PENDING='inspectorDayPlannerPendingV1';
let person='',date='',data={},pending=[],status='Loading shared plans...',query='',weekFilter=false,hideBackshift=false,started=false,busy=false,requesting=false;
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function inspector(){
 let name='';try{name=typeof getInspector==='function'?getInspector():localStorage.getItem('activeInspector')||'';}catch(e){}
 name=str(name);if(/^(?:m\.?\s*skinner|michael\s+skinner)$/i.test(name)&&Number(localStorage.getItem('michaelLoginExpiresAt')||0)>Date.now())return'Michael';
 if(/^(?:a\.?|ali|alan)\s+duncan$/i.test(name))return 'Ali';
 return /^(?:drew(?:\s+fairbairn)?|a\.?\s*fairbairn|ali\s+fairbairn)$/i.test(name)?'Drew':'';
}
function local(){
 try{data=JSON.parse(localStorage.getItem(CACHE)||'{}')||{};}catch(e){data={};}
 try{pending=JSON.parse(localStorage.getItem(PENDING)||'[]')||[];}catch(e){pending=[];}
}
function keep(){
 try{localStorage.setItem(CACHE,JSON.stringify(data));localStorage.setItem(PENDING,JSON.stringify(pending));}catch(e){status='Local storage unavailable — check cloud connection';}
}
function key(p,d,s){return p+'|'+d+'|'+s;}
function aliService(service,model){
 return model.strathtayService(service)&&/\b(?:arbroath|perth|blairgowrie|forfar)\b/i.test(service.route);
}
function services(){
 const m=window.InspectorCoverageModel;if(!m)return[];
 const now=new Date(),MS=86400000;
 const inArea=person==='Ali'?s=>aliService(s,m):m.fifeService;
 return m.status(m.defs()).filter(inArea).map(s=>{
  const last=m.date(s.item?.date||s.original?.date||'');
  const dt=last?new Date(last+'T12:00:00'):null;
  const days=dt&&!isNaN(dt)?Math.floor((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate()))/MS):Infinity;
  const rank=!last?0:(s.override?.status==='NOT_CHECKED'||!s.checked||days>14?1:2);
  return {...s,rank,days,last,flag:['NEVER CHECKED','OVERDUE','RECENT'][rank]};
 }).sort((a,b)=>a.rank-b.rank||b.days-a.days||str(a.code).localeCompare(str(b.code),undefined,{numeric:true}));
}
function isBackshift(s,day){const weekday=new Date(day+'T12:00:00').getDay();return (window.InspectorCoverageOperatingPattern?.(s)?.markers||[]).some(label=>{const m=label.match(/^Back shift only(?: \((Mon–Sat|Mon–Fri|Sat|Sun)\))?$/i);if(!m)return false;return !m[1]||m[1]==='Mon–Sat'&&weekday>=1||m[1]==='Mon–Fri'&&weekday>=1&&weekday<=5||m[1]==='Sat'&&weekday===6||m[1]==='Sun'&&weekday===0;});}
function timesLink(s){
 const route=str(window.InspectorCoverageTimetableUrl?.(s)||'');
 return /^https:\/\/(?:www\.)?bustimes\.org\/services\/[a-z0-9/_-]+(?:\?[a-z0-9=&_%.-]*)?$/i.test(route)?route:'';
}
const isCustomTask=id=>id.startsWith('task:');
const highImportanceSuffix=':HIGH';
function parse(rows){
 const result={};
 (rows||[]).forEach(r=>{
  if(!Array.isArray(r)||r.length<7||!['Michael','Drew','Ali'].includes(str(r[1])))return;
  const p=str(r[1]),d=str(r[2]),id=str(r[3]);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!id)return;
  const k=key(p,d,id),at=str(r[0]),event=str(r[5]);
  if(result[k]&&result[k].stamp>at)return;
  const custom=isCustomTask(id);
  const code=custom?str(r[4]).replace(/^Task: /,''):str(r[4]);
  const notes=custom?str(r[7]).replace(/^Notes: /,''):str(r[7]);
  result[k]={stamp:at,person:p,date:d,serviceId:id,code,route:str(r[6]),notes,done:str(r[8])==='YES',highImportance:event.endsWith(highImportanceSuffix),deleted:event==='REMOVE',tx:str(r[9])};
 });
 return result;
}
function endpoint(){
 if(typeof WEB_APP_URL!=='string'||!WEB_APP_URL)throw Error('Google Sheets connection unavailable');
 return WEB_APP_URL;
}
async function getCloud(){
 const url=endpoint()+(endpoint().includes('?')?'&':'?')+'sheet='+encodeURIComponent(SHEET)+'&_='+Date.now();
 const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Sheet returned '+r.status);
 const j=await r.json();if(!Array.isArray(j?.data))throw Error('Sheet read failed');
 return j.data;
}
function found(rows,tx){return rows.some(r=>Array.isArray(r)&&str(r[9])===tx);}
async function send(row){
 await fetch(endpoint(),{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({sheet:SHEET,row})});
}
async function refresh(){
 if(busy)return;busy=true;status='Refreshing Google Sheets…';render();
 try{
  const rows=await getCloud(),remote=parse(rows);
  data={...remote};pending.forEach(p=>{
   if(!found(rows,p.tx)){const k=key(p.person,p.date,p.serviceId);if(!data[k]||data[k].stamp<=p.stamp)data[k]=p.item;}
  });
  pending=pending.filter(p=>!found(rows,p.tx));keep();
  status=pending.length?'Some changes not yet confirmed by Google Sheets':'Google Sheets synced ✓';
 }catch(e){status='Google Sheets unavailable — showing cached entries';}
 finally{busy=false;render();}
 if(pending.length)sync();
}
let syncing=false;
async function sync(){
 if(syncing||!pending.length)return;syncing=true;
 try{
  for(const p of pending.slice()){
   let rows;try{rows=await getCloud();}catch(e){break;}
   if(found(rows,p.tx)){pending=pending.filter(x=>x.tx!==p.tx);keep();continue;}
   // Avoid repeating an uncertain POST, which could overwrite a newer edit.
   if(p.sent)continue;
   p.sent=true;keep();
   try{await send(p.row);}catch(e){}
   try{rows=await getCloud();if(found(rows,p.tx)){pending=pending.filter(x=>x.tx!==p.tx);keep();}}catch(e){}
  }
 }finally{syncing=false;status=pending.length?'Changes awaiting Google Sheets confirmation. Use REFRESH to check.':'Google Sheets synced ✓';render();}
}
const drafts=new Map();
function change(s,event,notes,done,highImportance){
 if(!person||!date)return;
 const id=s.id||s.serviceId;
 const entryKey=key(person,date,id);
 const old=data[entryKey]||s;
 const stamp=new Date().toISOString(),tx=stamp+'-'+Math.random().toString(36).slice(2,10);
 const item={stamp,person,date,serviceId:id,code:str(s.code||old.code),route:str(s.route||old.route),notes:str(notes??old?.notes),done:done??old?.done??false,highImportance:event!=='REMOVE'&&(highImportance??old.highImportance??false),deleted:event==='REMOVE',tx};
 // Prefix free text in Sheet rows so leading '=' stays literal.
 const custom=isCustomTask(id);
 const code=custom?'Task: '+item.code:item.code;
 const savedNotes=custom&&item.notes?'Notes: '+item.notes:item.notes;
 const savedEvent=item.highImportance?event+highImportanceSuffix:event;
 const row=[stamp,person,date,id,code,savedEvent,item.route,savedNotes,item.done?'YES':'NO',tx];
 data[entryKey]=item;
 if(event==='NOTES'||event==='REMOVE')drafts.delete(entryKey);
 pending.push({...item,item,row,sent:false});keep();render();sync();
}
// Project the last event for each item onto the selected day. A rollover
// needs no new Sheet row until someone actually changes the carried item.
function activeItems(){
 const latest=new Map();
 for(const item of Object.values(data)){
  if(item.person!==person||item.date>date)continue;
  const previous=latest.get(item.serviceId);
  if(!previous||previous.date<item.date)latest.set(item.serviceId,item);
 }
 return [...latest.values()].filter(item=>!item.deleted&&(!item.done||item.date===date))
  .sort((a,b)=>Number(a.done)-Number(b.done)||Number(!!b.highImportance)-Number(!!a.highImportance)||a.code.localeCompare(b.code,undefined,{numeric:true}));
}
function driverId(driver){return 'driver:'+driver.employeeNumber;}
function style(){
 if($('dpOneTapStyle'))return;
 const s=document.createElement('style');
 s.id='dpOneTapStyle';
 s.textContent=`
  #michaelDayPlanner{color:#e8f3fb}
  #michaelDayPlanner .dpBox{min-width:0;background:#102c40;border:1px solid #426982;border-radius:12px;padding:16px;margin:0 0 12px}
  #michaelDayPlanner h2,#michaelDayPlanner h3{color:#f1b95f;margin:0 0 10px}
  #michaelDayPlanner .dpHeader{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:12px;margin-top:12px}
  #michaelDayPlanner .dpToolbar{grid-column:1/-1}
  #michaelDayPlanner .dpColumns{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:start;gap:12px}
  #michaelDayPlanner .dpFields{display:flex;flex-wrap:wrap;gap:10px}
  #michaelDayPlanner label{flex:1;min-width:0;font-size:13px;font-weight:bold;display:flex;flex-direction:column;gap:5px}
  #michaelDayPlanner input,#michaelDayPlanner select,#michaelDayPlanner textarea{box-sizing:border-box;width:100%;border:1px solid #5a829e;border-radius:7px;background:#0d2232;color:white;padding:8px;font:inherit;min-height:42px}
  #michaelDayPlanner textarea{min-height:75px;margin:8px 0;display:block}
  #michaelDayPlanner .dpSearchBox summary{font-weight:bold;color:#f1b95f;cursor:pointer}
  #michaelDayPlanner .dpSearchBox[open]>summary{margin-bottom:12px}
  #michaelDayPlanner .dpList{max-height:min(490px,55vh);overflow:auto}
  #michaelDayPlanner .dpItem{padding:10px 0;border-bottom:1px solid #36566b;display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
  #michaelDayPlanner .dpItem:last-child{border:0}
  #michaelDayPlanner .dpPlanItem{padding:12px;border:1px solid #36566b;border-radius:9px;background:#0d2232;margin-top:9px}
  #michaelDayPlanner .dpPlanItem.dpHighImportance{border-color:#f1b95f;border-left:4px solid #f1b95f;background:#263126}
  #michaelDayPlanner .dpHighLabel{display:inline-block;color:#ffdb97;font-size:12px;font-weight:bold;margin:0 0 4px}
  #michaelDayPlanner .dpPlanItem>.dpItem{padding:0;margin-bottom:8px;border:0}
  #michaelDayPlanner .dpText{flex:1;min-width:0;overflow-wrap:anywhere}
  #michaelDayPlanner .dpMuted,#michaelDayPlanner .dpStatus{font-size:13px;color:#c3d4df;margin:4px 0}
  #michaelDayPlanner .dpBtns{display:flex;flex-wrap:wrap;gap:6px}
  #michaelDayPlanner .dpBtn{box-sizing:border-box;background:#24536e;color:white;border:1px solid #6488a0;border-radius:7px;padding:7px 9px;font-weight:bold;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none;min-height:40px;text-align:center}
  #michaelDayPlanner .dpBtn.primary{background:#eab758;color:#102538}
  #michaelDayPlanner .dpBtn:disabled{opacity:.55;cursor:default}
  #michaelDayPlanner .dpWeekFilter{flex-direction:row;align-items:center;gap:8px;margin:10px 0;cursor:pointer}
  #michaelDayPlanner .dpWeekFilter input{width:18px;min-height:18px;height:18px;flex:none;accent-color:#eab758}
  #michaelDayPlanner .dpTaskForm{margin-top:10px}
  #michaelDayPlanner .dpTaskForm .dpBtns{margin-top:8px}
  #michaelDayPlanner .dpNotes{margin-top:8px;font-size:13px}
  #michaelDayPlanner .dpNotes summary{cursor:pointer}
  #michaelDayPlanner .dpTag,#michaelDayPlanner .dpCount{font-size:12px;color:#ffd38c}
  #michaelDayPlanner .dpPlanItem .dpTag{display:block;margin-bottom:4px}
  #michaelDayPlanner .dpServiceMarkers{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
  #michaelDayPlanner .dpServiceSchedule{list-style:none;padding:0;margin:5px 0;font-size:12px;color:#c3d4df}
  #michaelDayPlanner .dpServiceSchedule li+li{margin-top:3px}
  #michaelDayPlanner .dpServiceMarker{background:#254b64;color:#e6f5ff;border:1px solid #6c9bb6;border-radius:5px;padding:2px 5px;font-size:12px;font-weight:bold}
  #michaelDayPlanner .dpCount{margin-left:4px}
  #michaelDayPlanner .dpPhoneViews,#michaelDayPlanner #dpMinimisePlan{display:none}
  body:is(.display-phone,.display-plus) #michaelDayPlanner .dpColumns{grid-template-columns:minmax(0,1fr);gap:0}
  body:is(.display-phone,.display-plus) #michaelDayPlanner .dpPhoneViews{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;position:sticky;top:0;z-index:2;padding:6px;margin-bottom:10px;background:#102c40;border-radius:9px}
  body:is(.display-phone,.display-plus) #michaelDayPlanner .dpPhoneViews button{justify-content:center;min-height:44px}
  #michaelDayPlanner .dpPhoneViews button[aria-pressed="true"]{background:#eab758;color:#102538}
  body:is(.display-phone,.display-plus) #michaelDayPlanner #dpMinimisePlan{display:inline-flex;min-height:44px;margin-bottom:8px}
  body:is(.display-phone,.display-plus) #michaelDayPlanner #dpMinimisePlan[aria-expanded="false"]~#dpPlanContent,
  body:is(.display-phone,.display-plus) #michaelDayPlanner[data-phone-view="plan"] #dpAttention,
  body:is(.display-phone,.display-plus) #michaelDayPlanner:not([data-phone-view="plan"]) #dpPlanPanel,
  body:is(.display-phone,.display-plus) #michaelDayPlanner[data-phone-view="drivers"] #dpServicesPanel,
  body:is(.display-phone,.display-plus) #michaelDayPlanner[data-phone-view="services"] #dpDriversPanel{display:none}
  @media(max-width:780px){
   #michaelDayPlanner .dpColumns{grid-template-columns:minmax(0,1fr);gap:0}
  }
  @media(max-width:410px){
   #michaelDayPlanner .dpHeader{grid-template-columns:minmax(0,1fr)}
  }
  @media print{
   #michaelDayPlanner .dpSearchBox,#michaelDayPlanner .dpTaskForm,#michaelDayPlanner .dpBtn,#michaelDayPlanner .backBtn{display:none!important}
   #michaelDayPlanner .dpColumns{display:block}
   body:is(.display-phone,.display-plus) #michaelDayPlanner .dpPhoneViews{display:none}
  }
 `;
 document.head.appendChild(s);
}
function build(){
 if(!person||!window.InspectorCoverageModel)return;
 const home=$('home'),nav=home?.querySelector('.nav'),host=document.querySelector('.machine');if(!nav||!host)return;
 style();
 if(!$('dpNavButton')){const b=document.createElement('button');b.id='dpNavButton';b.type='button';b.dataset.open='michaelDayPlanner';b.innerHTML='<span class="navIcon">🗓️</span>My Day Planner';nav.insertBefore(b,nav.firstChild?.nextSibling||null);}
 if(!$('michaelDayPlanner')){
  const sec=document.createElement('section');sec.id='michaelDayPlanner';sec.className='section';
  sec.dataset.phoneView='plan';
  sec.innerHTML=`<button class="backBtn" data-open="home">← Back</button>
   <header class="dpBox dpHeader">
    <div><h2 id="dpTitle">Day Planner</h2><p id="dpStatus" class="dpStatus" role="status"></p></div>
    <label>Plan date<input id="dpDate" type="date"></label>
    <div class="dpBtns dpToolbar">
     <button id="dpRefresh" class="dpBtn" type="button">Refresh from Google Sheets</button>
     ${person==='Michael'?`<button id="dpCopyServices" class="dpBtn" type="button">Copy services to text</button>
     <button id="dpDownloadPrintable" class="dpBtn" type="button">Download printable (50 × 180 mm)</button>`:''}
    </div>
   </header>
   <div class="dpPhoneViews" role="group" aria-label="Planner views">
    <button type="button" class="dpBtn" data-dp-view="plan" aria-controls="dpPlanPanel" aria-pressed="true">Your plan</button>
    <button type="button" class="dpBtn" data-dp-view="drivers" aria-controls="dpDriversPanel" aria-pressed="false">Drivers</button>
    <button type="button" class="dpBtn" data-dp-view="services" aria-controls="dpServicesPanel" aria-pressed="false">Services</button>
   </div>
   <div class="dpColumns">
    <section class="dpBox" id="dpPlanPanel">
     <h3>Your plan <span id="dpCount" class="dpCount">0</span></h3>
     <button id="dpMinimisePlan" type="button" class="dpBtn" aria-controls="dpPlanContent" aria-expanded="true">Minimise plan</button>
     <div id="dpPlanContent">
      <button id="dpAddCustomTask" type="button" class="dpBtn primary" aria-controls="dpTaskForm" aria-expanded="false">Add custom task</button>
      <form id="dpTaskForm" class="dpTaskForm" hidden>
       <label>Task<input id="dpTaskTitle" type="text" required></label>
       <div class="dpBtns">
        <button type="submit" class="dpBtn primary">Add to planner</button>
        <button id="dpCancelTask" type="button" class="dpBtn">Cancel</button>
       </div>
      </form>
      <div id="dpPlanned"></div>
     </div>
    </section>
    <div id="dpAttention">
     <details class="dpBox dpSearchBox" id="dpServicesPanel" open>
      <summary>Services needing attention</summary>
      <label>Search services<input id="dpSearch" type="search" placeholder="Service or place"></label>
      <label class="dpWeekFilter"><input id="dpWeekFilter" type="checkbox">Not checked in the last 7 days</label><button type="button" class="dpBtn" id="dpBackshiftFilter" aria-pressed="false">Hide backshift services</button>
      <p class="dpMuted">Markers use the timetable for 7–13 December 2026. Counts cover both directions. Times are at each journey’s starting stop. Departures marked “next day” belong to the previous evening’s timetable.</p>
      <div id="dpServices" class="dpList"></div>
     </details>
    </div>
   </div>`;
  const addTask=sec.querySelector('#dpAddCustomTask');
  const taskForm=sec.querySelector('#dpTaskForm');
  const taskTitle=sec.querySelector('#dpTaskTitle');
  function closeTaskForm(){
   taskForm.reset();
   taskTitle.setCustomValidity('');
   taskForm.hidden=true;
   addTask.setAttribute('aria-expanded','false');
   addTask.focus();
  }
  addTask.addEventListener('click',()=>{
   if(!taskForm.hidden){closeTaskForm();return;}
   taskForm.hidden=false;
   addTask.setAttribute('aria-expanded','true');
   taskTitle.focus();
  });
  sec.querySelector('#dpCancelTask').addEventListener('click',closeTaskForm);
  taskTitle.addEventListener('input',()=>taskTitle.setCustomValidity(''));
  taskForm.addEventListener('submit',e=>{
   e.preventDefault();
   if(!person||inspector()!==person)return;
   const title=str(taskTitle.value);
   if(!title){
    taskTitle.setCustomValidity('Enter a task.');
    taskTitle.reportValidity();
    return;
   }
   change({id:'task:'+crypto.randomUUID(),code:title},'ADD','',false);
   closeTaskForm();
  });
  const servicesPanel=sec.querySelector('#dpServicesPanel');
  const drivers=document.createElement('details');
  drivers.id='dpDriversPanel';
  drivers.className='dpBox dpSearchBox';
  drivers.open=true;
  drivers.innerHTML=`<summary>Drivers needing attention</summary>
   <p class="dpMuted">Drivers never checked or last checked more than 14 days ago.</p>
   <div class="dpFields">
    <label>Depot<select id="dpDriverDepot"><option value="">All depots</option></select></label>
    <label>Search drivers<input id="dpDriverSearch" type="search" placeholder="Name or employee number"></label>
   </div>
   <p id="dpDriverStatus" class="dpMuted" role="status"></p>
   <div id="dpDriverList" class="dpList"></div>`;
  let driversToCheck=[],loaded=false;
  function showDrivers(){
   const depot=drivers.querySelector('#dpDriverDepot').value;
   const query=str(drivers.querySelector('#dpDriverSearch').value).toLowerCase();
   const matches=driversToCheck.filter(d=>(!depot||d.depot===depot)&&
    (d.name.toLowerCase().includes(query)||d.employeeNumber.toLowerCase().includes(query)));
   const active=new Set(activeItems().map(item=>item.serviceId));
   drivers.querySelector('#dpDriverList').innerHTML=matches.map(d=>{
    const added=active.has(driverId(d));
    const last=d.lastChecked;
    const label=last?'Last checked '+last.slice(8,10)+'/'+last.slice(5,7)+'/'+last.slice(0,4):'Never checked';
    return `<div class="dpItem"><div class="dpText"><strong>${esc(d.name)}</strong>
     <div class="dpMuted">${esc(d.depot||'Depot not recorded')} · Employee ${esc(d.employeeNumber)}</div>
     <div class="dpMuted">${esc(label)}</div></div>
     <button type="button" class="dpBtn primary" data-dp-add-driver="${esc(driverId(d))}"${added?' disabled':''}>${added?'Added':'Add to planner'}</button></div>`;
   }).join('')||(loaded?'<p class="dpMuted">No matching drivers need attention.</p>':'');
  }
  let loading=false;
  async function refreshDrivers(){
   if(!sec.classList.contains('active')||!drivers.open||loading)return;
   const owner=person;
   const message=drivers.querySelector('#dpDriverStatus');
   loading=true;
   message.textContent='Loading driver check dates…';
   try{
    const roster=await window.InspectorDriverLastChecks.load();
    if(owner!==person||!drivers.isConnected)return;
    const cutoff=new Date();
    cutoff.setDate(cutoff.getDate()-14);
    const cutoffDate=iso(cutoff);
    driversToCheck=roster.filter(d=>!d.lastChecked||(/^\d{4}-\d{2}-\d{2}$/.test(d.lastChecked)&&d.lastChecked<cutoffDate))
     .sort((a,b)=>a.lastChecked.localeCompare(b.lastChecked)||a.name.localeCompare(b.name));
    const select=drivers.querySelector('#dpDriverDepot'),selected=select.value;
    const depots=[...new Set(roster.map(d=>d.depot).filter(Boolean))].sort();
    select.replaceChildren(new Option('All depots',''),...depots.map(d=>new Option(d,d)));
    select.value=depots.includes(selected)?selected:'';
    loaded=true;
    message.textContent='';
    showDrivers();
   }catch(e){
    message.textContent=loaded?'Could not refresh driver check dates. Showing the last loaded results.':'Could not load driver check dates. Use Refresh from Google Sheets to retry.';
   }finally{
    loading=false;
   }
  }
  sec.querySelector('#dpAttention').appendChild(drivers);
  const viewButtons=sec.querySelectorAll('[data-dp-view]');
  viewButtons.forEach(button=>button.addEventListener('click',()=>{
   const view=button.dataset.dpView;
   sec.dataset.phoneView=view;
   sec.scrollIntoView({block:'start'});
   viewButtons.forEach(tab=>tab.setAttribute('aria-pressed',String(tab===button)));
   if(view==='services')servicesPanel.open=true;
   if(view==='drivers'){
    drivers.open=true;
    if(!loaded)refreshDrivers();
   }
  }));
  const minimise=sec.querySelector('#dpMinimisePlan');
  minimise.addEventListener('click',()=>{
   const expand=minimise.getAttribute('aria-expanded')==='false';
   minimise.setAttribute('aria-expanded',String(expand));
   minimise.textContent=expand?'Minimise plan':'Show plan';
  });
  drivers.addEventListener('click',e=>{
   const button=e.target.closest('[data-dp-add-driver]');
   if(!button||button.disabled||inspector()!==person)return;
   const driver=driversToCheck.find(d=>driverId(d)===button.dataset.dpAddDriver);
   if(!driver)return;
   const id=driverId(driver);
   if(activeItems().some(item=>item.serviceId===id))return;
   change({id,code:driver.name,route:driver.depot},'ADD','',false);
  });
  sec.addEventListener('dp-render',()=>{if(drivers.open&&loaded)showDrivers();});
  drivers.addEventListener('toggle',refreshDrivers);
  drivers.querySelector('#dpDriverDepot').addEventListener('change',showDrivers);
  drivers.querySelector('#dpDriverSearch').addEventListener('input',showDrivers);
  sec.querySelector('#dpRefresh').addEventListener('click',refreshDrivers);
  sec.querySelector('#dpBackshiftFilter').addEventListener('click',()=>{hideBackshift=!hideBackshift;try{localStorage.setItem('inspectorDayPlannerHideBackshift:'+person,String(hideBackshift));}catch(e){}render();});
  sec.addEventListener('dp-open',()=>{
   servicesPanel.open=true;
   if(drivers.open)refreshDrivers();
   else drivers.open=true;
  });
  host.appendChild(sec);
 }
 $('dpDate').value=date;$('dpTitle').textContent=person.toUpperCase()+'’S DAY PLANNER';$('dpSearch').value=query;$('dpWeekFilter').checked=weekFilter;const backshiftButton=$('dpBackshiftFilter');backshiftButton.textContent=hideBackshift?'Show backshift services':'Hide backshift services';backshiftButton.setAttribute('aria-pressed',String(hideBackshift));backshiftButton.classList.toggle('primary',hideBackshift);
}
function serviceText(){
 const all=services(),today=new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'});
 return ['STAGECOACH EAST SCOTLAND — SERVICE CHECK STATUS',...(person==='Ali'?['Arbroath, Perth, Blairgowrie and Forfar']:[]),'Report date: '+today,'Total services: '+all.length,'',...all.map(s=>{
  const last=s.last?'Last checked: '+s.last+' | Days since last check: '+(Number.isFinite(s.days)?s.days:'Unknown'):'Never checked';
  return 'Service '+str(s.code)+' — '+str(s.route)+'\n'+last;
 })].join('\n\n');
}
function downloadPrintable(){
 const rows=services();
 if(!rows.length){status='No services available to print. Refresh your service coverage and try again.';render();return;}
 try{
  if(!window.InspectorHubTicket?.download)throw Error('Ticket generator unavailable');
  const result=window.InspectorHubTicket.download(rows,new Date());
  status='Downloaded '+result.count+' service statuses as a 50 × 180 mm PDF. Print at actual size (100%).';
 }catch(e){console.warn('Service status ticket',e);status='Unable to create ticket: '+(e?.message||'Please try again.');}
 render();
}
async function copyServices(){
 const all=services();if(!all.length){status='No services are available to copy yet.';render();return;}
 const content=serviceText();
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(content);
  else{
   const area=document.createElement('textarea');area.value=content;area.setAttribute('readonly','');
   area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();
   const ok=document.execCommand('copy');area.remove();if(!ok)throw Error('Copy unavailable');
  }
  status='Copied '+all.length+' services with last check dates. Paste into Word.';
 }catch(e){status='Unable to copy automatically. Please allow clipboard access and try again.';}
 render();
}
function render(){
 if(!person||!$('michaelDayPlanner'))return;
 $('dpStatus').textContent=status;
 const all=services(),filtered=all.filter(s=>(!hideBackshift||!isBackshift(s,date))&&(!weekFilter||!Number.isFinite(s.days)||s.days>=7)&&(!query||(s.code+' '+s.route).toLowerCase().includes(query)));
 const active=new Set(activeItems().map(p=>p.serviceId));
 $('dpServices').innerHTML=filtered.map(s=>{
  const added=active.has(s.id),url=timesLink(s);
  const operating=window.InspectorCoverageOperatingPattern?.(s);
  const markers=operating?.markers||[];
  const lastCheck=s.last?'Last checked '+s.last+' · '+(Number.isFinite(s.days)?s.days+' day'+(s.days===1?'':'s')+' since last check':'Date unavailable'):'Never checked · no recorded date';
  return `<div class="dpItem">
   <div class="dpText">
    <strong>${esc(s.code)}</strong> <span class="dpTag">${esc(s.flag)}</span>
    ${markers.length?`<div class="dpServiceMarkers">${markers.map(label=>`<span class="dpServiceMarker">${esc(label)}</span>`).join('')}</div>`:''}
    <div class="dpMuted">${esc(s.route)}</div>
    ${operating?`<ul class="dpServiceSchedule" aria-label="Scheduled departures">${operating.departures.map(([days,summary])=>`<li><strong>${esc(days)}</strong> · ${esc(summary)}</li>`).join('')}</ul>`:''}
    <div class="dpMuted">${esc(lastCheck)}</div>
   </div>
   <div class="dpBtns">
    <button type="button" class="dpBtn primary" data-dp-add="${esc(s.id)}"${added?' disabled':''}>${added?'Added':'Add to planner'}</button>
    ${url?`<a class="dpBtn" target="_blank" rel="noopener noreferrer" href="${esc(url)}">Timetable ↗</a>`:'<span class="dpMuted">Timetable unavailable</span>'}
   </div>
  </div>`;
 }).join('')||'<p class="dpMuted">No matching services.</p>';
 const items=activeItems();
 const list=$('dpPlanned');
 const expanded=new Set([...list.querySelectorAll('details[open]')].map(el=>el.dataset.dpDetails));
 const focused=document.activeElement;
 const focusedNote=list.contains(focused)?focused.dataset.dpNote:undefined;
 const selection=focusedNote?[focused.selectionStart,focused.selectionEnd]:null;
 $('dpCount').textContent=items.length;
 list.innerHTML=items.map(p=>{
  const driver=p.serviceId.startsWith('driver:');
  const custom=isCustomTask(p.serviceId);
  const label=custom?'Custom task':driver?'Driver':'Service';
  const service=driver||custom?null:all.find(s=>s.id===p.serviceId);
  const url=driver||custom?'':timesLink(service||p);
  const id=esc(p.serviceId),note=drafts.get(key(person,date,p.serviceId))??p.notes;
  const subtitle=driver?[p.route,'Employee '+p.serviceId.slice(7)].filter(Boolean).join(' · '):p.route;
  return `<article class="dpPlanItem${p.highImportance?' dpHighImportance':''}">
   <div class="dpItem"><div class="dpText">
    <span class="dpTag">${label}${p.done?' · Complete':p.date<date?' · Carried forward':''}</span>
    ${p.highImportance?'<span class="dpHighLabel">High importance</span><br>':''}
    <strong>${esc(p.code)}</strong><div class="dpMuted">${esc(subtitle)}</div>
   </div><button type="button" class="dpBtn${p.done?'':' primary'}" data-dp-done="${id}">${p.done?'Undo':'Mark complete'}</button></div>
   <div class="dpBtns">
    ${url?`<a class="dpBtn" target="_blank" rel="noopener noreferrer" href="${esc(url)}">Timetable ↗</a>`:''}
    <button type="button" class="dpBtn" data-dp-importance="${id}">${p.highImportance?'Clear high importance':'Mark high importance'}</button>
    <button type="button" class="dpBtn" data-dp-remove="${id}">Remove</button>
   </div>
   <details class="dpNotes" data-dp-details="${id}"${expanded.has(p.serviceId)?' open':''}>
    <summary>${note?'View or edit notes':'Add notes'}</summary>
    <textarea aria-label="Notes for ${esc(p.code)}" data-dp-note="${id}">${esc(note)}</textarea>
    <button type="button" class="dpBtn" data-dp-save="${id}">Save notes</button>
   </details>
  </article>`;
 }).join('')||'<p class="dpMuted">Add a custom task or choose a service or driver from the attention lists.</p>';
 if(focusedNote){
  const replacement=[...list.querySelectorAll('[data-dp-note]')].find(el=>el.dataset.dpNote===focusedNote);
  if(replacement){replacement.focus({preventScroll:true});replacement.setSelectionRange(...selection);}
 }
 $('michaelDayPlanner').dispatchEvent(new Event('dp-render'));
}
let followToday=true;

window.inspectorRouteHubPriorities=function(){
 if(!person||inspector()!==person||!$('loginPage')?.classList.contains('hidden'))return null;
 const all=services(),today=iso(new Date()),latest=new Map();
 for(const item of Object.values(data)){if(item.person!==person||item.date>today)continue;const old=latest.get(item.serviceId);if(!old||old.date<item.date)latest.set(item.serviceId,item);}
 return all.map(s=>{const p=latest.get(s.id),planned=!!p&&!p.deleted&&!p.done;const url=timesLink(s),slug=url?new URL(url).pathname.split('/').filter(Boolean).at(-1):'';return {code:str(s.code),slug,route:str(s.route),flag:s.flag,last:s.last,planned,highImportance:planned&&!!p.highImportance};}).filter(s=>s.slug);
};
function visibility(){
 const who=inspector();
 if(!who){if($('michaelDayPlanner')?.classList.contains('active')&&typeof openSection==='function')openSection('home');$('michaelDayPlanner')?.remove();$('dpNavButton')?.remove();person='';return;}
 if(who!==person){$('michaelDayPlanner')?.remove();person=who;date=iso(new Date());followToday=true;query='';try{weekFilter=localStorage.getItem('inspectorDayPlannerWeekFilter:'+who)==='true';}catch(e){weekFilter=false;}try{hideBackshift=localStorage.getItem('inspectorDayPlannerHideBackshift:'+who)==='true';}catch(e){hideBackshift=false;}status='Loading Google Sheets…';}
 if(followToday)date=iso(new Date());
 build();render();if(!requesting){requesting=true;refresh().finally(()=>requesting=false);}
}
function init(){
 if(started)return;started=true;local();visibility();
 document.addEventListener('inspector-hub-login-change',visibility);
 window.addEventListener('storage',e=>{if(e.key==='activeInspector'||e.key==='michaelLoginExpiresAt')visibility();if(e.key===CACHE||e.key===PENDING){local();render();}});
 document.addEventListener('click',e=>{
  const t=e.target;if(t.closest?.('[data-open="michaelDayPlanner"]')){setTimeout(()=>{visibility();$('michaelDayPlanner')?.dispatchEvent(new Event('dp-open'));},30);return;}if(!person)return;
  const b=t.closest?.('[data-dp-add],[data-dp-save],[data-dp-done],[data-dp-importance],[data-dp-remove]');
  if(b){
   const sv=b.dataset.dpAdd||b.dataset.dpSave||b.dataset.dpDone||b.dataset.dpImportance||b.dataset.dpRemove;
   if(b.hasAttribute('data-dp-add')){const s=services().find(x=>x.id===sv);if(s&&!activeItems().some(item=>item.serviceId===sv))change(s,'ADD','',false);}
   const item=activeItems().find(p=>p.serviceId===sv);
   if(item&&b.hasAttribute('data-dp-save')){
    const note=[...$('dpPlanned').querySelectorAll('[data-dp-note]')].find(el=>el.dataset.dpNote===sv);
    if(note)change(item,'NOTES',note.value,item.done);
   }
   if(item&&b.hasAttribute('data-dp-done'))change(item,'DONE',item.notes,!item.done);
   if(item&&b.hasAttribute('data-dp-importance'))change(item,'IMPORTANCE',item.notes,item.done,!item.highImportance);
   if(item&&b.hasAttribute('data-dp-remove')&&confirm('Remove '+item.code+' from your plan?'))change(item,'REMOVE',item.notes,item.done);
   return;
  }
  if(t.closest?.('#dpRefresh'))refresh();
  if(t.closest?.('#dpCopyServices')){copyServices();return;}
  if(t.closest?.('#dpDownloadPrintable')){downloadPrintable();return;}
 });
 document.addEventListener('input',e=>{
  if(e.target.id==='dpSearch'){query=str(e.target.value).toLowerCase();render();}
  if(e.target.dataset.dpNote)drafts.set(key(person,date,e.target.dataset.dpNote),e.target.value);
 });
 document.addEventListener('change',e=>{
  if(e.target.id==='dpDate'&&/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){date=e.target.value;followToday=date===iso(new Date());render();}
  if(e.target.id==='dpWeekFilter'){weekFilter=e.target.checked;try{localStorage.setItem('inspectorDayPlannerWeekFilter:'+person,String(weekFilter));}catch(e){}render();}
  
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){visibility();}});
 window.addEventListener('inspector-service-master-updated',render);
 const previous=window.renderAll;if(typeof previous==='function'&&!previous.inspectorDayPlannerWrapped){
  const wrapped=function(...args){const x=previous.apply(this,args);render();return x;};wrapped.inspectorDayPlannerWrapped=true;window.renderAll=wrapped;
 }
 setInterval(()=>{if(person&&$('michaelDayPlanner')?.classList.contains('active')){
  if(followToday&&date!==iso(new Date())){date=iso(new Date());$('dpDate').value=date;}
  refresh();
 }},120000);
}
let tries=0;const timer=setInterval(()=>{if(window.InspectorCoverageModel&&document.querySelector('.machine')&&$('home')&&typeof getInspector==='function'){clearInterval(timer);init();}else if(++tries>90)clearInterval(timer);},200);
})();