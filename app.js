const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbz3LPrQ7Y1b7Suq7OvYSyoqoW4iYrAzNjBq6Li7t4SbtrfriBjH16e5iGG2ZRTKyjzk0A/exec';
const sheets = ['Inspections','NSA Faults','Driver Reports','Early Running','Ticket Log','Other Work'];
let cloud = Object.fromEntries(sheets.map(s => [s, []]));
let tickets = JSON.parse(localStorage.getItem('cloudTickets') || '[]');
let lastTicket = tickets.length ? tickets.at(-1).type : 'None';
let checkFilter = localStorage.getItem('checkFilter') || 'today';
let nsaFilter='today';

const $ = id => document.getElementById(id);
function today(){return new Date().toLocaleDateString();}
function now(){return new Date().toLocaleTimeString();}
function esc(v){return `"${String(v ?? '').replace(/"/g,'""')}"`;}
function formatDateValue(v){if(v===undefined||v===null||v==='')return'-';const s=String(v);const d=new Date(s);if(!isNaN(d))return d.toLocaleDateString('en-GB');return s;}
function formatTimeValue(v){if(v===undefined||v===null||v==='')return'-';const s=String(v);const d=new Date(s);if(!isNaN(d))return d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});if(/^\d{1,2}:\d{2}/.test(s))return s.slice(0,5);return s;}
function normaliseDateForSave(v){if(!v)return new Date().toLocaleDateString('en-GB');const d=new Date(v+'T00:00:00');return isNaN(d)?v:d.toLocaleDateString('en-GB');}
function normaliseTimeForSave(v){if(!v)return new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});return String(v).slice(0,5);}
// Visual cloud progress replaces the old text-only cloud-status messages.
// A percentage is shown only for successful sheet reads, never for an opaque POST.
let cloudReadProgress={active:false,total:0,done:0,failed:0};
let cloudProgressMessage='Cloud ready.';
function ensureCloudProgress(){
 const status=$('syncStatus');if(!status)return null;
 if(status.dataset.cloudProgressReady!=='1'){
  status.dataset.cloudProgressReady='1';
  status.classList.add('hubCloudProgress');
  status.setAttribute('role','region');status.setAttribute('aria-label','Google Sheets connection progress');
  const style=document.createElement('style');style.id='hubCloudProgressStyle';
  if(!document.getElementById(style.id)){
   style.textContent=[
    '#home #syncStatus.hubCloudProgress{display:block;box-sizing:border-box;background:#102a3d;border:1px solid #426b86;border-radius:10px;padding:9px 11px;margin:9px 0;color:#ecf4fa}',
    '#home .hubCloudProgressHead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;font-size:11px;font-weight:900}',
    '#home .hubCloudProgressLabel{color:#dce7ef}',
    '#home .hubCloudProgressState{color:#edc17b;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:10px}',
    '#home .hubCloudProgressTrack{position:relative;width:100%;height:10px;border:1px solid #466681;background:#20394d;box-sizing:border-box;border-radius:99px;overflow:hidden}',
    '#home .hubCloudProgressDetail{margin-top:7px;font-size:12px}',
    '#home .hubCloudProgressFill{width:0;height:100%;border-radius:99px;background:#e9b458;transition:width .2s ease}',
    '#home .hubCloudProgressTrack.isComplete .hubCloudProgressFill{background:#45b682}',
    '#home .hubCloudProgressTrack.isBusy::after{content:"";position:absolute;inset:0 auto 0 -30%;width:28%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.32),transparent);animation:hubCloudScan 1.5s linear infinite}',
    '@keyframes hubCloudScan{to{transform:translateX(480%)}}',
    '@media(prefers-reduced-motion:reduce){#home .hubCloudProgressTrack.isBusy::after{animation:none}}'
   ].join('');
   document.head.appendChild(style);
  }
  status.innerHTML='<div class="hubCloudProgressHead"><strong class="hubCloudProgressLabel">GOOGLE SHEETS</strong><span class="hubCloudProgressState" id="hubCloudProgressState">READY</span></div><div class="hubCloudProgressTrack" id="hubCloudProgressTrack" role="progressbar" aria-label="Shared cloud data synchronisation" aria-valuemin="0" aria-valuemax="100"><div class="hubCloudProgressFill" id="hubCloudProgressFill"></div></div><div class="hubCloudProgressDetail" id="hubCloudProgressDetail" aria-live="polite" hidden></div>';
 }
 return status;
}
function renderCloudProgress(){
 const status=ensureCloudProgress();if(!status)return;
 const indicator=$('hubCloudProgressState'),track=$('hubCloudProgressTrack'),fill=$('hubCloudProgressFill');
 if(!indicator||!track||!fill)return;
 const message=String(cloudProgressMessage||'').toLowerCase();
 const loading=cloudReadProgress.active;
 const sending=/saving|submitting|syncing|upload/i.test(message);
 const delayed=/failed|delayed|unavailable|not submitted|not saved/i.test(message);
 const sent=/saved to cloud|inspection submitted|protected locally/i.test(message);
 let percentage=null,state='READY',complete=false,busy=false;
 if(loading||/cloud data loaded|cloud updated/i.test(message)){
  const {total,done,failed}=cloudReadProgress;
  percentage=total?Math.round((done-failed)/total*100):null;
  busy=loading;
  state=loading?'LOADING '+(done)+' / '+total:(failed?'PARTIAL · '+percentage+'%':'COMPLETE');
  complete=!loading&&failed===0;
 }else if(delayed){state='SYNC DELAYED';}
 else if(sending){state='SYNCING';busy=true;}
 else if(sent){state='SENT · NOT VERIFIED';}
 else if(/confirmed in google sheets/i.test(message)){state='CONFIRMED';percentage=100;complete=true;}
 indicator.textContent=state;
 track.classList.toggle('isBusy',busy);
 track.classList.toggle('isComplete',complete);
 fill.style.width=percentage===null?'0%':percentage+'%';
 if(percentage===null)track.removeAttribute('aria-valuenow');
 else track.setAttribute('aria-valuenow',String(percentage));
 const detail=$('hubCloudProgressDetail');
 if(detail){
  detail.hidden=loading||!cloudReadProgress.failed;
  detail.textContent=detail.hidden?'':'Could not load: '+cloudReadProgress.failedSheets.join(', ')+'.';
 }
 status.setAttribute('aria-description',cloudProgressMessage);
}
function setStatus(t){cloudProgressMessage=String(t||'');renderCloudProgress();}

