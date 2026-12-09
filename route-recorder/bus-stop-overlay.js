(function(){
'use strict';
const el=id=>document.getElementById(id);
const API='https://bustimes.org';
const cache=new Map();
const tidy=v=>String(v??'').replace(/\s+/g,' ').trim();
const dist=(a,b)=>Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*111320*Math.cos(a.lat*Math.PI/180));
const local=ms=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
function stamp(ms){const p=local(ms);return {date:p.year+'-'+p.month+'-'+p.day,seconds:+p.hour*3600+ +p.minute*60+ +p.second,label:p.hour+':'+p.minute};}
function seconds(v){
 if(typeof v==='number')return Number.isFinite(v)?v:NaN;
 const m=String(v??'').match(/^(?:(\d+)\s+)?(\d{1,3}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
 return m?Number(m[1]||0)*86400+Number(m[2])*3600+Number(m[3])*60+Number(m[4]||0):NaN;
}
function timeText(s){return String(Math.floor(s/3600)%24).padStart(2,'0')+':'+String(Math.floor(s/60)%60).padStart(2,'0');}
async function request(path,ttl=600000){
 const url=new URL(path,API);if(url.origin!==API)throw Error('Unexpected timetable address');
 const key=url.href,old=cache.get(key);if(old&&Date.now()-old.at<ttl)return old.value;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
 try{const res=await fetch(url.href,{signal:controller.signal,credentials:'omit',headers:{Accept:'application/json'}});
 if(!res.ok)throw Error('BusTimes '+res.status);const value=await res.json();if(cache.size>=180)cache.delete(cache.keys().next().value);cache.set(key,{at:Date.now(),value});return value;
 }finally{clearTimeout(timer);}
}
async function nearestStop(p){
 const dy=.002,dx=dy/Math.max(.2,Math.cos(p.lat*Math.PI/180));
 const q=new URLSearchParams({xmin:p.lon-dx,xmax:p.lon+dx,ymin:p.lat-dy,ymax:p.lat+dy});
 const map=await request('/stops.json?'+q,120000);
 const stops=(map.features||[]).map(f=>{
 const coords=f.geometry?.coordinates,prop=f.properties||{},match=String(prop.url||'').match(/\/stops\/([A-Za-z0-9]+)(?:[/?#]|$)/);
 if(!Array.isArray(coords)||!match)return null;
 const pos={lon:Number(coords[0]),lat:Number(coords[1])};return {code:match[1],name:tidy(prop.name),dist:dist(p,pos)};
 }).filter(s=>s&&Number.isFinite(s.dist)&&s.dist<=160).sort((a,b)=>a.dist-b.dist);
 if(!stops.length)throw Error('No mapped bus stop within 160 m.');
 return stops[0];
}
async function pages(path,max=2){
 let rows=[],next=path;
 for(let n=0;next&&n<max;n++){
  const r=await request(next);
  if(Array.isArray(r))return {rows:rows.concat(r),complete:true};
  rows.push(...(r.results||[]));next=r.next;
 }
 return {rows,complete:!next};
}
function candidates(trips,from){
 return trips.filter(t=>{const a=seconds(t.start),b=seconds(t.end);return Number.isFinite(a)&&Number.isFinite(b)&&b>=from&&a<=from+3600;})
 .sort((a,b)=>seconds(a.end)-seconds(b.end)||seconds(a.start)-seconds(b.start));
}
function calls(trip,code,from){
 const service=tidy(trip.service?.line_name),destination=tidy(trip.headsign);
 return (trip.times||[]).filter(t=>String(t.stop?.atco_code||'').toUpperCase()===code.toUpperCase()&&t.pick_up!==false&&String(t.call_condition||'').toLowerCase()!=='notstopping')
 .map(t=>({service,destination,seconds:seconds(t.aimed_departure_time||t.aimed_arrival_time)}))
 .filter(t=>t.service&&Number.isFinite(t.seconds)&&t.seconds>=from&&t.seconds<=from+3600);
}
async function snapshot(p,ms){
 const nearest=await nearestStop(p),when=stamp(ms);
 const stop=await request('/api/stops/'+encodeURIComponent(nearest.code)+'/');
 const services=[...new Set((stop.line_names||[]).map(tidy).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const result={name:tidy(stop.long_name||stop.name||nearest.name),distance:Math.round(nearest.dist),services,departures:[],date:when.date,time:when.label,source:'BusTimes',scheduleStatus:'Schedule unavailable'};
 if(!result.name)throw Error('Stop name unavailable.');
 if(!services.length)return result;
 try{
  const list=await pages('/api/services/?'+new URLSearchParams({stops:nearest.code}),2);
  const selected=list.rows.filter(x=>x.id&&services.includes(tidy(x.line_name))).slice(0,4);
  const jobs=await Promise.allSettled(selected.map(async service=>{
   const res=await pages('/api/trips/?'+new URLSearchParams({service:service.id,date:when.date}),2);
   return {service,trips:candidates(res.rows,when.seconds).slice(0,3)};
  }));
  const ids=[...new Set(jobs.flatMap(j=>j.status==='fulfilled'?j.value.trips.map(t=>t.id).filter(Boolean):[]))].slice(0,12);
  const rows=[];
  for(let i=0;i<ids.length;i+=4){
   const parts=await Promise.allSettled(ids.slice(i,i+4).map(async id=>calls(await request('/api/trips/'+encodeURIComponent(id)+'/'),nearest.code,when.seconds)));
   for(const part of parts)if(part.status==='fulfilled')rows.push(...part.value);
  }
  const seen=new Set();result.departures=rows.sort((a,b)=>a.seconds-b.seconds).filter(x=>{const key=x.service+'|'+x.destination+'|'+x.seconds;if(seen.has(key))return false;seen.add(key);return true;}).slice(0,3).map(x=>({service:x.service,destination:x.destination,time:timeText(x.seconds)}));
  result.scheduleStatus=result.departures.length?'Scheduled departures found':'No departure verified';
 }catch(e){/* Keep the stop/service list; never assume that no bus is scheduled. */}
 return result;
}
function lines(item){
 if(!item)return [];
 const services=item.services.slice(0,12).join(' · ')+(item.services.length>12?' …':'');
 return [item.name+' · '+item.distance+' m',services?'Services: '+services:'Services unavailable',item.departures.length?'Scheduled: '+item.departures.map(d=>d.service+' '+d.time).join(' · '):item.scheduleStatus,'BusTimes · '+item.date+' '+item.time];
}
function at(route,t){
 if(!route||route.showBusStops===false)return null;
 const list=route.busStopOverlays||[];let found=null;
 for(const item of list)if(item.t<=t&&t<item.t+15&&(!found||item.t>=found.t))found=item;
 return found;
}
function paint(id,item){
 const hud=el(id);if(!hud)return;hud.hidden=!item;hud.replaceChildren();
 if(!item)return;for(const [i,line] of lines(item).entries()){const e=document.createElement(i===0?'strong':'span');e.textContent=line;hud.appendChild(e);}
}
let captureTimer,working=false;
function setBusy(on){working=on;el('busStopCapture').disabled=on;el('busStopEditor').disabled=on||exporting;}
async function add(mode){
 if(working||exporting)return;
 const live=mode==='live',r=live?active:current;
 const t=live?(r?(performance.now()-started)/1000:0):el('player').currentTime||0;
 const point=live?(lastPos&&{lat:lastPos.latitude,lon:lastPos.longitude,accuracy:lastPos.accuracy}):(r&&findAt(r.points||[],t));
 const msg=live?'busStopCaptureStatus':'busStopEditorStatus';
 if(!point||!Number.isFinite(point.lat)||!Number.isFinite(point.lon)||!Number.isFinite(point.accuracy)||point.accuracy>100||(!live&&Math.abs(point.t-t)>5)){el(msg).textContent='GPS unavailable at this point.';return;}
 const time=live?Date.now():r.created+t*1000;
 if(!Number.isFinite(time)){el(msg).textContent='Recording date unavailable.';return;}
 setBusy(true);el(msg).textContent='Finding nearby services…';
 try{
  const item=await snapshot(point,time);
  if(live){
   if(r&&active!==r){el(msg).textContent='Recording ended before lookup completed; no marker saved.';return;}
   if(r){r.busStopOverlays=[...(r.busStopOverlays||[]),{...item,t}].sort((a,b)=>a.t-b.t);r.showBusStops=true;}
   paint('liveBusStopHUD',item);clearTimeout(captureTimer);captureTimer=setTimeout(()=>paint('liveBusStopHUD',null),15000);
   el(msg).textContent=r?'Stop overlay recorded at '+fmt(t):'Preview only — press while recording to save.';
  }else{
   if(current!==r||exporting)return;
   const old=r.busStopOverlays,show=r.showBusStops;
   r.busStopOverlays=[...(old||[]).filter(x=>Math.abs(x.t-t)>.1),{...item,t}].sort((a,b)=>a.t-b.t);r.showBusStops=true;
   try{await put('routes',r);}catch(e){r.busStopOverlays=old;r.showBusStops=show;throw e;}
   el('showBusStops').checked=true;el('player').currentTime=t;updateEditor(true);el(msg).textContent='Stop overlay added at '+fmt(t);
  }
 }catch(e){el(msg).textContent=e?.message||'BusTimes unavailable.';}finally{setBusy(false);}
}
el('busStopCapture').onclick=()=>add('live');
el('busStopEditor').onclick=()=>add('edit');
el('showBusStops').onchange=async()=>{if(!current||exporting)return;const r=current,old=r.showBusStops;r.showBusStops=el('showBusStops').checked;try{await put('routes',r);}catch(e){r.showBusStops=old;el('showBusStops').checked=old!==false;el('busStopEditorStatus').textContent=e.message;}updateEditor(true);};
const oldOpen=openRoute;openRoute=async function(id){await oldOpen(id);if(current?.id===id){el('showBusStops').checked=current.showBusStops!==false;el('busStopEditorStatus').textContent='';updateEditor(true);}};
const oldUpdate=updateEditor;updateEditor=function(force=false){oldUpdate(force);paint('editBusStopHUD',at(current,el('player').currentTime||0));};
const oldDraw=drawOverlay;drawOverlay=function(ctx,v,t){oldDraw(ctx,v,t);const item=at(current,t);if(!item)return;const k=ctx.canvas.width/1280,h=ctx.canvas.height,ls=lines(item),width=Math.min(ctx.canvas.width*.76,760*k),height=(ls.length*26+14)*k,x=20*k,y=Math.max(155*k,h-105*k-height);ctx.save();ctx.fillStyle='rgba(12,36,53,.94)';ctx.fillRect(x,y,width,height);ctx.textAlign='left';ctx.textBaseline='middle';ls.forEach((line,i)=>{ctx.font=(i===0?'bold ':'')+(i===3?15:22)*k+'px system-ui';ctx.fillStyle=i===1?'#58d6bc':'white';ctx.fillText(line,x+9*k,y+(18+i*26)*k,width-18*k);});ctx.restore();};
el('stop').addEventListener('click',()=>{clearTimeout(captureTimer);paint('liveBusStopHUD',null);});
})();