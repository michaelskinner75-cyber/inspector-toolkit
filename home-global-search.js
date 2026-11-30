(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v||'').trim().toLowerCase();
function addStyles(){if($('homeGlobalSearchCss'))return;const s=document.createElement('style');s.id='homeGlobalSearchCss';s.textContent=`#home .ledShell{flex-direction:column!important;gap:4px!important;height:auto!important;min-height:78px!important;padding:8px 12px!important}#home #staticBusClock{line-height:1.05!important}#home #syncStatus{display:block!important;position:static!important;margin:0!important;padding:0!important;background:transparent!important;border:0!important;color:#ffb24d!important;font-size:11px!important;text-align:center!important;min-height:14px!important}#homeSearchWrap{position:relative;order:3!important;margin:0!important}#homeGlobalSearch{width:100%;box-sizing:border-box;padding:14px 46px 14px 14px;border-radius:12px;border:1px solid #416783;background:#0b2235;color:#fff;font-size:16px;font-weight:700}#homeSearchClear{position:absolute;right:7px;top:7px;width:34px;height:34px;border:0;border-radius:8px;background:#173b57;color:#fff;font-size:20px}#homeSearchResults{display:none;margin-top:8px;max-height:520px;overflow:auto;background:#071725;border:1px solid #345a78;border-radius:12px;padding:8px}#homeSearchResults.show{display:block}.homeDriverResult{padding:11px 12px;margin:7px 0;border-radius:10px;background:#102b40;border-left:6px solid #4c9bea}.homeDriverResult.clear{border-left-color:#3fc17f}.homeDriverResult.advised{border-left-color:#e2a52b}.homeDriverResult.reported{border-left-color:#e24e5b}.homeDriverResult b{display:block}.homeDriverResult small{display:block;margin-top:3px;opacity:.8}.homeDriverStatus{margin-top:7px;font-weight:900}.homeDriverExpand{width:100%;margin-top:9px;padding:9px;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:rgba(0,0,0,.18);color:#fff;font-weight:900}.homeDriverDetails{display:none;margin-top:9px}.homeDriverDetails.show{display:block}.homeHistoryItem{padding:9px;margin-top:7px;border-radius:8px;background:rgba(0,0,0,.18);font-size:12px;line-height:1.45}.homeHistoryItem.report{border-left:4px solid #e24e5b}.homeHistoryItem.advice{border-left:4px solid #e2a52b}.homeHistoryItem.check{border-left:4px solid #3fc17f}.homeHistoryReason{margin-top:4px;font-weight:800;white-space:pre-wrap}.homeSearchEmpty{padding:16px;text-align:center;opacity:.7}`;document.head.appendChild(s);}
function ensureUi(){const home=$('home'),panel=home?.querySelector('.panel'),shell=home?.querySelector('.ledShell'),status=$('syncStatus');if(!home||!panel||!shell)return false;if(status&&status.parentElement!==shell)shell.appendChild(status);if(!$('homeSearchWrap')){const wrap=document.createElement('div');wrap.id='homeSearchWrap';wrap.innerHTML='<input id="homeGlobalSearch" type="search" autocomplete="off" placeholder="Search driver name or employee number…"><button id="homeSearchClear" type="button">×</button><div id="homeSearchResults"></div>';panel.appendChild(wrap);$('homeGlobalSearch').addEventListener('input',render);$('homeGlobalSearch').addEventListener('focus',render);$('homeSearchClear').onclick=()=>{$('homeGlobalSearch').value='';$('homeSearchResults').classList.remove('show');};}return true;}
function rows(sheet){try{const a=(typeof cloud!=='undefined'&&Array.isArray(cloud[sheet]))?cloud[sheet]:[];if(!a.length)return[];const h=(a[0]||[]).map(x=>norm(x));return h.some(x=>['date','time','driver','service','fleet'].includes(x))?a.slice(1):a.slice();}catch(e){return[];}}
function employees(){const out=[],seen=new Set(),sources=[window.SHARED_EMPLOYEE_DIRECTORY,window.INSPECTOR_EMPLOYEE_DIRECTORY];try{sources.push(JSON.parse(localStorage.getItem('inspectorEmployeeDirectoryV3')||localStorage.getItem('inspectorEmployeeDirectoryV2')||'[]'));}catch(e){}for(const src of sources){if(!Array.isArray(src))continue;for(const x of src){const e=Array.isArray(x)?{name:x[0],employeeNumber:x[1],depot:x[2],jobTitle:x[3]}:x;const name=String(e?.name||'').trim(),num=String(e?.employeeNumber||e?.['Employee Number']||'').trim();if(!name&&!num)continue;const key=(num||name).toLowerCase();if(seen.has(key))continue;seen.add(key);out.push({name,employeeNumber:num,depot:e?.depot||'',jobTitle:e?.jobTitle||''});}}return out;}
function driverHistory(name){const key=norm(name);const checks=rows('Inspections').filter(r=>norm(r[4])===key);const actions=checks.filter(r=>norm(r[13])==='offence report submitted'||norm(r[13])==='advised');const offence=actions.filter(r=>norm(r[13])==='offence report submitted').length;const advised=actions.filter(r=>norm(r[13])==='advised').length;let cls='first',text='🔵 1ST TIME CHECK',sub='No previous inspector checks were found for this driver.';if(offence){cls='reported';text='🔴 PREVIOUS OFFENCE REPORT SUBMITTED';sub=`${offence} offence report${offence===1?'':'s'} • ${advised} advised record${advised===1?'':'s'}`;}else if(advised){cls='advised';text='🟡 PREVIOUSLY ADVISED';sub=`${advised} advised record${advised===1?'':'s'} • ${checks.length} previous check${checks.length===1?'':'s'}`;}else if(checks.length){cls='clear';text='🟢 PREVIOUSLY CHECKED — NO ISSUES';sub=`Previously checked ${checks.length} time${checks.length===1?'':'s'}`;}return{cls,text,sub,checks,actions};}
function detailsHtml(h){const items=[];h.checks.slice().reverse().forEach(r=>{const action=norm(r[13]);const isReport=action==='offence report submitted'||action==='advised';const type=action==='offence report submitted'?'report':action==='advised'?'advice':'check';items.push(`<div class="homeHistoryItem ${type}"><b>${isReport?esc(r[13]):'Inspector Check'} — ${esc(r[0]||'Date not recorded')}</b><div>Service ${esc(r[5]||'-')} • Fleet ${esc(r[6]||'-')}</div><div>${esc(r[3]||'-')} • ${esc(r[8]||'-')} to ${esc(r[9]||'-')} • ${esc(r[2]||'-')}</div>${isReport?`<div class="homeHistoryReason">${esc(r[14]||'No reason entered')}</div>`:''}</div>`);});return items.join('')||'<div class="homeHistoryItem">No previous report details available.</div>';}
function render(){const input=$('homeGlobalSearch'),box=$('homeSearchResults');if(!input||!box)return;const q=norm(input.value);if(!q){box.classList.remove('show');box.innerHTML='';return;}const matches=employees().filter(e=>norm(e.name).includes(q)||norm(e.employeeNumber).includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,20);if(!matches.length){box.innerHTML='<div class="homeSearchEmpty">No matching driver found.</div>';box.classList.add('show');return;}box.innerHTML=matches.map((e,i)=>{const h=driverHistory(e.name),count=h.checks.length;return `<div class="homeDriverResult ${h.cls}"><b>${esc(e.name||'Unknown driver')}</b><small>Employee ${esc(e.employeeNumber||'-')}${e.depot?' • '+esc(e.depot):''}</small><div class="homeDriverStatus">${h.text}</div><small>${esc(h.sub)}</small>${count?`<button type="button" class="homeDriverExpand" data-expand-driver="${i}">SHOW REPORT DETAILS</button><div class="homeDriverDetails" id="homeDriverDetails${i}">${detailsHtml(h)}</div>`:''}</div>`;}).join('');box.classList.add('show');box.querySelectorAll('[data-expand-driver]').forEach(btn=>btn.onclick=()=>{const d=$('homeDriverDetails'+btn.dataset.expandDriver),open=d?.classList.toggle('show');btn.textContent=open?'HIDE REPORT DETAILS':'SHOW REPORT DETAILS';});}


