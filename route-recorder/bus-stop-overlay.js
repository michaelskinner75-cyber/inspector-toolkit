(function(){
'use strict';
const el=id=>document.getElementById(id);
const API='https://bustimes.org';
const cache=new Map();
const stagecoachCodes=new Set(['SSTY','SCPE','SSPH','SCFI','SCGS','STGS','STWS','SWB']);
function stage(o){return Array.isArray(o)?o.length>0&&o.every(stage):!!o&&(stagecoachCodes.has(String(o.noc||o.id||o.code||o).trim().toUpperCase())||/\b(?:stagecoach|western buses)\b/i.test(String(o.name||o)));}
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
function serviceNames(values){return [...new Set((Array.isArray(values)?values:[]).map(tidy).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));}
function compass(heading){return Number.isFinite(heading)?['N','NE','E','SE','S','SW','W','NW'][Math.round(((heading%360+360)%360)/45)%8]+'-bound':'';}
function stopList(map){
 return (map.features||[]).map(f=>{
 const coords=f.geometry?.coordinates,prop=f.properties||{},match=String(prop.url||'').match(/\/stops\/([A-Za-z0-9]+)(?:[/?#]|$)/);
 if(!Array.isArray(coords)||!match)return null;
 const lon=Number(coords[0]),lat=Number(coords[1]);if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;
 return {code:match[1],name:tidy(prop.name),lat,lon,heading:typeof prop.bearing==='number'?prop.bearing:null,direction:compass(typeof prop.bearing==='number'?prop.bearing:null),services:serviceNames(prop.services)};
 }).filter(Boolean);
}
function pickStop(stops,p,previous){
 const angle=(a,b)=>Math.abs(((a-b+540)%360)-180);
 const moving=Number.isFinite(p.heading)&&Number.isFinite(p.speed)&&p.speed>2;
 const choices=stops.map(s=>({...s,dist:dist(p,s)})).filter(s=>s.dist<=160);
 choices.sort((a,b)=>(a.dist+(moving&&Number.isFinite(a.heading)?angle(a.heading,p.heading)*.55:0))-(b.dist+(moving&&Number.isFinite(b.heading)?angle(b.heading,p.heading)*.55:0)));
 const best=choices[0],old=previous&&choices.find(s=>s.code===previous);
 if(old&&best&&best.code!==old.code&&old.dist<=120&&best.dist+30>=old.dist&&(!moving||!Number.isFinite(old.heading)||angle(old.heading,p.heading)<100))return old;
 return best||null;
}
async function nearestStop(p){
 const dy=.002,dx=dy/Math.max(.2,Math.cos(p.lat*Math.PI/180));
 const q=new URLSearchParams({xmin:p.lon-dx,xmax:p.lon+dx,ymin:p.lat-dy,ymax:p.lat+dy});
 const found=pickStop(stopList(await request('/stops.json?'+q,120000)),p);
 if(!found)throw Error('No mapped bus stop within 160 m.');
 return found;
}
function basicSnapshot(stop,ms){
 const when=stamp(ms);
 return {code:stop.code,name:stop.name,direction:stop.direction,distance:Math.round(stop.dist),services:[],departures:[],date:when.date,time:when.label,source:'BusTimes',scheduleStatus:'Schedule not checked'};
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
function calls(trip,code,from){if(!stage(trip.operator))return [];
 const service=tidy(trip.service?.line_name),destination=tidy(trip.headsign);
 return (trip.times||[]).filter(t=>String(t.stop?.atco_code||'').toUpperCase()===code.toUpperCase()&&t.pick_up!==false&&String(t.call_condition||'').toLowerCase()!=='notstopping')
 .map(t=>({service,destination,seconds:seconds(t.aimed_departure_time||t.aimed_arrival_time)}))
 .filter(t=>t.service&&Number.isFinite(t.seconds)&&t.seconds>=from&&t.seconds<=from+3600);
}
async function snapshot(p,ms,known=null){
 const nearest=known||await nearestStop(p),when=stamp(ms),result=basicSnapshot(nearest,ms);
 result.scheduleStatus='Schedule unavailable';
 try{const stop=await request('/api/stops/'+encodeURIComponent(nearest.code)+'/');result.name=tidy(stop.long_name||stop.name||nearest.name);}catch(e){/* Keep known map data. */}
 if(!result.name)throw Error('Stop name unavailable.');
 try{
  const list=await pages('/api/services/?'+new URLSearchParams({stops:nearest.code}),2);
  const stageServices=list.rows.filter(x=>x.id&&(!x.operator||stage(x.operator)||Array.isArray(x.operator)&&x.operator.some(stage)));result.services=serviceNames(stageServices.filter(x=>stage(x.operator)||Array.isArray(x.operator)&&x.operator.some(stage)).map(x=>x.line_name));const selected=stageServices.slice(0,4);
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
 return [item.name+(item.direction?' · '+item.direction:'')+' · '+item.distance+' m',services?'Services: '+services:'Services unavailable',item.departures.length?'Scheduled: '+item.departures.map(d=>d.service+' '+d.time).join(' · '):item.scheduleStatus,'BusTimes · '+item.date+' '+item.time];
}
function at(route,t){
 if(!route||route.showBusStops===false)return null;
 const list=route.busStopOverlays||[];let found=null;
 for(const item of list)if(item.t<=t&&t<(Number.isFinite(item.end)?item.end:item.t+15)&&(!found||item.t>=found.t))found=item;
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
   paint('liveBusStopHUD',item);clearTimeout(captureTimer);manualUntil=Date.now()+15000;captureTimer=setTimeout(()=>{manualUntil=0;paint('liveBusStopHUD',autoItem);},15000);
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
// Reuse the existing camera GPS watch; no second geolocation request.
let autoEnabled=false,autoItem=null,autoStop=null,autoSegment=null,autoRoute=null,autoEpoch=0,manualUntil=0;
let gpsAt=0,area=null,mapPending=false,lastMapRequest=0,schedulePending=false,lastSchedule=0,autoMs=0;
const recentSchedules=new Map();
const validGPS=()=>stream&&lastPos&&Date.now()-gpsAt<10000&&Number.isFinite(lastPos.accuracy)&&lastPos.accuracy<=75;
function currentPoint(){const c=lastPos;return c&&{lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,heading:c.heading,speed:c.speed};}
function captureTime(){return Math.max(0,(performance.now()-started)/1000);}
function recordInterval(){
 const r=active&&recorder&&recorder.state!=='inactive'&&!saving?active:null;
 if(!r||!autoItem){autoSegment=null;autoRoute=null;return;}
 const t=captureTime();
 if(autoRoute!==r||!autoSegment||autoSegment.code!==autoItem.code){
  autoRoute=r;autoSegment={...autoItem,t,end:t+1.2,automatic:true};
  (r.busStopOverlays||(r.busStopOverlays=[])).push(autoSegment);r.busStopOverlays.sort((a,b)=>a.t-b.t);r.showBusStops=true;
 }else autoSegment.end=t+1.2;
}
function closeInterval(){if(autoSegment&&autoRoute===active)autoSegment.end=Math.max(autoSegment.t+.1,captureTime());autoSegment=null;autoRoute=null;}
function clearAuto(){closeInterval();autoItem=null;autoStop=null;autoMs=0;if(!manualUntil||Date.now()>=manualUntil)paint('liveBusStopHUD',null);}
function syncAutoButton(){const button=el('busStopAuto');button.setAttribute('aria-pressed',String(autoEnabled));button.textContent='🚌 Auto services: '+(autoEnabled?'ON':'OFF');}
function setAuto(on){autoEnabled=on;autoEpoch++;if(!on){clearAuto();el('busStopCaptureStatus').textContent='';}else{el('busStopCaptureStatus').textContent='';}syncAutoButton();if(on)tickAuto();}
function areaContains(p){return area&&Date.now()-area.at<600000&&dist(p,area.center)<500;}
async function fetchArea(p){
 if(mapPending||Date.now()-lastMapRequest<8000)return;
 mapPending=true;lastMapRequest=Date.now();
 const epoch=autoEpoch,center={lat:Math.round(p.lat/.005)*.005,lon:Math.round(p.lon/.005)*.005};
 const dy=.008,dx=dy/Math.max(.2,Math.cos(center.lat*Math.PI/180));
 const q=new URLSearchParams({xmin:center.lon-dx,xmax:center.lon+dx,ymin:center.lat-dy,ymax:center.lat+dy});
 try{const map=await request('/stops.json?'+q,300000);if(epoch===autoEpoch)area={center,stops:stopList(map),at:Date.now()};}
 catch(e){if(epoch===autoEpoch&&!autoItem)el('busStopCaptureStatus').textContent='Bus stop data unavailable';}
 finally{mapPending=false;}
}
function scheduleKey(stop,ms){const x=stamp(ms);return stop.code+'|'+x.date+'|'+Math.floor(x.seconds/120);}
function enrich(stop,p,ms){
 const key=scheduleKey(stop,ms),cached=recentSchedules.get(key);
 if(cached){if(autoItem?.code===stop.code){Object.assign(autoItem,cached,{distance:autoItem.distance});if(autoSegment)Object.assign(autoSegment,cached,{distance:autoSegment.distance});}return;}
 if(schedulePending||working||Date.now()-lastSchedule<25000)return;
 schedulePending=true;lastSchedule=Date.now();
 const epoch=autoEpoch,r=autoRoute,segment=autoSegment;
 snapshot(p,ms,stop).then(item=>{
  if(recentSchedules.size>=100)recentSchedules.delete(recentSchedules.keys().next().value);
  recentSchedules.set(key,item);
  if(r&&r===active&&segment&&r.busStopOverlays?.includes(segment))Object.assign(segment,item,{distance:segment.distance});
  if(epoch!==autoEpoch||!autoEnabled||autoItem?.code!==stop.code||autoMs!==ms)return;
  Object.assign(autoItem,item,{distance:autoItem.distance});if(autoSegment&&autoRoute===active)Object.assign(autoSegment,item,{distance:autoSegment.distance});
  if(Date.now()>=manualUntil)paint('liveBusStopHUD',autoItem);
 }).catch(()=>{}).finally(()=>{schedulePending=false;});
}
function tickAuto(){
 if(!autoEnabled)return;
 if(!validGPS()||el('capture').hidden){clearAuto();return;}
 const p=currentPoint();
 if(!areaContains(p)){fetchArea(p);if(!area||dist(p,area.center)>700||Date.now()-area.at>900000){clearAuto();return;}}
 const found=pickStop(area?.stops||[],p,autoStop?.code);
 if(!found){clearAuto();return;}
 if(!autoStop||found.code!==autoStop.code||Date.now()-autoMs>=120000){closeInterval();autoStop=found;autoMs=Date.now();autoItem=basicSnapshot(found,autoMs);}
 autoItem.distance=Math.round(found.dist);
 recordInterval();
 enrich(found,p,autoMs);
 if(Date.now()>=manualUntil)paint('liveBusStopHUD',autoItem);
}
const basePosition=onPosition;onPosition=function(p){basePosition(p);gpsAt=Date.now();};
const baseRelease=releaseCamera;releaseCamera=function(){clearAuto();gpsAt=0;manualUntil=0;clearTimeout(captureTimer);paint('liveBusStopHUD',null);baseRelease();};
const baseFinish=finishRecording;finishRecording=async function(){closeInterval();return baseFinish();};
el('busStopAuto').onclick=()=>setAuto(!autoEnabled);
syncAutoButton();setInterval(tickAuto,1000);
el('busStopCapture').onclick=()=>add('live');
el('busStopEditor').onclick=()=>add('edit');
el('showBusStops').onchange=async()=>{if(!current||exporting)return;const r=current,old=r.showBusStops;r.showBusStops=el('showBusStops').checked;try{await put('routes',r);}catch(e){r.showBusStops=old;el('showBusStops').checked=old!==false;el('busStopEditorStatus').textContent=e.message;}updateEditor(true);};
const oldOpen=openRoute;openRoute=async function(id){await oldOpen(id);if(current?.id===id){el('showBusStops').checked=current.showBusStops!==false;el('busStopEditorStatus').textContent='';updateEditor(true);}};
const oldUpdate=updateEditor;updateEditor=function(force=false){oldUpdate(force);paint('editBusStopHUD',at(current,el('player').currentTime||0));};
const oldDraw=drawOverlay;drawOverlay=function(ctx,v,t){oldDraw(ctx,v,t);const item=at(current,t);if(!item)return;const w=ctx.canvas.width,h=ctx.canvas.height,k=Math.min(w/1280,h/720),ls=lines(item),pad=6*k,lineHeight=18*k,x=12*k;ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';const font=i=>(i===0?'bold ':'')+(i===3?11:16)*k+'px system-ui';const width=Math.min(w*.58,Math.max(...ls.map((line,i)=>{ctx.font=font(i);return ctx.measureText(line).width;}))+2*pad);const height=ls.length*lineHeight+2*pad,y=h-64*k-height;ctx.fillStyle='rgba(12,36,53,.78)';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,width,height,5*k);else ctx.rect(x,y,width,height);ctx.fill();ls.forEach((line,i)=>{ctx.font=font(i);ctx.fillStyle=i===1?'#58d6bc':'white';ctx.fillText(line,x+pad,y+pad+(i+.5)*lineHeight,width-2*pad);});ctx.restore();};
el('stop').addEventListener('click',()=>{closeInterval();clearTimeout(captureTimer);manualUntil=0;paint('liveBusStopHUD',null);});
})();