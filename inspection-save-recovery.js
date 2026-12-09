(function(){
'use strict';
// Reliable check-sheet submit: persist before upload; confirm each sheet by read-back.
// Own only the check-sheet Save button. Other forms retain their existing handlers.
const OUTBOX='inspectorHubInspectionOutboxV1';
const DRAFT_PREFIX='inspectorHubInspectionDraftV1:';
const FIELDS=['csDate','csDepot','csDepotOther','csDriver','csService','csServiceSearch','csFleet','csTimeOn','csScheduledTime','csBoarding','csDestination','csDestinationChoice','csDestinationManual','csNSA','csNSAFault','csNSANotes','csDriverReport','csDriverReason','csNatureOffence','csPassengers','csJourneyStatus','csConfirmedEarly','csVehicleIssue','csVehicleIssueNotes','csServiceReliability','csServiceReliabilityNotes'];
const $=id=>document.getElementById(id);
const val=id=>String($(id)?.value||'').trim();
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const getName=()=>typeof getInspector==='function'?getInspector():'';
let queue=[],working=false,recoveryTimer=0,draftTimer=0,restoring=false;
try{const saved=JSON.parse(localStorage.getItem(OUTBOX)||'[]');queue=Array.isArray(saved)?saved:[];}catch(e){queue=[];}
function persist(){localStorage.setItem(OUTBOX,JSON.stringify(queue));}
function draftKey(){return DRAFT_PREFIX+(getName()||'unassigned');}
function collectDraft(){const data={};FIELDS.forEach(id=>{if($(id))data[id]=$(id).value;});return data;}
function saveDraft(){
 if(restoring||!getName())return;
 try{
  const data=collectDraft();
  if(!val('csDriver')&&!val('csServiceSearch')&&!val('csService')&&!val('csFleet')&&!val('csDriverReason')&&!val('csNSANotes')&&!val('csVehicleIssueNotes')&&!val('csServiceReliabilityNotes')&&!val('csServiceReliability')){localStorage.removeItem(draftKey());return;}
  localStorage.setItem(draftKey(),JSON.stringify(data));
 }catch(e){console.warn('Check-sheet draft could not be stored',e);}
}
function restoreDraft(){
 if(!getName())return;
 let data;try{data=JSON.parse(localStorage.getItem(draftKey())||'null');}catch(e){}
 if(!data||typeof data!=='object')return;
 // Never overwrite an inspection the user has already started entering.
 if(val('csDriver')||val('csFleet')||val('csServiceSearch')||val('csService'))return;
 restoring=true;
 try{
  FIELDS.forEach(id=>{if($(id)&&Object.prototype.hasOwnProperty.call(data,id))$(id).value=data[id];});
  if($('csDepotOther'))$('csDepotOther').style.display=val('csDepot')==='Other'?'block':'none';
  if($('csDestinationManual'))$('csDestinationManual').style.display=val('csDestinationChoice')==='__manual__'?'block':'none';
  $('csJourneyStatus')?.dispatchEvent(new Event('change',{bubbles:true}));
 }finally{restoring=false;}
 // Restored draft remains in the form; syncing progress appears only for queued records.
 if(queue.length)feedback();
}

function canonDate(v){
 if(typeof v==='number'&&v>20000&&v<90000)return new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000).toISOString().slice(0,10);
 const s=String(v??'').trim();
 let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
 if(m)return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 m=s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
 if(m)return (m[3].length===2?'20':'')+m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
 const d=new Date(s);
 return isNaN(d)?s:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function canonTime(v){
 if(typeof v==='number'&&v>=0&&v<1){const minutes=Math.round(v*1440)%1440;return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');}
 const s=String(v??'').trim();
 let m=s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
 if(m){let hour=+m[1];if(m[3])hour=hour%12+(m[3].toLowerCase()==='pm'?12:0);return String(hour).padStart(2,'0')+':'+m[2];}
 m=s.match(/T(\d{2}):(\d{2})(?::\d{2})?/);
 if(m)return m[1]+':'+m[2];
 const d=new Date(s);
 return isNaN(d)?s:String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
}
function cleanCell(v){return String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();}
function sameRow(sheet,a,b){
 if(!Array.isArray(a)||!Array.isArray(b))return false;
 const ids=sheet==='Inspections'?[2,3,4,5,6,7,8,9,13,14]:sheet==='Driver Reports'?[2,3,4,5,6,7,8,9]:[2,3,4,5,6,7,8,9,10,11];
 return canonDate(a[0])===canonDate(b[0])&&canonTime(a[1])===canonTime(b[1])
  &&ids.every(i=>cleanCell(a[i])===cleanCell(b[i]));
}


function progressStyles(){
 if($('inspectionSyncProgressStyles'))return;
 const style=document.createElement('style');style.id='inspectionSyncProgressStyles';
 style.textContent=[
  '#inspectionSaveRecoveryStatus{margin:10px 0 12px;padding:12px;border:1px solid #476e87;border-radius:11px;background:#102a3d;color:#fff;font-family:inherit}',
  '.inspectionSyncTop{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:12px;font-weight:850;margin:0 0 8px}',
  '.inspectionSyncTitle{color:#e8eff5}.inspectionSyncCount{color:#edc17b;font-variant-numeric:tabular-nums;white-space:nowrap}',
  '.inspectionSyncTrack{height:13px;width:100%;background:#263e51;border-radius:999px;overflow:hidden;position:relative;border:1px solid #456277;box-sizing:border-box}',
  '.inspectionSyncFill{height:100%;width:0%;background:#eeaf4f;border-radius:999px;transition:width .3s ease;position:relative}',
  '.inspectionSyncTrack.isChecking::after{content:"";position:absolute;top:0;bottom:0;width:25%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.24),transparent);animation:inspectionSyncSweep 1.6s linear infinite;pointer-events:none}',
  '.inspectionSyncTrack.isComplete .inspectionSyncFill{background:#48b981}',
  '.inspectionSyncTrack.isWaiting .inspectionSyncFill{background:#efb54c}',
  '.inspectionSyncSummary{font-size:11px;color:#ccdae4;margin:6px 0 0;line-height:1.4}',
  '.inspectionSyncWarning{font-size:11px;color:#ffd092;margin:9px 0 0;line-height:1.45}',
  '.inspectionSyncButtons{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}',
  '.inspectionSyncAction{font-family:inherit;min-height:36px;border:1px solid #b99353;border-radius:7px;background:#3b3440;color:white;padding:7px 11px;font-size:11px;font-weight:800;cursor:pointer}',
  '@keyframes inspectionSyncSweep{from{transform:translateX(-100%)}to{transform:translateX(500%)}}',
  '@media(prefers-reduced-motion:reduce){.inspectionSyncTrack.isChecking::after{animation:none}}'
 ].join('');
 document.head.appendChild(style);
}
function feedback(){
 let box=$('inspectionSaveRecoveryStatus');
 if(!box&&!queue.length)return;
 progressStyles();
 if(!box){
  const btn=$('saveCheckSheetBtn');if(!btn)return;
  box=document.createElement('div');box.id='inspectionSaveRecoveryStatus';box.setAttribute('role','region');
  box.setAttribute('aria-label','Inspection save and Google Sheets confirmation progress');
  const parent=btn.parentElement||btn;
  parent.insertAdjacentElement('afterend',box);
 }
 const all=queue.flatMap(e=>e.items),total=all.length,done=all.filter(i=>i.confirmed).length;
 const remaining=all.filter(i=>!i.confirmed);
 const pct=total?Math.round(100*done/total):100;
 const complete=!remaining.length,checking=working&&!complete;
 const heading=complete?'SAVED & CONFIRMED':checking?'CHECKING GOOGLE SHEETS':'WAITING FOR CONFIRMATION';
 const top=document.createElement('div');top.className='inspectionSyncTop';
 const title=document.createElement('strong');title.className='inspectionSyncTitle';title.textContent=heading;
 const count=document.createElement('span');count.className='inspectionSyncCount';count.textContent=pct+'%';
 top.append(title,count);
 const track=document.createElement('div');track.className='inspectionSyncTrack'+(complete?' isComplete':checking?' isChecking':' isWaiting');
 track.setAttribute('role','progressbar');track.setAttribute('aria-label','Google Sheets records confirmed');
 track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(pct));
 const fill=document.createElement('div');fill.className='inspectionSyncFill';fill.style.width=pct+'%';
 track.appendChild(fill);
 const summary=document.createElement('div');summary.className='inspectionSyncSummary';
 summary.textContent=complete?'All inspection records confirmed in Google Sheets.':done+' of '+total+' records confirmed in Google Sheets. Pending records are protected on this device.';
 box.replaceChildren(top,track,summary);
 if(!remaining.length)return;
 // Keep problem information available without filling the screen with sync messages.
 const errors=[...new Set(remaining.filter(i=>i.lastError&&
  !/^(Submitted to Google Sheets|Manually authorised resend)/.test(i.lastError))
  .map(i=>i.sheet+': '+i.lastError))];
 if(errors.length){
  const warning=document.createElement('div');warning.className='inspectionSyncWarning';
  warning.textContent=errors.join(' • ');box.appendChild(warning);
 }
 const buttons=document.createElement('div');buttons.className='inspectionSyncButtons';
 const recheck=document.createElement('button');recheck.className='inspectionSyncAction';recheck.type='button';
 recheck.textContent=checking?'CHECKING…':'CHECK SYNC STATUS';recheck.disabled=working;
 recheck.addEventListener('click',()=>sync());buttons.appendChild(recheck);
 if(remaining.some(i=>i.sentAt&&Date.now()-i.sentAt>300000)){
  const resend=document.createElement('button');resend.className='inspectionSyncAction';
  resend.type='button';resend.textContent='RESEND AFTER CHECKING SHEET';
  resend.addEventListener('click',()=>{
   if(!confirm('First check the Google Sheet for this inspection and its related logs. Only resend if they are MISSING. Resending an already saved record can create duplicates. Continue?'))return;
   const due=Date.now()-300000;
   queue.forEach(e=>e.items.forEach(i=>{if(!i.confirmed&&i.sentAt&&i.sentAt<due){i.sentAt=0;i.lastError='Manually authorised resend';}}));
   try{persist();}catch(err){}
   sync();
  });
  buttons.appendChild(resend);
 }
 box.appendChild(buttons);
}
function nextOffenceRef(date,inspector){
 const parts=String(inspector).trim().split(/\s+/).filter(Boolean);
 const initials=parts.length<2?String(parts[0]||'XX').slice(0,2).toUpperCase():(parts[0][0]+parts[parts.length-1][0]).toUpperCase();
 const iso=canonDate(date),digits=iso.slice(8,10)+iso.slice(5,7)+iso.slice(2,4),prefix=digits+'/'+initials+'/';
 let high=0;const inspect=r=>{const x=String(r?.[15]||'');if(x.startsWith(prefix)){const n=Number(x.slice(prefix.length));if(Number.isFinite(n))high=Math.max(high,n);}};
 try{(cloud['Inspections']||[]).forEach(inspect);}catch(e){}
 try{(JSON.parse(localStorage.getItem('local_Inspections')||'[]')||[]).forEach(inspect);}catch(e){}
 queue.forEach(e=>e.items.filter(x=>x.sheet==='Inspections').forEach(x=>inspect(x.row)));
 const key='offenceRefCounter:'+prefix;high=Math.max(high,Number(localStorage.getItem(key)||0)||0);
 const result=prefix+(high+1);localStorage.setItem(key,String(high+1));return result;
}
function reliabilityForSave(type,notes,scheduled,boarded){
 const minutes=v=>{const m=/^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(v||'').trim());return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:null;};
 const s=minutes(scheduled),a=minutes(boarded),delay=s!==null&&a!==null?((a-s+2160)%1440)-720:null;
 const lines=String(notes||'').split('\n');
 const generated=/^Service late by \d+ minutes?(?: \(estimated\))?$/i;
 if(type==='Late Running'){
  const auto=lines.filter(x=>generated.test(x.trim()));
  const remaining=lines.filter(x=>!generated.test(x.trim())).join('\n').trim();
  // A measured delay takes precedence over earlier predictions.
  if(delay!==null&&delay<=5&&(auto.length||!remaining))return remaining;
  // With no measured time, discard only a generated within-tolerance estimate.
  if(delay===null&&auto.length&&!remaining&&auto.every(x=>Number(x.match(/\d+/)[0])<=5))return '';
 }
 return [type,notes].filter(Boolean).join(' — ');
}
function buildRows(){
 const depot=val('csDepot')==='Other'?val('csDepotOther'):val('csDepot');
 const service=val('csServiceSearch')||val('csService');
 const destination=val('csDestinationChoice')==='__manual__'?val('csDestinationManual'):(val('csDestinationChoice')||val('csDestination'));
 const driver=val('csDriver'),fleet=val('csFleet');
 if(!depot||!service||!driver||!fleet){alert('Please select a depot and enter the driver, service and fleet number.');return null;}
 const date=typeof normaliseDateForSave==='function'?normaliseDateForSave(val('csDate')):val('csDate');
 const time=typeof normaliseTimeForSave==='function'?normaliseTimeForSave(typeof now==='function'?now():new Date().toLocaleTimeString()):new Date().toLocaleTimeString();
 const boarded=typeof normaliseTimeForSave==='function'?normaliseTimeForSave(val('csTimeOn')):val('csTimeOn');
 const inspector=getName();if(!inspector){alert('Please select an inspector before saving.');return null;}
 const reportType=val('csDriverReport')||'No Driver Report';
 const vehicleIssue=val('csVehicleIssue'),vehicleNotes=val('csVehicleIssueNotes');
 const vehicleText=vehicleIssue&&vehicleIssue!=='No Vehicle Issues'?'Vehicle issue: '+vehicleIssue+(vehicleNotes?' — '+vehicleNotes:''):(vehicleNotes?'Vehicle comments: '+vehicleNotes:'');
 const reportReason=[vehicleText,val('csDriverReason')].filter(Boolean).join('\n');
 const ref=reportType==='Offence Report Submitted'?nextOffenceRef(date,inspector):'';
 const nature=val('csNatureOffence'),passengers=val('csPassengers'),status=val('csJourneyStatus')||'On Time',early=status==='Early'?(val('csConfirmedEarly')||'No'):'No';
 const reliabilityType=val('csServiceReliability');
 const reliabilityNotes=val('csServiceReliabilityNotes');
 const reliabilityText=reliabilityForSave(reliabilityType,reliabilityNotes,val('csScheduledTime'),val('csTimeOn'));
 const scheduled=val('csScheduledTime');
 const row=[date,time,inspector,depot,driver,service,fleet,scheduled&&!val('csTimeOn')?'':boarded,val('csBoarding'),destination,val('csNSA'),val('csNSAFault'),val('csNSANotes'),reportType,reportReason,ref,nature,passengers,status,early,reliabilityText,scheduled];
 const items=[{sheet:'Inspections',row,confirmed:false,sentAt:0},
  {sheet:'NSA Faults',row:[date,time,inspector,depot,fleet,service,driver,row[10],row[11],row[12],row[8],row[9],'Inspector Check Sheet'],confirmed:false,sentAt:0}];
 if(reportType!=='No Driver Report')items.push({sheet:'Driver Reports',row:[date,time,inspector,driver,depot,reportType,reportReason,service,fleet,ref,row[8],row[9],nature,passengers,depot],confirmed:false,sentAt:0});
 return {items,ref};
}
function storeLocal(row){
 const key='local_Inspections';let rows=[];
 try{rows=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(rows))rows=[];}catch(e){}
 if(!rows.some(r=>sameRow('Inspections',r,row))){rows.push(row);try{localStorage.setItem(key,JSON.stringify(rows));}catch(e){console.warn('Secondary local cache full',e);}}
}
function resetForm(){
 restoring=true;
 try{
  if(typeof window.inspectorClearScheduledTiming==='function')window.inspectorClearScheduledTiming();
  if($('csScheduledTime'))$('csScheduledTime').value='';
  if(typeof clearCheckForm==='function')clearCheckForm();
  ['csServiceSearch','csDestinationChoice','csDestinationManual','csNatureOffence','csPassengers','csVehicleIssueNotes','csServiceReliabilityNotes','csServiceReliability'].forEach(id=>{if($(id))$(id).value='';});
  if($('csVehicleIssue'))$('csVehicleIssue').value='No Vehicle Issues';
  if($('csJourneyStatus'))$('csJourneyStatus').value='On Time';
  if($('csConfirmedEarly'))$('csConfirmedEarly').value='No';
  $('csJourneyStatus')?.dispatchEvent(new Event('change',{bubbles:true}));
  const el=$('csService');if(el)el.dispatchEvent(new Event('change',{bubbles:true}));
 }finally{restoring=false;}
 try{localStorage.removeItem(draftKey());}catch(e){}
}
function submit(){
 if(working&&queue.length>30){feedback();return;}
 if(typeof window.inspectorUpdateScheduledTiming==='function')window.inspectorUpdateScheduledTiming();
 const built=buildRows();if(!built)return;
 const entry={id:String(Date.now())+'-'+Math.random().toString(36).slice(2,10),inspector:getName(),createdAt:Date.now(),items:built.items};
 // A durable local record is mandatory before the form can be cleared.
 queue.push(entry);
 try{persist();}catch(e){queue.pop();alert('This device could not store the inspection. Your completed form has NOT been cleared. Check available device storage and try again.');return;}
 storeLocal(built.items[0].row);
 resetForm();
 feedback();
 if(typeof setStatus==='function')setStatus('Syncing inspection to Google Sheets…');
 if(built.ref)alert('Offence reference allocated: '+built.ref);
 sync();
}
async function timeoutFetch(url,options,ms){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
 try{return await fetch(url,{...options,signal:controller.signal});}finally{clearTimeout(timer);}
}

