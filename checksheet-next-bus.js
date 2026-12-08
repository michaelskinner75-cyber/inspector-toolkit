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
const API='https://bustimes.org';
async function json(path){
 return JSON.parse(await get(API+path,{headers:{Accept:'application/json'}}));
}
function bounds(lat,lon,dy,dx){return new URLSearchParams({xmin:lon-dx,ymin:lat-dy,xmax:lon+dx,ymax:lat+dy}).toString();}
function metres(lat,lon,y,x){return Math.hypot((y-lat)*111320,(x-lon)*111320*Math.cos(lat*Math.PI/180));}
async function nearby(){
 const p=await new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(Error('Location permission unavailable'));
  navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
 });
 const {latitude:lat,longitude:lon}=p.coords;
 const result=await json('/stops.json?'+bounds(lat,lon,.006,.012));
 return (result.features||[]).map(f=>{
  const [x,y]=f.geometry.coordinates,prop=f.properties||{};
  return {code:stopCode(prop.url),name:clean(prop.name),bearing:prop.indicator||'',dist:Math.round(metres(lat,lon,y,x))};
 }).filter(s=>s.code&&s.name).sort((a,b)=>a.dist-b.dist).slice(0,6);
}
function departureTime(v,date){
 if(!v)return NaN;
 const raw=String(v);if(/^\d{2}:\d{2}/.test(raw))return Date.parse(date+'T'+raw.slice(0,5)+':00');
 return Date.parse(raw);
}
function timeLabel(ms){return Number.isFinite(ms)?new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms)):'';}
function matchJourney(detail,vehicle,code,now,date){
 const trip=detail?.trip;if(!trip||!Array.isArray(trip.times))return [];
 if(detail.date&&detail.date!==date)return [];
 // A departure must be on this exact stop's itinerary and not already passed.
 const service=clean(vehicle.service?.line_name||detail.route_name||trip.service?.line_name);
 const destination=clean(detail.destination||vehicle.destination||trip.headsign);
 if(!routeOK(service)||!destination)return [];
 const fleet=fleetOf(vehicle.vehicle?.name)||clean(detail.vehicle?.fleet_code);
 const out=[];
 for(const t of trip.times){
  if(String(t.stop?.atco_code||'').toUpperCase()!==code||t.pick_up===false||t.call_condition==='notStopping'||t.actual_departure_time)continue;
  const scheduled=departureTime(t.aimed_departure_time||t.aimed_arrival_time,date);
  const expected=departureTime(t.expected_departure_time||t.expected_arrival_time,date);
  const when=Number.isFinite(expected)?expected:scheduled;
  if(!Number.isFinite(when)||when<now-30000||when>now+90*60000)continue;
  out.push({service,destination,fleet:/^\d{3,6}$/.test(fleet)?fleet:fleetOf(vehicle.vehicle?.name),scheduled:timeLabel(scheduled),expected:timeLabel(expected),when});
 }
 return out;
}
async function lookup(code){
 const stop=await json('/api/stops/'+encodeURIComponent(code)+'/');
 const name=clean(stop.long_name||stop.name||stop.common_name);
 const coords=stop.location;if(!Array.isArray(coords)||coords.length<2)throw Error('Stop has no map coordinates');
 const [lon,lat]=coords.map(Number);
 if(!Number.isFinite(lat)||!Number.isFinite(lon))throw Error('Stop coordinates unavailable');
 // Get live buses in the area directly from BusTimes, then verify the stop on each journey.
 const vehicles=await json('/vehicles.json?'+bounds(lat,lon,.12,.20));
 const lineNames=new Set((stop.line_names||[]).map(x=>clean(x).toUpperCase()));
 const candidates=(Array.isArray(vehicles)?vehicles:[]).filter(v=>v.journey_id&&Array.isArray(v.coordinates)&&(!lineNames.size||!v.service?.line_name||lineNames.has(clean(v.service.line_name).toUpperCase())))
 .sort((a,b)=>metres(lat,lon,a.coordinates[1],a.coordinates[0])-metres(lat,lon,b.coordinates[1],b.coordinates[0]));
 const unique=[...new Map(candidates.map(v=>[v.journey_id,v])).values()].slice(0,16);
 const rows=[],now=Date.now(),{date}=currentDateTime();
 for(let i=0;i<unique.length;i+=4){
  const group=await Promise.allSettled(unique.slice(i,i+4).map(async v=>matchJourney(await json('/api/vehiclejourneys/'+encodeURIComponent(v.journey_id)+'/details/'),v,code,now,date)));
  for(const r of group)if(r.status==='fulfilled')rows.push(...r.value);
 }
 rows.sort((a,b)=>a.when-b.when);
 if(!rows.length)throw Error('No approaching tracked buses with a confirmed stop call');
 return {name,rows,coords:[lon,lat],source:'BusTimes live tracked journeys'};
}
function field(id,value){
 const el=$(id);if(!el)return;el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
}
function apply(row,name,code,coords){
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
 const boarding=$('csBoarding');if(boarding){boarding.dataset.stopCode=code||'';boarding.dataset.nextBusStopName=name;delete boarding.dataset.stopLat;delete boarding.dataset.stopLon;if(coords){boarding.dataset.stopLat=String(coords[1]);boarding.dataset.stopLon=String(coords[0]);}field('csBoarding',name);}
}
function init(){
 const box=$('csNextBusTools');
 if(!box||!$('csNextBusBtn'))return false;
 if(box.dataset.bound==='1')return true;
 box.dataset.bound='1';
 const style=document.createElement('style');style.id='csNextBusCss';
 style.textContent='#csNextBusTools{padding:7px 0 3px;display:grid;gap:5px}#csNextBusTools button{width:100%;min-height:42px;border-radius:9px;border:1px solid #416783;background:#17324b;color:white;font-weight:800;padding:8px;cursor:pointer}#csNextBusTools #csNextBusBtn{background:#eea83e;color:#07131e;border-color:#eea83e}#csNextBusTools button:disabled{opacity:.6}#csNextBusStatus{font-size:12px;color:#c5d2dc;line-height:1.35}#csNextBusChoices{display:grid;gap:5px}#csNextBusTools input,#csNextBusTools textarea{width:100%;box-sizing:border-box;background:#0a1b2a;border:1px solid #416783;border-radius:8px;padding:8px;color:white;margin:5px 0;font:inherit}#checksheet #csNextBusManual summary{min-height:30px;padding:0;font-size:12px;color:#c5d2dc}#csNextBusManual:not([open]){margin:0}#checksheet #csLiveMap[open]{max-height:68vh;max-height:68dvh;overflow:auto}';
 if(!$('csNextBusCss'))document.head.appendChild(style);
 const status=t=>{$('csNextBusStatus').textContent=t;};
 const choices=$('csNextBusChoices');
 status('Select the exact stop shown on BusTimes, then confirm a matching departure.');
 let busy=false,chosen=null,revision=0;
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;choices.appendChild(b);}
 function use(row,name,code,coords){
  if(!name){status('Stop name missing. Choose a boarding stop or paste its heading first.');return;}
  if(!document.getElementById('checksheet')?.classList.contains('active')||box.classList.contains('inspectionModeHidden')){status('Open Inspection before applying a bus.');return;}
  apply(row,name,code,coords);choices.replaceChildren();$('csNextBusManual').open=false;
  status('Added '+row.service+' to '+row.destination+(row.fleet?' · Fleet '+row.fleet:' · Fleet not listed; enter manually')+' · '+name+'. Check before saving.');
 }
 function openStop(code){
  const map=$('csLiveMap');if(!map)return;
  const body=map.querySelector('.csMapBody');if(!body)return;
  let frame=body.querySelector('iframe');
  if(!frame){frame=document.createElement('iframe');frame.title='BusTimes stop departures';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');frame.setAttribute('allow','geolocation');body.prepend(frame);}
  frame.src='https://bustimes.org/stops/'+encodeURIComponent(code);map.open=true;
 }
 function review(row,name,code,coords){
  choices.replaceChildren();
  const info=document.createElement('div');info.style.cssText='padding:10px;border:1px solid #eea83e;border-radius:9px;white-space:pre-line';
  info.textContent=['Stop: '+name+(code?' ('+code+')':''),'Service: '+row.service,'Destination: '+row.destination,'Fleet: '+(row.fleet||'Not listed — enter manually'),'Scheduled: '+(row.scheduled||'—')+' / Expected: '+(row.expected||'—')].join('\n');
  choices.appendChild(info);
  status('Compare these four details with the BusTimes departure before applying.');
  button('CONFIRM AND FILL CHECK SHEET',()=>use(row,name,code,coords));
  button('CANCEL / SELECT AGAIN',()=>{choices.replaceChildren();status('No inspection fields changed. Select the correct stop or paste the departure.');});
 }
 async function show(code,name){
  if(busy)return;busy=true;const token=++revision;choices.replaceChildren();$('csNextBusBtn').disabled=true;
  $('csNextBusStopCode').value=code;openStop(code);status('Looking up tracked departures for stop '+code+'…');
  try{
   const data=await lookup(code);if(token!==revision)return;
   const stopName=data.name||name;
   chosen={code,name:stopName,coords:data.coords};if(!stopName)throw Error('Stop name unavailable.');
   status('Selected: '+stopName+' ('+code+'). Compare candidates with the stop table above. These are tracked journeys, not the official departure table order.');
   for(const r of data.rows.slice(0,8))button(r.service+' · '+r.destination+' · '+(r.fleet||'No fleet')+' · '+(r.expected||r.scheduled),()=>review(r,stopName,code,data.coords));
  }catch(e){if(token!==revision)return;status((e?.message||'Live lookup unavailable')+'. Copy the actual departure row from the BusTimes stop page and paste it below.');$('csNextBusManual').open=true;chosen={code,name};}
  finally{busy=false;$('csNextBusBtn').disabled=false;}
 }
 function selected(){
  const boarding=$('csBoarding'),value=boarding?.value||'',code=stopCode(value)||(value&&value===boarding?.dataset.nextBusStopName?stopCode(boarding.dataset.stopCode):'');
  return code?{code,name:clean(value.replace(/\s*\([^)]*\)\s*$/,''))}:null;
 }
 $('csNextBusBtn').onclick=async()=>{
  if(busy)return;
  const s=selected();
  busy=true;const token=++revision;$('csNextBusBtn').disabled=true;choices.replaceChildren();status('Finding nearby stops — select the exact stop and direction shown on BusTimes…');
  $('csNextBusManual').open=true;
  try{
   let stops;try{stops=await nearby();}catch(e){if(typeof window.inspectorFindNearbyStops!=='function')throw e;stops=await window.inspectorFindNearbyStops(false);}if(token!==revision)return;
   const found=stops.filter(s=>stopCode(s.code)).slice(0,8);
   if(s&&!found.some(x=>stopCode(x.code)===s.code))found.unshift({...s,dist:null});
   if(!found.length)throw Error('No nearby stops with a code');
   status('Choose your boarding stop (check the direction).');
   for(const s of found)button(s.name+(s.bearing?' · '+s.bearing:'')+' · '+stopCode(s.code)+(s.dist!=null?' · '+s.dist+' m':''),()=>show(stopCode(s.code),s.name));
  }catch(e){if(token!==revision)return;status('No nearby stop found. Enter the exact stop code shown on BusTimes or paste the departure.');$('csNextBusManual').open=true;if(s)button('Confirm stop: '+s.name+' · '+s.code,()=>show(s.code,s.name));}
  finally{busy=false;$('csNextBusBtn').disabled=false;}
 };
 $('csNextBusLookup').onclick=()=>{const code=stopCode($('csNextBusStopCode').value);if(!code){status('Enter the ATCO stop code shown on BusTimes, e.g. 6500K0848.');return;}const s=selected();show(code,s?.code===code?s.name:'');};
 $('csNextBusPasteBtn').onclick=()=>{
  const text=$('csNextBusPaste').value,parsed=parseText(text),s=selected();
  const row=parsed.rows[0];if(!row){status('Could not read a departure. Copy the service, destination, fleet and departure time together.');return;}
  const first=clean(text.split(/\r?\n/).find(l=>clean(l))||'');
  const heading=first&&!routeOK(first)&&!first.includes('|')&&!/\t|\d{1,2}:\d{2}|^To\b|^#/.test(first)?first:'';
  const name=parsed.name||heading||chosen?.name||'';
  if(!name){status('Enter the boarding stop in the inspection or copy the stop heading as well.');return;}
  const code=stopCode(text)||chosen?.code||'';review(row,name,code,chosen?.code===code?chosen.coords:null);
 };
 document.addEventListener('click',e=>{if(e.target.closest('#clearCheckFormBtn,#saveCheckSheetBtn,[data-open="home"],[data-check-type]')){revision++;choices.replaceChildren();chosen=null;status('Select the exact stop shown on BusTimes, then confirm a matching departure.');$('csNextBusPaste').value='';$('csNextBusStopCode').value='';$('csNextBusManual').open=false;}});
 return true;
}
if(!init()){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else {let n=0;const timer=setInterval(()=>{if(init()||++n>120)clearInterval(timer);},250);}}
})();