function ensureReportShortcuts(){
 const nav=$('home')?.querySelector('.nav');if(!nav)return false;
 const folder=nav.querySelector('button[data-open="reportsChecks"]');if(!folder)return false;
 let anchor=folder;
 for(const [id,label,icon] of [['coverage','Service Coverage','🗺'],['homeUncheckedDrivers','Driver Last Checks','📋']]){
  if(!$(id))continue;
  let button=nav.querySelector('button[data-home-report-shortcut][data-open="'+id+'"]');
  if(!button){button=document.createElement('button');button.type='button';button.dataset.open=id;button.setAttribute('data-home-report-shortcut','');button.innerHTML='<span class="navIcon">'+icon+'</span>'+label;}
  if(anchor.nextElementSibling!==button)anchor.insertAdjacentElement('afterend',button);anchor=button;
 }
 return !!nav.querySelector('[data-home-report-shortcut][data-open="coverage"]')&&!!nav.querySelector('[data-home-report-shortcut][data-open="homeUncheckedDrivers"]');
}
const normalize=v=>norm(v).normalize('NFKC').replace(/\s+/g,' ');
const number=v=>String(v??'').trim().replace(/^0+(?=\d)/,'');
const header=v=>normalize(v).replace(/[^a-z0-9]/g,'');
function parseEmployees(data){
 if(!data.length)throw Error('Employees sheet returned no rows');
 const h=data[0].map(header),name=h.findIndex(x=>['name','employeename','drivername','fullname','staffname'].includes(x)),num=h.findIndex(x=>['employeenumber','employeeid','staffnumber','payrollnumber','driver number'.replace(' ','')].includes(x));
 const first=h.findIndex(x=>['firstname','forename'].includes(x)),last=h.findIndex(x=>['lastname','surname'].includes(x));
 const hasHeader=name>=0||num>=0||first>=0;
 const depot=h.findIndex(x=>x.includes('depot')||x==='location');
 const lastChecked=hasHeader?h.findIndex(x=>['datelastchecked','lastchecked','lastcheckdate'].includes(x)):-1;
 const col=lastChecked>=0?lastChecked:4;
 if(lastChecked<0&&!data.some(r=>Array.isArray(r)&&r.length>col&&/^\d{4}-\d{2}-\d{2}$/.test(String(r[col]||''))))throw Error('Last checked dates are unavailable or not yet calculated');
 return data.slice(hasHeader?1:0).filter(Array.isArray).map(r=>({name:String(hasHeader?(name>=0?r[name]:first>=0&&last>=0?[r[first],r[last]].join(' '):r[0]):r[0]||'').trim(),employeeNumber:String(r[hasHeader&&num>=0?num:1]??'').trim(),depot:String(r[hasHeader?depot:2]??'').trim(),lastChecked:String(r[col]??'').trim()})).filter(e=>e.name&&e.employeeNumber);
}
async function getSheet(sheet){
 const url=WEB_APP_URL+(WEB_APP_URL.includes('?')?'&':'?')+'sheet='+encodeURIComponent(sheet)+'&_='+Date.now();
 const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error(sheet+' HTTP '+response.status);
 const json=await response.json();if(!Array.isArray(json.data))throw Error(sheet+' did not return a valid list');return json.data;
}
function scopeDrivers(roster){
  let inspector='';try{inspector=typeof getInspector==='function'?getInspector():localStorage.getItem('activeInspector')||'';}catch(e){}
  const restricted=['a duncan','ali duncan','alan duncan'].includes(normalize(inspector).replace(/\./g,''));
  const allowed=new Set(['arbroath','perth','blairgowrie','forfar']);
  return restricted?roster.filter(e=>allowed.has(normalize(e.depot))):roster;
}
let driverCheckRequest;
function loadDriverChecks(){
 if(!driverCheckRequest){
  driverCheckRequest=getSheet('Employees').then(parseEmployees).finally(()=>{driverCheckRequest=null;});
 }
 return driverCheckRequest;
}
window.InspectorDriverLastChecks={
 async load(){
  const roster=await loadDriverChecks();
  if(!roster.length)throw Error('No employee records could be parsed');
  const scoped=scopeDrivers(roster);
  return [...new Map(scoped.map(e=>[number(e.employeeNumber),e])).values()];
 }
};
function ensureUnchecked(){
 const nav=$('reportsChecksNav'),parent=$('reportsChecks');if(!nav||!parent)return false;if($('homeUncheckedDrivers'))return true;
 const btn=document.createElement('button');btn.type='button';btn.dataset.open='homeUncheckedDrivers';btn.textContent='Driver Last Checks';nav.appendChild(btn);
 const section=document.createElement('section');section.id='homeUncheckedDrivers';section.className='section';
 section.innerHTML='<button class="backBtn" data-open="reportsChecks">← Back</button><h2>Driver Last Checks</h2><div class="panel"><p>Latest check dates from the shared Employees sheet.</p><div id="homeUncheckedCount" aria-live="polite"></div><select class="field" id="homeUncheckedDepot" aria-label="Filter by depot"><option value="">All depots</option></select><input class="field" id="homeUncheckedQuery" type="search" placeholder="Search name or employee number"><label for="driverCheckStatus">Check status</label><select class="field" id="driverCheckStatus"><option value="all">All drivers</option><option value="never">Never checked</option><option value="checked">Previously checked</option><option value="range">Last checked within date range</option></select><div id="driverCheckDates" hidden><label for="driverCheckFrom">From</label><input class="field" id="driverCheckFrom" type="date"><label for="driverCheckTo">To</label><input class="field" id="driverCheckTo" type="date"></div><label for="driverCheckSort">Sort by</label><select class="field" id="driverCheckSort"><option value="name">Driver name (A–Z)</option><option value="oldest">Oldest checked first</option><option value="newest">Most recently checked first</option></select><button type="button" id="driverCheckReset">Clear filters</button><button id="homeUncheckedRefresh" type="button">Refresh from Google Sheets</button><div id="homeUncheckedResults" aria-live="polite"></div></div>';
 parent.insertAdjacentElement('afterend',section);
 let roster=null,busy=false,error='';
 function renderUnchecked(){
  const box=$('homeUncheckedResults'),count=$('homeUncheckedCount'),select=$('homeUncheckedDepot');
  if(!roster){count.textContent=busy?'Loading employee check dates…':error||'Open to load records.';box.textContent='';return;}
  if(!roster.length){count.textContent='No employee records could be read. Check Employees sheet columns.';box.textContent='';return;}
  const scoped=scopeDrivers(roster);
  const selected=select.value,depots=[...new Set(scoped.map(e=>e.depot).filter(Boolean))].sort();
  const opts=['<option value="">All depots</option>',...depots.map(d=>'<option value="'+esc(d)+'">'+esc(d)+'</option>')].join('');
  if(select.dataset.options!==opts){select.innerHTML=opts;select.dataset.options=opts;select.value=depots.includes(selected)?selected:'';}
  const unique=[...new Map(scoped.map(e=>[number(e.employeeNumber),e])).values()];
  const status=$('driverCheckStatus').value,from=$('driverCheckFrom').value,to=$('driverCheckTo').value,sort=$('driverCheckSort').value;
  $('driverCheckDates').hidden=status!=='range';
  const query=normalize($('homeUncheckedQuery').value);
  const depotRows=unique.filter(e=>!select.value||e.depot===select.value);
  const never=depotRows.filter(e=>!e.lastChecked).length;
  count.textContent=depotRows.length+' drivers • '+(depotRows.length-never)+' checked • '+never+' never checked';
  if(status==='range'&&from&&to&&from>to){box.textContent='The From date must be on or before the To date.';return;}
  const visible=depotRows.filter(e=>{
   if(query&&!normalize(e.name).includes(query)&&!normalize(e.employeeNumber).includes(query))return false;
   if(status==='never')return !e.lastChecked;
   if(status==='checked')return !!e.lastChecked;
   if(status==='range')return !!e.lastChecked&&(!from||e.lastChecked>=from)&&(!to||e.lastChecked<=to);
   return true;
  }).sort((a,b)=>{
   if(sort==='oldest'&&a.lastChecked!==b.lastChecked)return a.lastChecked.localeCompare(b.lastChecked);
   if(sort==='newest'&&a.lastChecked!==b.lastChecked)return b.lastChecked.localeCompare(a.lastChecked);
   return a.name.localeCompare(b.name);
  });
  const displayDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):d;
  box.innerHTML=(error?'<p>'+esc(error)+' — showing last successful comparison.</p>':'')+'<p>'+visible.length+' matching drivers • Employees sheet only</p>'+(visible.map(e=>'<div class="homeDriverResult '+(e.lastChecked?'clear':'')+'"><b>'+esc(e.name)+'</b><small>Employee '+esc(e.employeeNumber)+' • '+esc(e.depot||'Depot not recorded')+'</small><div class="homeDriverStatus" style="color:'+(e.lastChecked?'#6fd0a4':'#ffbf66')+'">'+(e.lastChecked?'Last checked: '+esc(displayDate(e.lastChecked)):'Never checked')+'</div></div>').join('')||'<p>No matching drivers.</p>');
 }
 async function refresh(){if(busy)return;busy=true;error='';$('homeUncheckedRefresh').disabled=true;renderUnchecked();try{const nextRoster=await loadDriverChecks();if(!nextRoster.length)throw Error('No employee records could be parsed');roster=nextRoster;}catch(e){error='Google Sheets comparison failed: '+e.message;}finally{busy=false;$('homeUncheckedRefresh').disabled=false;renderUnchecked();}}
 document.addEventListener('click',e=>{if(e.target.closest('[data-open="homeUncheckedDrivers"]')){renderUnchecked();refresh();}});
 document.addEventListener('inspector-hub-login-change',()=>{ $('homeUncheckedDepot').value='';$('homeUncheckedQuery').value='';renderUnchecked();});
 window.addEventListener('storage',e=>{if(e.key==='activeInspector'){ $('homeUncheckedDepot').value='';$('homeUncheckedQuery').value='';renderUnchecked();}});
 $('homeUncheckedRefresh').onclick=refresh;$('homeUncheckedDepot').onchange=renderUnchecked;$('homeUncheckedQuery').oninput=renderUnchecked;
 ['driverCheckStatus','driverCheckFrom','driverCheckTo','driverCheckSort'].forEach(id=>$(id).onchange=renderUnchecked);
 $('driverCheckReset').onclick=()=>{ $('homeUncheckedDepot').value='';$('homeUncheckedQuery').value='';$('driverCheckStatus').value='all';$('driverCheckFrom').value='';$('driverCheckTo').value='';$('driverCheckSort').value='name';renderUnchecked(); };
 setInterval(()=>{if(section.classList.contains('active')&&!document.hidden)refresh();},30000);
 return true;
}


function init(){addStyles();let tries=0;const timer=setInterval(()=>{tries++;const homeReady=ensureUi(),reportReady=ensureUnchecked(),shortcutsReady=ensureReportShortcuts();if((homeReady&&reportReady&&shortcutsReady)||tries>120)clearInterval(timer);},250);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();