async function remoteRows(sheet){
 const url=WEB_APP_URL+(WEB_APP_URL.includes('?')?'&':'?')+'sheet='+encodeURIComponent(sheet)+'&_='+Date.now();
 // The inspection sheet is growing; nine seconds is too short on mobile data.
 const response=await timeoutFetch(url,{cache:'no-store'},22000);
 if(!response.ok)throw new Error('Google Sheets read failed (HTTP '+response.status+')');
 const json=await response.json();
 if(!json||!Array.isArray(json.data))throw new Error('Unexpected Google Sheets response');
 return json.data;
}
async function syncItem(item){
 let rows=null;
 try{
  rows=await remoteRows(item.sheet);
  if(rows.some(row=>sameRow(item.sheet,row,item.row))){
   item.confirmed=true;item.lastError='';return;
  }
 }catch(err){
  item.lastError='Cannot check Google Sheets yet ('+String(err?.message||err).slice(0,80)+')';
 }
 // A no-cors POST response is opaque. Never automatically send the same
 // transaction twice when the first upload might already have been committed.
 if(item.sentAt){
  if(rows)item.lastError='Previously sent; not yet found on read-back. Recheck before resending.';
  return;
 }
 item.sentAt=Date.now();
 item.lastError='Submitted to Google Sheets; checking confirmation';
 persist();
 try{
  await timeoutFetch(WEB_APP_URL,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({sheet:item.sheet,row:item.row})},18000);
 }catch(err){
  // The POST may have reached Apps Script before the browser timed out.
  item.lastError='Upload result uncertain ('+String(err?.message||err).slice(0,80)+'). Do not resend until checked.';
  return;
 }
 await wait(1300);
 try{
  rows=await remoteRows(item.sheet);
  if(rows.some(row=>sameRow(item.sheet,row,item.row))){
   item.confirmed=true;item.lastError='';return;
  }
  item.lastError='Upload sent; waiting for Google Sheets to display the record.';
 }catch(err){
  item.lastError='Upload sent; Google Sheets confirmation unavailable ('+String(err?.message||err).slice(0,80)+')';
 }
}
async function sync(){
 if(working||!queue.some(e=>e.items.some(i=>!i.confirmed)))return;
 working=true;
 feedback();
 try{
  for(const entry of queue.slice()){
   for(const item of entry.items){
    if(item.confirmed)continue;
    try{await syncItem(item);}
    catch(err){item.lastError='Confirmation delayed ('+String(err?.message||err).slice(0,80)+')';console.warn('Inspection sync deferred:',item.sheet,err);}
    try{persist();}catch(e){}
    feedback();
   }
  }
  const completed=queue.filter(e=>e.items.every(i=>i.confirmed));
  if(completed.length){
   queue=queue.filter(e=>!e.items.every(i=>i.confirmed));persist();
   try{if(typeof loadCloud==='function')loadCloud(true);}catch(e){}
   if(typeof setStatus==='function')setStatus('Inspection confirmed in Google Sheets.');
  }
  feedback();
 }finally{
  working=false;
  feedback();
  clearTimeout(recoveryTimer);
  if(queue.some(e=>e.items.some(i=>!i.confirmed)))recoveryTimer=setTimeout(sync,18000);
 }
}
function init(){
 document.addEventListener('click',e=>{
  if(!e.target.closest?.('#saveCheckSheetBtn'))return;
  // Capture before legacy handlers that clear the form before upload finishes.
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  submit();
 },true);
 document.addEventListener('input',e=>{if(FIELDS.includes(e.target?.id)){clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,350);}},true);
 document.addEventListener('change',e=>{if(FIELDS.includes(e.target?.id)){clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,350);}},true);
 document.addEventListener('inspector-hub-login-change',()=>setTimeout(restoreDraft,150));
 window.addEventListener('online',sync);
 window.addEventListener('focus',()=>{restoreDraft();sync();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
 if(queue.length)feedback();
 setTimeout(()=>{restoreDraft();sync();},900);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();