function download(name,text){const b=new Blob([text],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();}
function openSection(id){const target=$(id);if(!target)return;document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));target.classList.add('active');window.scrollTo(0,0);}
let pendingInspector='';
const MICHAEL_LOGIN_SESSION='michaelLoginVerified';
const MICHAEL_LOGIN_EXPIRY='michaelLoginExpiresAt';
const MICHAEL_LOGIN_DURATION=60*60*1000;
let michaelLoginTimer=null;
function michaelSessionExpiry(){
 const expires=Number(localStorage.getItem(MICHAEL_LOGIN_EXPIRY));
 return Number.isFinite(expires)&&expires>0?expires:0;
}
function michaelSessionActive(){
 return getInspector()==='M Skinner' && michaelSessionExpiry()>Date.now();
}
function clearMichaelLoginState(){
 if(michaelLoginTimer!==null){clearTimeout(michaelLoginTimer);michaelLoginTimer=null;}
 sessionStorage.removeItem(MICHAEL_LOGIN_SESSION);
 localStorage.removeItem(MICHAEL_LOGIN_EXPIRY);
}
function scheduleMichaelLoginExpiry(){
 if(michaelLoginTimer!==null){clearTimeout(michaelLoginTimer);michaelLoginTimer=null;}
 if(!michaelSessionActive())return;
 michaelLoginTimer=setTimeout(checkMichaelLoginExpiry,Math.max(1,michaelSessionExpiry()-Date.now()));
}
function checkMichaelLoginExpiry(){
 const name=getInspector();
 if(name==='M Skinner'&&michaelSessionActive()){
  hideLogin();
  return;
 }
 if(name!=='M Skinner'&&sessionStorage.getItem(MICHAEL_LOGIN_SESSION)!=='1')return;
 const wasMichael=name==='M Skinner';
 clearMichaelLoginState();
 if(wasMichael)localStorage.removeItem('activeInspector');
 updateLoggedInDisplay();
 showLogin();
 const label=$('loginSelectionText');
 if(wasMichael&&label)label.textContent='Michael Skinner login expired after one hour. Enter your PIN to log in again.';
}
function restoreMichaelLogin(){
 if(getInspector()==='M Skinner'&&michaelSessionExpiry()>Date.now()){
  sessionStorage.setItem(MICHAEL_LOGIN_SESSION,'1');
  hideLogin();
  updateLoggedInDisplay();
  scheduleMichaelLoginExpiry();
  document.dispatchEvent(new Event('inspector-hub-login-change'));
  return true;
 }
 if(getInspector()==='M Skinner'){
  clearMichaelLoginState();
  localStorage.removeItem('activeInspector');
  updateLoggedInDisplay();
 }
 showLogin();
 return false;
}
// Simple in-browser PIN gate. The public site does not provide server-side access control.
function isMichaelLoginName(name){return /^(?:m\.?\s*skinner|michael\s+skinner)$/i.test(String(name||'').trim());}
function getInspector(){return localStorage.getItem('activeInspector')||'';}
function updateLoggedInDisplay(){const el=$('loggedInInspector');if(el)el.textContent=getInspector()||'Not logged in';}
function updateMichaelPinField(){
 const name=pendingInspector==='Other'?$('loginOtherInspector')?.value:pendingInspector;
 const visible=isMichaelLoginName(name),wrap=$('michaelLoginPinWrap'),pin=$('michaelLoginPin'),err=$('michaelLoginPinError');
 if(wrap)wrap.hidden=!visible;
 if(!visible&&pin)pin.value='';
 if(err)err.hidden=true;
}
function selectLoginInspector(name){
 pendingInspector=name;
 document.querySelectorAll('.loginChoice').forEach(b=>b.classList.toggle('selected',b.dataset.loginName===name));
 const other=$('loginOtherInspector');
 if(other){other.style.display=name==='Other'?'block':'none';if(name!=='Other')other.value='';}
 const txt=$('loginSelectionText');
 if(txt)txt.textContent=name==='Other'?'Enter the inspector name below':`Selected: ${name}`;
 updateMichaelPinField();
 if(isMichaelLoginName(name)&&michaelSessionActive()){
  restoreMichaelLogin();
  openSection('home');
  return;
 }
 if(isMichaelLoginName(name))$('michaelLoginPin')?.focus();
}
function showLogin(){
 // Displaying the login screen must not erase an unexpired device session.
 // The session is cleared only on explicit logout, switching accounts or expiry.
 pendingInspector='';
 document.querySelectorAll('.loginChoice').forEach(b=>b.classList.remove('selected'));
 const other=$('loginOtherInspector');if(other){other.value='';other.style.display='none';}
 const pin=$('michaelLoginPin');if(pin)pin.value='';
 const wrap=$('michaelLoginPinWrap');if(wrap)wrap.hidden=true;
 const err=$('michaelLoginPinError');if(err)err.hidden=true;
 const txt=$('loginSelectionText');if(txt)txt.textContent='No inspector selected';
 $('loginPage').classList.remove('hidden');
 document.dispatchEvent(new Event('inspector-hub-login-change'));
}
function hideLogin(){$('loginPage').classList.add('hidden');}
function completeLogin(){
 if(!pendingInspector){alert('Please select an inspector.');return;}
 const other=$('loginOtherInspector').value.trim();
 if(pendingInspector==='Other'&&!other){alert('Please enter the inspector name.');return;}
 const requestedName=pendingInspector==='Other'?other:pendingInspector;
 const michael=isMichaelLoginName(requestedName);
 if(michael&&michaelSessionActive()){
  restoreMichaelLogin();
  openSection('home');
  return;
 }
 const pin=$('michaelLoginPin'),err=$('michaelLoginPinError');
 if(michael&&(!pin||pin.value!=='1111')){
   if(err)err.hidden=false;
   if(pin){pin.value='';pin.focus();}
   return;
 }
 const name=michael?'M Skinner':requestedName;
 clearMichaelLoginState();
 localStorage.setItem('activeInspector',name);
 if(michael){
  localStorage.setItem(MICHAEL_LOGIN_EXPIRY,String(Date.now()+MICHAEL_LOGIN_DURATION));
  sessionStorage.setItem(MICHAEL_LOGIN_SESSION,'1');
  scheduleMichaelLoginExpiry();
 }
 if(pin)pin.value='';
 if(err)err.hidden=true;
 updateLoggedInDisplay();hideLogin();
 document.dispatchEvent(new Event('inspector-hub-login-change'));
 openSection('home');renderAll();
}
function changeInspector(){
 clearMichaelLoginState();
 localStorage.removeItem('activeInspector');
 updateLoggedInDisplay();
 showLogin();
}
function initInspectorLogin(){
 updateLoggedInDisplay();
 restoreMichaelLogin();
 $('loginOtherInspector')?.addEventListener('input',updateMichaelPinField);
 $('michaelLoginPin')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();completeLogin();}});
 // Suspended mobile tabs can defer timers; validate immediately when returning.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkMichaelLoginExpiry();});
 window.addEventListener('focus',checkMichaelLoginExpiry);
 window.addEventListener('pageshow',checkMichaelLoginExpiry);
 window.addEventListener('storage',e=>{
  if(e.key===MICHAEL_LOGIN_EXPIRY||e.key==='activeInspector')checkMichaelLoginExpiry();
 });
}
async function cloudAppend(sheet,row){
 const rows=cloud[sheet]||(cloud[sheet]=[]);
 rows.push(row);
 try{localStorage.setItem('cloud_cache_'+sheet,JSON.stringify(rows));}catch(e){}
 if(typeof renderAll==='function')renderAll();
 setStatus('Saving to cloud...');
 try{await fetch(WEB_APP_URL,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({sheet,row})});setStatus('Saved to cloud.');}catch(e){setStatus('Cloud save failed. Saved on this device.');}
 const key='local_'+sheet;const arr=JSON.parse(localStorage.getItem(key)||'[]');arr.push(row);localStorage.setItem(key,JSON.stringify(arr));
}
let cloudLoadPromise=null;
function hydrateCloudCache(){
 let used=false;
 sheets.forEach(sheet=>{
  if((cloud[sheet]||[]).length)return;
  try{
   const cached=JSON.parse(localStorage.getItem('cloud_cache_'+sheet)||'null');
   if(Array.isArray(cached)&&cached.length){cloud[sheet]=cached;used=true;}
  }catch(e){}
 });
 if(used)renderAll();
 return used;
}
async function fetchCloudSheet(sheet,timeout){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const joiner=WEB_APP_URL.includes('?')?'&':'?';
  const res=await fetch(WEB_APP_URL+joiner+'sheet='+encodeURIComponent(sheet)+'&_='+Date.now(),{cache:'no-store',signal:controller.signal});
  if(!res.ok)throw new Error('HTTP '+res.status);
  const json=await res.json();
  if(!json||!Array.isArray(json.data))throw new Error('Invalid cloud response');
  cloud[sheet]=json.data;
  try{localStorage.setItem('cloud_cache_'+sheet,JSON.stringify(json.data));}catch(e){}
 }finally{clearTimeout(timer);}
}
async function loadCloud(force=false){
 if(cloudLoadPromise)return force?cloudLoadPromise.then(()=>loadCloud(),()=>loadCloud()):cloudLoadPromise;
 const hadCache=hydrateCloudCache();
 cloudReadProgress={active:true,total:sheets.length,done:0,failed:0,failedSheets:[]};
 setStatus(hadCache?'Refreshing cloud data...':'Loading cloud data...');
 const checked=sheets.map(sheet=>fetchCloudSheet(sheet,7000).catch(async()=>{
  await new Promise(resolve=>setTimeout(resolve,800));
  return fetchCloudSheet(sheet,20000);
 }).then(
  value=>{cloudReadProgress.done++;renderCloudProgress();return value;},
  error=>{cloudReadProgress.done++;cloudReadProgress.failed++;cloudReadProgress.failedSheets.push(sheet);renderCloudProgress();throw error;}
 ));
 cloudLoadPromise=Promise.allSettled(checked).then(results=>{
  cloudReadProgress.active=false;
  const failed=results.filter(r=>r.status==='rejected').length;
  setStatus(failed?('Cloud updated • '+failed+' source'+(failed===1?'':'s')+' delayed'):'Cloud data loaded.');
  renderAll();
 }).finally(()=>{cloudLoadPromise=null;});
 return cloudLoadPromise;
}
function saveCheckSheet(){const row=[normaliseDateForSave($('csDate').value),normaliseTimeForSave(now()),getInspector(),$('csDepot').value,$('csDriver').value,$('csService').value,$('csFleet').value,normaliseTimeForSave($('csTimeOn').value),$('csBoarding').value,$('csDestination').value,$('csNSA').value,$('csNSAFault').value,$('csNSANotes').value,$('csDriverReport').value,$('csDriverReason').value];cloudAppend('Inspections',row);cloudAppend('NSA Faults',[row[0],row[1],getInspector(),$('csDepot').value,$('csFleet').value,$('csService').value,$('csDriver').value,$('csNSA').value,$('csNSAFault').value,$('csNSANotes').value,$('csBoarding').value,$('csDestination').value,'Inspector Check Sheet']);if($('csDriverReport').value!=='No Driver Report')cloudAppend('Driver Reports',[$('csDate').value||today(),now(),getInspector(),$('csDriver').value,$('csDepot').value,$('csDriverReport').value,$('csDriverReason').value,$('csService').value,$('csFleet').value]);clearCheckForm();setTimeout(()=>loadCloud(true),1200);}
function clearCheckForm(){['csDepot','csDriver','csService','csFleet','csTimeOn','csBoarding','csDestination','csNSANotes','csDriverReason'].forEach(id=>$(id).value='');$('csNSA').value='Yes';$('csNSAFault').value='Fully Working';$('csDriverReport').value='No Driver Report';}
function parseRowDate(v){const d=new Date(v);if(!isNaN(d))return d;const p=String(v||'').split('/');if(p.length===3)return new Date(p[2].length===2?'20'+p[2]:p[2],p[1]-1,p[0]);return new Date();}
function sameDay(a,b){return a.toDateString()===b.toDateString();}
function startOfWeek(d){const x=new Date(d);const day=x.getDay();x.setDate(x.getDate()-day+(day===0?-6:1));x.setHours(0,0,0,0);return x;}
function inThisWeek(d){const s=startOfWeek(new Date()),e=new Date(s);e.setDate(s.getDate()+7);return d>=s&&d<e;}
function inThisMonth(d){const n=new Date();return d.getFullYear()===n.getFullYear()&&d.getMonth()===n.getMonth();}
function statusClass(r){if(r[13]==='Offence Report Submitted')return'offence';if(r[13]==='Advised')return'advised';if(r[10]==='No')return'nsa';return'';}
function statusMark(r){if(r[13]==='Offence Report Submitted')return'OFFENCE';if(r[13]==='Advised')return'ADVISED';if(r[10]==='No')return'NSA';return'OK';}
function renderChecks(){let rows=(cloud['Inspections']||[]).slice(1);const q=($('checkSearch').value||'').toLowerCase(),n=new Date();rows=rows.filter(r=>{const d=parseRowDate(r[0]);if(checkFilter==='today'&&!sameDay(d,n))return false;if(checkFilter==='week'&&!inThisWeek(d))return false;if(checkFilter==='month'&&!inThisMonth(d))return false;if(q&&!r.join(' ').toLowerCase().includes(q))return false;return true;});$('checkList').innerHTML=rows.reverse().map((r,i)=>{const date=formatDateValue(r[0]);const savedTime=formatTimeValue(r[1]);const timeOn=formatTimeValue(r[7]);const details=[`${date} ${savedTime}`,r[2]||'-',r[3]||'-',r[4]||'-',r[5]||'-',r[6]||'-',timeOn,`${r[8]||'-'} to ${r[9]||'-'}`,`NSA: ${r[10]||'-'}${r[10]==='No'?' - '+(r[11]||'-')+' - '+(r[12]||'-'):''}`,...(r[20]?[`Service Reliability / Issues: ${r[20]}`]:[]),`Driver Report: ${r[13]||'-'}`,r[14]||'-'];return `<div class="compactCheck ${statusClass(r)}"><div class="compactTop" data-toggle="cd${i}"><div class="compactMain">${date} ${timeOn} | ${r[5]||'-'} | ${r[6]||'-'} | ${r[4]||'-'} | ${statusMark(r)}</div><div class="compactSub">${r[3]||'-'} • ${r[8]||'-'} → ${r[9]||'-'} • ${r[2]||'-'}</div></div><div class="compactDetails" id="cd${i}">${details.join('<br>')}</div></div>`;}).join('')||'No checks for this view.';}
const defaultTicketDefs=[['paper','Single','Single',''],['paper','Return','Return',''],['paper','Paper Local Day','Paper Local','£4.70'],['paper','Paper Regional Day','Paper Regional','£9.40'],['paper','Paper East Scotland','Paper East','£12.80'],['paper','Paper Flexi','Paper Flexi',''],['mobile','Mobile Single','Mobile Single',''],['mobile','Mobile Return','Mobile Return',''],['mobile','Mobile Local Day','Mobile Local','£4.70 / £57.70'],['mobile','Mobile Regional Day','Mobile Regional','£9.40 / £112.30'],['mobile','Mobile East Scotland','Mobile East','£12.80 / £148'],['mobile','Mobile Flexi','Mobile Flexi',''],['paper','NightRider','NightRider',''],['free','U22','U22',''],['free','Under 11','Under 11',''],['free','Under 5','Under 5',''],['free','Over 60','Over 60',''],['free','Concession','Concession',''],['free','Staff','Staff','']];
let ticketDefs=JSON.parse(localStorage.getItem('ticketButtonSettings')||'null')||defaultTicketDefs;
function saveTicketButtons(){localStorage.setItem('ticketButtonSettings',JSON.stringify(ticketDefs));}
function renderTicketButtons(){$('ticketButtons').innerHTML=ticketDefs.map((d,i)=>`<button class="btn ${d[0]}" data-ticket="${d[1]}">${d[2]}${d[3]?'<br>'+d[3]:''}</button>`).join('')+`<button class="btn danger" id="undoTicketBtn">Undo</button>`;renderTicketSettings();}
function renderTicketSettings(){const box=$('ticketSettingsList');if(!box)return;box.innerHTML=ticketDefs.map((d,i)=>`<div class="ticketSettingRow"><input value="${d[2]||''}" data-ti="${i}" data-field="2"><input value="${d[3]||''}" data-ti="${i}" data-field="3"><select data-ti="${i}" data-field="0"><option ${d[0]==='paper'?'selected':''}>paper</option><option ${d[0]==='mobile'?'selected':''}>mobile</option><option ${d[0]==='free'?'selected':''}>free</option></select><button class="btn danger" data-remove-ticket="${i}">Remove</button></div>`).join('');}
function addTicket(type){const r={date:today(),time:now(),inspector:getInspector(),type};tickets.push(r);lastTicket=type;localStorage.setItem('cloudTickets',JSON.stringify(tickets));cloudAppend('Ticket Log',[r.date,r.time,r.inspector,r.type]);renderTickets();}
function undoTicket(){tickets.pop();lastTicket=tickets.length?tickets.at(-1).type:'None';localStorage.setItem('cloudTickets',JSON.stringify(tickets));renderTickets();}
function renderTickets(){const counts={};tickets.forEach(x=>counts[x.type]=(counts[x.type]||0)+1);let txt=`LAST: ${lastTicket}\nTOTAL: ${tickets.length}\n------------------------\n`;Object.keys(counts).sort().forEach(k=>txt+=k.padEnd(20,'.')+counts[k]+'\n');$('ticketLcd').textContent=txt;$('ticketLog').innerHTML=tickets.slice().reverse().map(x=>`<div><b>${x.type}</b><br><span class=small>${x.date} ${x.time} | ${x.inspector}</span></div><hr>`).join('')||'No tickets.';}
function syncNsaCategory(workingId,typeId){const working=$(workingId).value;const type=$(typeId);if(working==='Yes')type.value='Fully Working';else if(working==='N/A')type.value='N/A';else if(type.value==='Fully Working'||type.value==='N/A')type.value='No Audio';}
function saveManualNsa(){const row=[normaliseDateForSave($('nsaDate').value),normaliseTimeForSave(now()),getInspector(),$('nsaDepot').value,$('nsaFleet').value,$('nsaService').value,'',$('nsaWorking').value,$('nsaType').value,$('nsaManualNotes').value,'','', 'Manual NSA Report'];cloudAppend('NSA Faults',row);['nsaDepot','nsaFleet','nsaService','nsaManualNotes'].forEach(id=>$(id).value='');$('nsaWorking').value='Yes';$('nsaType').value='Fully Working';setTimeout(loadCloud,1200);}
function saveEarlyRunning(){cloudAppend('Early Running',[today(),now(),getInspector(),$('erDriver').value,$('erDepot').value,$('erService').value,$('erLocation').value,$('erScheduled').value,$('erActual').value,$('erNotes').value]);['erDriver','erDepot','erService','erLocation','erScheduled','erActual','erNotes'].forEach(id=>$(id).value='');setTimeout(loadCloud,1200);}
function renderCloudTable(sheet,el){const rows=cloud[sheet]||[];el.innerHTML=rows.slice(1).reverse().map(r=>`<div class=row><div><b>${r[0]||'-'}</b><br><span class=small>${r[1]||''}</span></div><div>${r[2]||''}</div><div>${r.slice(3,7).join(' | ')}</div></div>`).join('')||'No cloud data loaded.';}
function setNsaFilter(f){nsaFilter=f;renderNSA();}
function renderNSA(){const rows=(cloud['NSA Faults']||[]).slice(1).reverse();const el=$('nsaList');if(!el)return;const q=(($('nsaSearch')||{}).value||'').toLowerCase();const now=new Date();const out=rows.filter(r=>{const d=parseRowDate(r[0]);if(nsaFilter==='today'&&!sameDay(d,now))return false;if(nsaFilter==='week'&&!inThisWeek(d))return false;if(nsaFilter==='month'&&!inThisMonth(d))return false;return!q||r.join(' ').toLowerCase().includes(q);});el.innerHTML=out.map(r=>{const date=formatDateValue(r[0]),time=formatTimeValue(r[1]);const good=r[7]==='Yes'||r[8]==='Fully Working';const na=r[7]==='N/A'||r[8]==='N/A';const cls=na?'na':(good?'good':'bad');const title=na?'N/A':(good?'FULLY WORKING':r[8]||'FAULT');return `<div class="nsaCard ${cls}"><h3>${title}</h3><div>${date} ${time}</div><div><b>Depot:</b> ${r[3]||'-'}</div><div><b>Fleet:</b> ${r[4]||'-'}</div><div><b>Service:</b> ${r[5]||'-'}</div><div><b>Inspector:</b> ${r[2]||'-'}</div>${r[9]?`<div><b>Notes:</b> ${r[9]}</div>`:''}</div>`;}).join('')||'No NSA reports.';}
function buildDrivers(){const d={};(cloud['Inspections']||[]).slice(1).forEach(r=>{const name=r[4]||'-';if(!d[name])d[name]={name,inspections:0,reports:0};d[name].inspections++;if(r[13]&&r[13]!=='No Driver Report')d[name].reports++;});return Object.values(d).sort((a,b)=>a.name.localeCompare(b.name));}
function buildFleet(){const d={};(cloud['Inspections']||[]).slice(1).forEach(r=>{const f=r[6]||'-';if(!d[f])d[f]={fleet:f,inspections:0,nsa:0};d[f].inspections++;if(r[10]==='No')d[f].nsa++;});return Object.values(d).sort((a,b)=>String(a.fleet).localeCompare(String(b.fleet),undefined,{numeric:true}));}
function renderDatabase(){const dq=($('driverSearch').value||'').toLowerCase(),fq=($('fleetSearch').value||'').toLowerCase();$('driverDbList').innerHTML=buildDrivers().filter(x=>x.name.toLowerCase().includes(dq)).map(x=>`<div class="row"><b>${x.name}</b><span>${x.inspections} checks</span><span>${x.reports} reports</span></div>`).join('')||'No drivers found.';$('fleetDbList').innerHTML=buildFleet().filter(x=>String(x.fleet).toLowerCase().includes(fq)).map(x=>`<div class="row"><b>${x.fleet}</b><span>${x.inspections} checks</span><span>${x.nsa} NSA faults</span></div>`).join('')||'No fleet found.';}
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];let ts=JSON.parse(localStorage.getItem('tsCloud')||'{}');
function diff(s,f){if(!s||!f)return 0;let[sh,sm]=s.split(':').map(Number),[fh,fm]=f.split(':').map(Number),a=sh*60+sm,b=fh*60+fm;if(b<a)b+=1440;return(b-a)/60;}
function buildTimesheet(){$('timesheetRows').innerHTML=days.map(day=>`<div class=row><b>${day}</b><input class=field type=time id="s${day}" value="${ts[day]?.s||''}"><input class=field type=time id="f${day}" value="${ts[day]?.f||''}"><span id="t${day}">0</span></div>`).join('');calcTs();}
function saveTs(){days.forEach(day=>ts[day]={s:$('s'+day).value,f:$('f'+day).value});localStorage.setItem('tsCloud',JSON.stringify(ts));calcTs();}
function calcTs(){let total=0;days.forEach(day=>{const h=diff(ts[day]?.s,ts[day]?.f);total+=h;const el=$('t'+day);if(el)el.textContent=h.toFixed(2)+' hrs';});$('weekTotal').textContent='WEEK TOTAL: '+total.toFixed(2)+' HOURS';}
function renderAll(){$('homeClock').textContent=`DATE ${today()}\nTIME ${now()}\nINSPECTOR: ${getInspector()||'Not logged in'}`;renderTickets();renderChecks();renderNSA();renderCloudTable('Driver Reports',$('driverReportsList'));renderCloudTable('Early Running',$('earlyRunningList'));renderDatabase();$('cloudLog').innerHTML=sheets.map(s=>`<div>${s}: ${(cloud[s]||[]).length} rows</div>`).join('');}
document.addEventListener('click',e=>{const loginButton=e.target.closest('[data-login-name]');if(loginButton)selectLoginInspector(loginButton.dataset.loginName);const openButton=e.target.closest('[data-open]');if(openButton){e.preventDefault();openSection(openButton.dataset.open);}const filterButton=e.target.closest('[data-check-filter]');if(filterButton){const filter=filterButton.dataset.checkFilter;checkFilter=filter;localStorage.setItem('checkFilter',filter);renderChecks();}const toggle=e.target.closest('[data-toggle]');if(toggle)$(toggle.dataset.toggle)?.classList.toggle('show');const ticket=e.target.closest('[data-ticket]');if(ticket)addTicket(ticket.dataset.ticket);if(e.target.id==='undoTicketBtn')undoTicket();if(e.target.classList.contains('refreshCloud'))loadCloud();});
document.addEventListener('change',e=>{if(e.target.id==='csNSA')syncNsaCategory('csNSA','csNSAFault');if(e.target.id==='nsaWorking')syncNsaCategory('nsaWorking','nsaType');if(e.target.id?.startsWith('s')||e.target.id?.startsWith('f'))saveTs();if(e.target.dataset.ti){ticketDefs[e.target.dataset.ti][e.target.dataset.field]=e.target.value;saveTicketButtons();renderTicketButtons();}});
document.addEventListener('input',e=>{if(e.target.id==='checkSearch')renderChecks();if(e.target.id==='nsaSearch')renderNSA();if(e.target.id==='driverSearch'||e.target.id==='fleetSearch')renderDatabase();});
function updateLiveClock(){const clock=$('homeClock');if(clock)clock.textContent=`DATE ${today()}\nTIME ${now()}\nINSPECTOR: ${getInspector()||'Not logged in'}`;}
window.addEventListener('load',()=>{initInspectorLogin();$('loginBtn').onclick=completeLogin;$('changeInspectorBtn').onclick=changeInspector;$('csDate').valueAsDate=new Date();$('nsaDate').valueAsDate=new Date();$('csNSAFault').value='Fully Working';$('nsaType').value='Fully Working';buildTimesheet();renderTicketButtons();renderAll();loadCloud();setInterval(updateLiveClock,1000);$('saveCheckSheetBtn').onclick=saveCheckSheet;$('saveManualNsaBtn').onclick=saveManualNsa;$('clearCheckFormBtn').onclick=clearCheckForm;$('refreshChecksBtn').onclick=loadCloud;$('saveEarlyBtn').onclick=saveEarlyRunning;$('clearTicketsBtn').onclick=()=>{tickets=[];lastTicket='Cleared';localStorage.setItem('cloudTickets','[]');renderTickets();};$('exportTicketsBtn').onclick=()=>download('Ticket-Log-Local.csv','Date,Time,Inspector,Ticket\n'+tickets.map(x=>[esc(x.date),esc(x.time),esc(x.inspector),esc(x.type)].join(',')).join('\n'));$('toggleTicketSettingsBtn').onclick=()=>{const p=$('ticketSettingsPanel');p.style.display=p.style.display==='none'?'block':'none';};$('addTicketButtonBtn').onclick=()=>{const name=$('newTicketName').value.trim();if(!name)return;ticketDefs.push([$('newTicketCategory').value,name,name,$('newTicketPrice').value.trim()]);saveTicketButtons();$('newTicketName').value='';$('newTicketPrice').value='';renderTicketButtons();};$('resetTicketButtonsBtn').onclick=()=>{ticketDefs=JSON.parse(JSON.stringify(defaultTicketDefs));saveTicketButtons();renderTicketButtons();};$('exportTimesheetBtn').onclick=()=>{const rows=['Day,Start,Finish,Hours'];days.forEach(day=>rows.push([esc(day),esc(ts[day]?.s||''),esc(ts[day]?.f||''),esc(diff(ts[day]?.s,ts[day]?.f).toFixed(2))].join(',')));download('Timesheet.csv',rows.join('\n'));};});