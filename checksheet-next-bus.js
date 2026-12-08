(function(){
'use strict';
const $=id=>document.getElementById(id);
const clean=s=>String(s||'').replace(/\u00ad/g,'').replace(/\s+/g,' ').trim();
const stopCode=s=>String(s||'').match(/\b\d{4}[A-Z][A-Z0-9]{3,9}\b/i)?.[0]?.toUpperCase()||'';
const fleetOf=s=>clean(s).match(/(?:^|\s)(\d{4,6})\s*[-–—]\s*[A-Z]{1,3}\d{1,4}\s*[A-Z]{1,3}\b/i)?.[1]||'';
const routeOK=s=>/^[A-Z]{0,4}\d{1,4}[A-Z]{0,3}$/i.test(s)||/^[A-Z]{1,3}$/i.test(s);
const hhmm=s=>/^\d{1,2}:\d{2}$/.test(clean(s));
const md=s=>clean(String(s||'').replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/<br\s*\/?>/gi,' ').replace(/\*\*|~~/g,''));
function rowData(service,rawDest,times){
 service=md(service); const destination=md(rawDest).replace(/\s+\d{4,6}\s*[-–—]\s*[A-Z]{1,3}\d{1,4}\s*[A-Z]{1,3}\b.*$/i,'').trim();
 if(!routeOK(service)||!destination||!times.some(hhmm))return null;
 return {service,destination,fleet:fleetOf(md(rawDest)),scheduled:clean(times[0]),expected:clean(times[1])};
}
function parseHTML(html){
 const doc=new DOMParser().parseFromString(html,'text/html'),rows=[];
 for(const tr of doc.querySelectorAll('#departures tbody tr')){
  const cells=[...tr.querySelectorAll(':scope > td')];if(cells.length<3||cells[2].querySelector('s,del'))continue;
  const dest=cells[1].cloneNode(true),vehicle=dest.querySelector('.vehicle'),fleet=fleetOf(vehicle?.textContent);
  vehicle?.remove();const row=rowData(cells[0].textContent,dest.textContent,cells.slice(2).map(c=>c.textContent));
  if(row){row.fleet=fleet;rows.push(row);}
 }
 return {name:clean(doc.querySelector('h1')?.textContent),rows};
}
function parseText(text){
 const rows=[],lines=String(text||'').split(/\r?\n/);
 const name=md(lines.find(l=>/^#\s+/.test(l)&&!/bus\s*times/i.test(l))?.replace(/^#\s+/,'')||'');
 for(const line of lines){
  const cells=line.includes('|')?line.trim().replace(/^\||\|$/g,'').split('|'):line.split('\t');
  if(cells.length<3||/~~\s*\d{1,2}:\d{2}/.test(line))continue;
  const row=rowData(cells[0],cells[1],cells.slice(2).map(md));if(row)rows.push(row);
 }
 // iOS text selection may put the vehicle on its own line instead of in the table.
 if(!rows.length){
  for(let i=0;i<lines.length;i++){
   const line=md(lines[i]);const m=line.match(/^([A-Z]*\d+[A-Z]*|\d+[A-Z]*)\s+(.+?)\s+(\d{1,2}:\d{2})(?:\s+(\d{1,2}:\d{2}))?$/i);
   if(m){const row=rowData(m[1],m[2],[m[3],m[4]||'']);if(row)rows.push(row);continue;}
   if(!routeOK(line))continue;
   let destination=md(lines[i+1]),raw=destination,j=i+2;if(!destination||hhmm(destination))continue;
   if(fleetOf(md(lines[j]))){raw+=' '+md(lines[j]);j++;}
   if(hhmm(md(lines[j]))){const row=rowData(line,raw,[md(lines[j]),hhmm(md(lines[j+1]))?md(lines[j+1]):'']);if(row)rows.push(row);}
  }
 }
 return {name,rows};
}
async function get(url,options={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{const r=await fetch(url,{...options,signal:controller.signal,credentials:'omit',cache:'no-store'});if(!r.ok)throw Error('BusTimes returned '+r.status);return await r.text();}finally{clearTimeout(timer);}
}
function currentDateTime(){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
async function lookup(code){
 const {date,time}=currentDateTime(),url='https://bustimes.org/stops/'+encodeURIComponent(code)+'?date='+date+'&time='+encodeURIComponent(time);
 try{const data=parseHTML(await get(url));if(data.rows.length)return {...data,source:'BusTimes'};}catch(e){}
 // BusTimes stop pages do not expose CORS. Request only the public stop page through the
 // same public reader already used for stop-name lookups elsewhere in the Hub.
 const data=parseText(await get('https://r.jina.ai/'+url,{headers:{'X-No-Cache':'true','X-Return-Format':'markdown'}}));
 if(!data.rows.length)throw Error('No readable departures were returned.');
 return {...data,source:'BusTimes via public reader'};
}
function field(id,value){
 const el=$(id);if(!el)return;el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
}
function apply(row,name,code){
 const service=$('csService'),search=$('csServiceSearch');
 const wrap=document.querySelector('[data-for-service="csService"]');
 if(wrap?._clear)wrap._clear();
 if(search)search.value=row.service;
 if(service){service.value=row.service;service.dispatchEvent(new Event('change',{bubbles:true}));}
 field('csDestination',row.destination);
 const choice=$('csDestinationChoice'),manual=$('csDestinationManual');
 if(choice&&manual){
  const exact=[...choice.options].find(o=>o.value===row.destination);
  choice.value=exact?row.destination:'__manual__';manual.style.display=exact?'none':'block';manual.value=exact?'':row.destination;
 }
 field('csFleet',row.fleet||'');
 const boarding=$('csBoarding');if(boarding){boarding.dataset.stopCode=code||'';boarding.dataset.nextBusStopName=name;delete boarding.dataset.stopLat;delete boarding.dataset.stopLon;field('csBoarding',name);}
}
function init(){
 const body=document.querySelector('#csLiveMap .csMapBody');if(!body||$('csNextBusTools'))return false;
 const box=document.createElement('div');box.id='csNextBusTools';
 box.innerHTML='<button type="button" id="csNextBusBtn">AUTO-FILL FROM NEXT BUS</button><div id="csNextBusStatus" role="status" aria-live="polite">Uses your selected boarding stop or finds nearby stops.</div><div id="csNextBusChoices"></div><details id="csNextBusManual"><summary>Use a different stop / paste departures</summary><input id="csNextBusStopCode" type="text" placeholder="BusTimes stop code or stop link" autocomplete="off"><button type="button" id="csNextBusLookup">Look up stop</button><textarea id="csNextBusPaste" rows="4" placeholder="Paste the stop heading and departure row (service, destination, fleet, times) copied from BusTimes"></textarea><button type="button" id="csNextBusPasteBtn">Use copied departure</button></details>';
 body.appendChild(box);
 const style=document.createElement('style');style.id='csNextBusCss';
 style.textContent='#csNextBusTools{padding:7px 0 3px;display:grid;gap:5px}#csNextBusTools button{width:100%;min-height:42px;border-radius:9px;border:1px solid #416783;background:#17324b;color:white;font-weight:800;padding:8px;cursor:pointer}#csNextBusTools #csNextBusBtn{background:#eea83e;color:#07131e;border-color:#eea83e}#csNextBusTools button:disabled{opacity:.6}#csNextBusStatus{font-size:12px;color:#c5d2dc;line-height:1.35}#csNextBusChoices{display:grid;gap:5px}#csNextBusTools input,#csNextBusTools textarea{width:100%;box-sizing:border-box;background:#0a1b2a;border:1px solid #416783;border-radius:8px;padding:8px;color:white;margin:5px 0;font:inherit}#checksheet #csNextBusManual summary{min-height:30px;padding:0;font-size:12px;color:#c5d2dc}#csNextBusManual:not([open]){margin:0}#checksheet #csLiveMap[open]{max-height:68vh;max-height:68dvh;overflow:auto}';
 document.head.appendChild(style);
 const status=t=>{$('csNextBusStatus').textContent=t;};
 const choices=$('csNextBusChoices');
 let busy=false,chosen=null,revision=0;
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;choices.appendChild(b);}
 function use(row,name,code){
  if(!name){status('Stop name missing. Choose a boarding stop or paste its heading first.');return;}
  if(!document.getElementById('checksheet')?.classList.contains('active')||document.getElementById('csLiveMap')?.classList.contains('inspectionModeHidden')){status('Open Inspection before applying a bus.');return;}
  apply(row,name,code);choices.replaceChildren();$('csNextBusManual').open=false;
  status('Added '+row.service+' to '+row.destination+(row.fleet?' · Fleet '+row.fleet:' · Fleet not listed; enter manually')+' · '+name+'. Check before saving.');
 }
 async function show(code,name){
  if(busy)return;busy=true;const token=++revision;choices.replaceChildren();$('csNextBusBtn').disabled=true;status('Looking up departures for '+(name||code)+'…');
  try{
   const data=await lookup(code);if(token!==revision)return;
   const stopName=data.name||name;
   chosen={code,name:stopName};if(!stopName)throw Error('Stop name unavailable.');
   const row=data.rows[0];
   status('Next listed departure at '+stopName+' ('+data.source+'). Confirm the bus before filling the inspection.');
   for(const r of data.rows.slice(0,3))button((r===row?'USE NEXT BUS: ':'')+r.service+' · '+r.destination+(r.fleet?' · '+r.fleet:' · No fleet')+' · '+(r.expected||r.scheduled),()=>use(r,stopName,code));
  }catch(e){if(token!==revision)return;status('Live lookup unavailable. Select and copy the departure from the embedded BusTimes page, then paste it below.');$('csNextBusManual').open=true;chosen={code,name};}
  finally{busy=false;$('csNextBusBtn').disabled=false;}
 }
 function selected(){
  const boarding=$('csBoarding'),value=boarding?.value||'',code=stopCode(value)||(value&&value===boarding?.dataset.nextBusStopName?stopCode(boarding.dataset.stopCode):'');
  return code?{code,name:clean(value.replace(/\s*\([^)]*\)\s*$/,''))}:null;
 }
 $('csNextBusBtn').onclick=async()=>{
  if(busy)return;
  const s=selected();if(s){show(s.code,s.name);return;}
  busy=true;const token=++revision;$('csNextBusBtn').disabled=true;choices.replaceChildren();status('Finding nearby stops…');
  try{
   if(typeof window.inspectorFindNearbyStops!=='function')throw Error('Nearby lookup unavailable');
   const stops=await window.inspectorFindNearbyStops(false);if(token!==revision)return;
   const found=stops.filter(s=>stopCode(s.code)).slice(0,5);
   if(!found.length)throw Error('No nearby stops with a code');
   status('Choose your boarding stop (check the direction).');
   for(const s of found)button(s.name+(s.bearing?' · '+s.bearing:'')+' · '+s.dist+' m',()=>show(stopCode(s.code),s.name));
  }catch(e){if(token!==revision)return;status('No nearby stop found. Enter the stop code shown on BusTimes or paste the departure.');$('csNextBusManual').open=true;}
  finally{busy=false;$('csNextBusBtn').disabled=false;}
 };
 $('csNextBusLookup').onclick=()=>{const code=stopCode($('csNextBusStopCode').value);if(!code){status('Enter the ATCO stop code shown on BusTimes, e.g. 6500K0848.');return;}const s=selected();show(code,s?.code===code?s.name:'');};
 $('csNextBusPasteBtn').onclick=()=>{
  const text=$('csNextBusPaste').value,parsed=parseText(text),s=selected();
  const row=parsed.rows[0];if(!row){status('Could not read a departure. Copy the service, destination, fleet and departure time together.');return;}
  const first=clean(text.split(/\r?\n/).find(l=>clean(l))||'');
  const heading=first&&!routeOK(first)&&!first.includes('|')&&!/\t|\d{1,2}:\d{2}|^To\b|^#/.test(first)?first:'';
  const name=parsed.name||heading||chosen?.name||s?.name||clean($('csBoarding')?.value);
  if(!name){status('Enter the boarding stop in the inspection or copy the stop heading as well.');return;}
  use(row,name,stopCode(text)||chosen?.code||s?.code||'');
 };
 document.addEventListener('click',e=>{if(e.target.closest('#clearCheckFormBtn,#saveCheckSheetBtn,[data-open="home"],[data-check-type]')){revision++;choices.replaceChildren();chosen=null;status('Uses your selected boarding stop or finds nearby stops.');$('csNextBusPaste').value='';$('csNextBusStopCode').value='';$('csNextBusManual').open=false;}});
 return true;
}
let n=0;const timer=setInterval(()=>{if(init()||++n>120)clearInterval(timer);},250);
})();