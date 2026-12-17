(function(){
'use strict';
const $=id=>document.getElementById(id);
const clean=s=>String(s||'').replace(/\u00ad/g,'').replace(/\s+/g,' ').trim();
// Use the same BusTimes stop URL identifier as Route Hub, not a fixed-length ATCO pattern.
const codeToken=value=>{const token=String(value??'').trim();return /^[A-Za-z0-9]{3,32}$/.test(token)?token.toUpperCase():'';};
const stopCode=value=>{
 const text=String(value??'').trim();
 const fromUrl=text.match(/\/stops\/([A-Za-z0-9]+)(?:[/?#]|$)/i)?.[1];
 if(fromUrl)return codeToken(fromUrl);
 const fromLabel=text.match(/\(([A-Za-z0-9]{3,32})\)\s*$/)?.[1];
 if(fromLabel&&/\d/.test(fromLabel))return codeToken(fromLabel);
 return /\d/.test(text)?codeToken(text):'';
};
const fleetOf=s=>clean(s).match(/^(\d{3,6})\s*(?:[-–—]|$)/)?.[1]||clean(s).match(/(?:^|\s)(\d{4,6})\s*[-–—]\s*[A-Z]{1,3}\d{1,4}\s*[A-Z]{1,3}\b/i)?.[1]||'';
const routeOK=s=>/^[A-Z0-9][A-Z0-9 /-]{0,19}$/i.test(s);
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
async function nearby(force=false){
 const p=await new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(Error('GPS unavailable'));
  navigator.geolocation.getCurrentPosition(resolve,e=>reject(Error(e.code===1?'GPS permission denied':e.code===3?'GPS timed out':'GPS unavailable')),{enableHighAccuracy:true,timeout:15000,maximumAge:force?0:10000});
 });
 const {latitude:lat,longitude:lon}=p.coords;
 // Match the Route Hub's BusTimes stop URL and starting search area.
 for(const radius of [.009,.015,.03]){
  const result=await json('/stops.json?'+bounds(lat,lon,radius,radius/Math.max(.2,Math.cos(lat*Math.PI/180))));
  const candidates=(result.features||[]).flatMap(f=>{
   const xy=f.geometry?.coordinates,prop=f.properties||{};
   if(!Array.isArray(xy)||xy.length<2||!xy.every(Number.isFinite))return [];
   const [x,y]=xy,code=codeToken(String(prop.url||'').match(/\/stops\/([A-Za-z0-9]+)(?:[/?#]|$)/i)?.[1])||codeToken(prop.atco_code);
   if(!code)return [];
   return [{code,name:clean(prop.name)||code,bearing:prop.indicator||'',dist:Math.round(metres(lat,lon,y,x))}];
  }).filter(s=>Number.isFinite(s.dist)&&s.dist<=radius*111320&&!/Edinburgh Trams/i.test(s.name)).sort((a,b)=>a.dist-b.dist);
  const stops=[...new Map(candidates.map(s=>[s.code,s])).values()].sort((a,b)=>a.dist-b.dist).slice(0,8);
  if(stops.length)return stops;
 }
 throw Error('BusTimes returned no stops in this area');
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
 const service=clean(vehicle.service?.line_name||detail.route_name||trip.service?.line_name);
 const destination=clean(detail.destination||vehicle.destination||trip.headsign);
 if(!routeOK(service)||!destination)return [];
 const fleet=clean(vehicle.vehicle?.fleet_code||detail.vehicle?.fleet_code)||fleetOf(vehicle.vehicle?.name);
 const out=[],minutes=60000;
 const journeyId=String(vehicle.journey_id||detail.id||'');
 const live=Array.isArray(detail.live)?detail.live.find(v=>String(v.journey_id)===journeyId):null;
 const position=live&&Date.parse(live.datetime)>=Date.parse(vehicle.datetime||'')?live:vehicle;
 const stamp=Date.parse(position.datetime||'');
 // A cached journey or old GPS observation cannot establish a live arrival.
 if(!Number.isFinite(stamp)||stamp<now-10*minutes||stamp>now+minutes)return [];
 const freshPosition=stamp>=now-3*minutes;
 const observed=v=>{const t=departureTime(v,date);return Number.isFinite(t)&&t<=now+30000?t:NaN;};
 let progress=-1,progressAt=NaN;
 const codeOf=t=>String(t?.stop?.atco_code||'').toUpperCase();
 const refCode=v=>String(typeof v==='string'?v:v?.atco_code||v?.stop?.atco_code||v?.stop_ref||'').toUpperCase();
 const routeProgress=position.progress||{};
 const nextCode=refCode(routeProgress.next_stop||position.stops?.[1]);
 const prevCode=refCode(routeProgress.prev_stop||position.stops?.[0]);
 const pairs=[];
 for(let i=0;i<trip.times.length-1;i++){
  if(codeOf(trip.times[i])===prevCode&&codeOf(trip.times[i+1])===nextCode)pairs.push(i);
 }
 const exactPair=pairs.find(i=>routeProgress.id!=null&&String(trip.times[i].id)===String(routeProgress.id));
 const pairIndex=exactPair??(pairs.length===1?pairs[0]:-1);
 // BusTimes map reports its vehicle delay in seconds, not minutes.
 const rawDelay=position.delay;
 const vehicleDelay=typeof rawDelay==='number'&&Number.isFinite(rawDelay)?rawDelay:null;
 for(let i=0;i<trip.times.length;i++){
  const t=trip.times[i],observations=[observed(t.actual_arrival_time),observed(t.actual_departure_time)].filter(Number.isFinite);
  if(observations.length){progress=i;progressAt=Math.max(...observations);}
 }
 for(let i=0;i<trip.times.length;i++){
  const t=trip.times[i];
  if(codeOf(t)!==code||t.pick_up===false||['notstopping','cancelled','canceled','skipped'].includes(String(t.call_condition||'').toLowerCase()))continue;
  const scheduled=departureTime(t.aimed_departure_time||t.aimed_arrival_time,date);
  if(!Number.isFinite(scheduled))continue;
  const departed=observed(t.actual_departure_time),arrived=observed(t.actual_arrival_time);
  const passed=Number.isFinite(departed)||i<progress||(pairIndex>=0&&i<=pairIndex);
  if(passed){
   const uniqueCall=trip.times.filter(x=>codeOf(x)===code).length===1;
   const immediatePast=uniqueCall&&pairIndex===i&&freshPosition;
   const laterObserved=i<progress&&Number.isFinite(progressAt)&&progressAt>=now-5*minutes;
   const evidence=Number.isFinite(departed)?departed:Number.isFinite(arrived)?arrived:NaN;
   const inferred= !Number.isFinite(departed)&&(immediatePast||laterObserved&&Number.isFinite(arrived));
   if((Number.isFinite(evidence)&&evidence<=now&&evidence>=now-10*minutes)||(inferred&&immediatePast&&!Number.isFinite(evidence))){
    const when=Number.isFinite(evidence)?evidence:stamp;
    out.push({service,destination,fleet:/^\d{3,6}$/.test(fleet)?fleet:fleetOf(vehicle.vehicle?.name),scheduled:timeLabel(scheduled),expected:'',passedAt:Number.isFinite(departed)?timeLabel(departed):'',passed:true,when,lateLabel:Number.isFinite(departed)?'Already passed · tracked departure':'Already passed · vehicle progress (estimated)',delay:null,journeyId,date});
   }
   continue;
  }
  const predicted=departureTime(t.expected_departure_time||t.expected_arrival_time,date);
  const hasPrediction=Number.isFinite(predicted)&&predicted>=now-30000&&predicted<=now+90*minutes;
  const overdue=scheduled<now-30000;
  const upstream=progress>=0&&progress<i&&Number.isFinite(progressAt)&&progressAt>=now-5*minutes;
  const upstreamCoords=trip.times[progress]?.stop?.location;
  const xy=position.coordinates;
  const nearUpstream=upstream&&Array.isArray(xy)&&Array.isArray(upstreamCoords)&&metres(upstreamCoords[1],upstreamCoords[0],xy[1],xy[0])<=1000;
  const nextIsTarget=nextCode===code&&trip.times.filter(x=>codeOf(x)===code).length===1;
  const approaching=(pairIndex>=0&&i>pairIndex)||nextIsTarget||nearUpstream;
  // Never convert elapsed timetable time into a delay. Only extrapolate the
  // map's actual delay when the reported vehicle is still upstream.
  const projected=freshPosition&&approaching&&vehicleDelay!==null?scheduled+vehicleDelay*1000:NaN;
  const hasProjection=Number.isFinite(projected)&&projected>=now-30000&&projected<=now+90*minutes;
  // A vehicle can be assigned to a future departure before it starts moving.
  // Keep that distinct from an overdue service: never infer lateness from assignment alone.
  const futureAssigned=scheduled>=now-30000&&scheduled<=now+90*minutes&&trip.times.filter(x=>codeOf(x)===code).length===1&&progress<=i;
  if(!freshPosition&&(overdue||!futureAssigned))continue;
  if(!approaching&&!hasPrediction&&!futureAssigned)continue;
  if(overdue&&(!approaching||!freshPosition))continue;
  if(overdue&&!hasPrediction&&!hasProjection&&now-scheduled>30*minutes)continue;
  const expected=hasPrediction?predicted:hasProjection?projected:NaN;
  const when=Number.isFinite(expected)?expected:Math.max(scheduled,now);
  if(when>now+90*minutes)continue;
  const delay=Number.isFinite(expected)?Math.round((expected-scheduled)/minutes):null;
  const lateLabel=delay===null?(overdue?'Overdue · approaching':approaching?'Live time unavailable':'Assigned · awaiting live time'):delay>0?delay+' min late':delay<0?Math.abs(delay)+' min early':'On time';
  out.push({service,destination,fleet:/^\d{3,6}$/.test(fleet)?fleet:fleetOf(vehicle.vehicle?.name),scheduled:timeLabel(scheduled),expected:timeLabel(expected),when,lateLabel,delay,journeyId,date});
 }
 return out;
}
async function pages(path,max=3){
 const out=[];let next=path;
 for(let i=0;i<max&&next;i++){
  const url=new URL(next,API);if(url.origin!==API)throw Error('Unexpected BusTimes source');
  const data=await json(url.pathname+url.search);
  if(Array.isArray(data))return {rows:out.concat(data),partial:false};
  out.push(...(data.results||[]));next=data.next;
 }
 return {rows:out,partial:!!next};
}
async function batch(items,fn,n=5){
 const out=[];for(let i=0;i<items.length;i+=n)out.push(...await Promise.allSettled(items.slice(i,i+n).map(fn)));return out;
}
function secondsOf(v){
 const m=String(v??'').match(/^(?:(\d+)\s+)?(\d{1,3}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
 return m?+(m[1]||0)*86400+ +m[2]*3600+ +m[3]*60+ +(m[4]||0):NaN;
}
function stageOperator(o){
 if(Array.isArray(o))return o.some(stageOperator);
 return !!o&&(/\b(?:stagecoach|western buses)\b/i.test(clean(o.name||o))||['SSTY','SCPE','SSPH','SCFI','SCGS','STGS','STWS','SWB'].includes(clean(o.noc||o.id||o.code||o).toUpperCase()));
}
async function scheduledFallback(code,services,now,date){
 const {time}=currentDateTime(),from=secondsOf(time),until=from+90*60;
 const days=[{date,from,until:Math.min(until,86400),offset:0}];
 if(until>=86400){const next=new Date(date+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);days.push({date:next.toISOString().slice(0,10),from:0,until:until-86400,offset:86400-from});}
 // Stagecoach services first, but preserve other supported operators on the check-sheet board.
 const chosen=[...services].sort((a,b)=>Number(stageOperator(b.operator))-Number(stageOperator(a.operator))).slice(0,20);
 let partial=chosen.length<services.length;
 const lists=await batch(days.flatMap(day=>chosen.map(service=>({day,service}))),async({day,service})=>{
  const result=await pages('/api/trips/?'+new URLSearchParams({service:service.id,date:day.date}),3);
  if(result.partial)partial=true;
  return result.rows.filter(t=>t.id&&secondsOf(t.end)>=day.from&&secondsOf(t.start)<=day.until).map(t=>({id:t.id,day,service,start:secondsOf(t.start)}));
 });
 const seen=new Set(),jobs=[];
 for(const r of lists){if(r.status!=='fulfilled'){partial=true;continue;}for(const j of r.value){const key=j.id+'|'+j.day.date;if(!seen.has(key)){seen.add(key);jobs.push(j);}}}
 jobs.sort((a,b)=>Number(stageOperator(b.service.operator))-Number(stageOperator(a.service.operator))||a.day.offset-b.day.offset||a.start-b.start);
 const limit=48;if(jobs.length>limit)partial=true;
 const details=await batch(jobs.slice(0,limit),async j=>{
  const trip=await json('/api/trips/'+encodeURIComponent(j.id)+'/');
  const service=clean(trip.service?.line_name||j.service.line_name),destination=clean(trip.headsign||trip.destination);
  if(!service||!destination)return [];
  return (trip.times||[]).flatMap(t=>{
   if(String(t.stop?.atco_code||'').toUpperCase()!==code||t.pick_up===false||['notstopping','cancelled','canceled','skipped'].includes(String(t.call_condition||'').toLowerCase()))return [];
   const sec=secondsOf(t.aimed_departure_time||t.aimed_arrival_time);
   if(!Number.isFinite(sec)||sec<j.day.from||sec>j.day.until)return [];
   const scheduled=String(Math.floor(sec/3600)%24).padStart(2,'0')+':'+String(Math.floor(sec/60)%60).padStart(2,'0');
   return [{service,destination,fleet:'',scheduled,expected:'',when:now+(j.day.offset+sec-j.day.from)*1000,lateLabel:'Scheduled only · no live tracking',delay:null,journeyId:'',tripId:String(j.id),date:j.day.date,scheduledOnly:true}];
  });
 });
 const rows=[];for(const r of details){if(r.status==='fulfilled')rows.push(...r.value);else partial=true;}
 return {rows,partial};
}
async function lookup(code){
 code=code.toUpperCase();
 const stop=await json('/api/stops/'+encodeURIComponent(code)+'/');
 const name=clean(stop.long_name||stop.name||stop.common_name);
 const coords=stop.location;if(!Array.isArray(coords)||coords.length<2)throw Error('Stop has no map coordinates');
 const [lon,lat]=coords.map(Number);
 if(!Number.isFinite(lat)||!Number.isFinite(lon))throw Error('Stop coordinates unavailable');
 // Resolve the real services calling at this stop before selecting vehicles.
 // This works in East and West Scotland, and avoids identical route numbers elsewhere.
 const [serviceResult,localResult]=await Promise.allSettled([pages('/api/services/?stops='+encodeURIComponent(code)),json('/vehicles.json?'+bounds(lat,lon,.12,.20))]);
 const services=serviceResult.status==='fulfilled'?serviceResult.value.rows.filter(s=>/^\d+$/.test(String(s.id))):[];
 const ids=[...new Set(services.map(s=>String(s.id)))], serviceIds=new Set(ids);
 const lineNames=new Set((stop.line_names||[]).map(x=>clean(x).toUpperCase()));
 const now=Date.now(),{date}=currentDateTime(),checked=new Set(),rows=[];
 let partial=serviceResult.status==='rejected'||serviceResult.value?.partial===true;
 const chunks=[];for(let i=0;i<Math.min(ids.length,72);i+=18)chunks.push(ids.slice(i,i+18));
 if(ids.length>72)partial=true;
 const requests=await Promise.allSettled(chunks.map(group=>json('/vehicles.json?service='+group.join(','))));
 const targeted=[];for(const result of requests){if(result.status==='fulfilled'&&Array.isArray(result.value))targeted.push(...result.value);else partial=true;}
 const local=localResult.status==='fulfilled'&&Array.isArray(localResult.value)?localResult.value:[];
 if(localResult.status==='rejected'&&!targeted.length)partial=true;
 const eligible=v=>v?.journey_id&&(Array.isArray(v.coordinates)||v.service?.id&&serviceIds.has(String(v.service.id)));
 const nextStop=v=>String(v.progress?.next_stop?.atco_code||v.progress?.next_stop||v.stops?.[1]?.atco_code||v.stops?.[1]||'').toUpperCase();
 const distance=v=>Array.isArray(v.coordinates)?metres(lat,lon,v.coordinates[1],v.coordinates[0]):Infinity;
 const candidates=[...new Map([...targeted,...local.filter(v=>serviceIds.has(String(v.service?.id))||!v.service?.id&&(!lineNames.size||!v.service?.line_name||lineNames.has(clean(v.service.line_name).toUpperCase()))||!ids.length&&(!lineNames.size||lineNames.has(clean(v.service?.line_name).toUpperCase())))].filter(eligible).map(v=>[String(v.journey_id),v])).values()]
  .sort((a,b)=>Number(nextStop(b)===code)-Number(nextStop(a)===code)||distance(a)-distance(b));
 // Prioritize vehicles actually approaching the stop; avoid the old 16-vehicle cap.
 async function checkVehicles(list){
  const chosen=list.filter(v=>!checked.has(String(v.journey_id)));
  chosen.forEach(v=>checked.add(String(v.journey_id)));
  const results=await batch(chosen,async v=>{
   const detail=await json('/api/vehiclejourneys/'+encodeURIComponent(v.journey_id)+'/details/');
   return matchJourney(detail,v,code,now,date).map(r=>({...r,tripId:String(detail.trip_id||detail.trip?.id||'')}));
  });
  for(const r of results){if(r.status==='fulfilled')rows.push(...r.value);else partial=true;}
 }
 await checkVehicles(candidates.slice(0,20));
 if(!rows.some(r=>!r.passed))await checkVehicles(candidates.slice(20,44));
 if(candidates.length>checked.size)partial=true;
 // Scheduled-only rows are a fallback, never masquerade as tracked buses or inferred lateness.
 if(!rows.some(r=>!r.passed)&&services.length){
  try{const schedule=await scheduledFallback(code,services,now,date);partial=partial||schedule.partial;rows.push(...schedule.rows.filter(s=>!rows.some(r=>r.date===s.date&&r.tripId&&r.tripId===s.tripId&&r.scheduled===s.scheduled)));}catch(e){partial=true;}
 }
 const recent=rows.filter(r=>r.passed).sort((a,b)=>b.when-a.when).slice(0,1);
 const upcoming=rows.filter(r=>!r.passed).sort((a,b)=>a.when-b.when);
 if(!recent.length&&!upcoming.length){const error=Error(partial?'Some BusTimes data could not be checked.':'No verified live or scheduled departures found for this stop.');error.noVerifiedRows=true;throw error;}
 return {name,rows:[...recent,...upcoming],coords:[lon,lat],partial,source:'BusTimes'};
}
function field(id,value){
 const el=$(id);if(!el)return;el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
}
let selectedJourney=null,autoComment='',autoCategory=false,manualLateCategory=false;
function notify(el){el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
function showTimingMarker(delay,actual){
 const pair=$('csTimingPair');if(!pair)return;
 let badge=$('csLateToleranceMarker');
 if(!badge){badge=document.createElement('div');badge.id='csLateToleranceMarker';badge.setAttribute('role','status');badge.style.cssText='grid-column:1/-1;justify-self:start;border-radius:5px;padding:4px 8px;font-size:11px;font-weight:900;line-height:1.2';pair.appendChild(badge);}
 const late=Number.isFinite(delay)&&delay>0;
 badge.hidden=!late;badge.style.display=late?'block':'none';
 if(!late){badge.textContent='';return;}
 const severe=delay>5;
 badge.style.background=severe?'#b93440':'#f3c34f';badge.style.color=severe?'#fff':'#2b2100';
 badge.textContent=(severe?'RELIABILITY ISSUE · ':'')+'LATE RUNNING · '+(actual?'':'EST. ')+delay+' MIN';
}
function clearAutoReliability(){
 const type=$('csServiceReliability'),notes=$('csServiceReliabilityNotes');
 if(!type||!notes)return;
 const generated=autoComment,ownedCategory=autoCategory;
 // Clear ownership before firing events so a second update cannot restore it.
 autoComment='';autoCategory=false;
 if(generated&&notes.value.split('\n').includes(generated)){
  notes.value=notes.value.split('\n').filter(x=>x!==generated).join('\n');notify(notes);
 }
 // The generated note may already have been deleted by the inspector.
 // Do not leave an automatically selected Late Running category behind.
 if(ownedCategory&&type.value==='Late Running'){
  type.value='';notify(type);
 }
}
function formDate(){return clean($('csDate')?.value);}
function minutesOf(value){const m=/^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(value||'').trim());return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:NaN;}
function timeDifference(boarded,scheduled){
 let d=boarded-scheduled;
 // Nearest day, so a 23:58 service boarded at 00:05 is seven minutes late.
 if(d<-720)d+=1440;else if(d>720)d-=1440;
 return d;
}
function ensureTimingFields(){
 const time=$('csTimeOn'),section=$('checksheet');if(!time||!section)return false;
 let scheduled=$('csScheduledTime');
 if(!scheduled){
  scheduled=document.createElement('input');scheduled.id='csScheduledTime';scheduled.type='time';scheduled.className='field';scheduled.setAttribute('aria-label','Time Scheduled (optional)');
  const block=document.createElement('div');block.id='csScheduledTimeBlock';block.className='fieldBlock';block.hidden=true;
  const label=document.createElement('label');label.htmlFor=scheduled.id;label.textContent='Time Scheduled';
  block.append(label,scheduled);section.appendChild(block);
 }
 const boardedBlock=time.closest('.fieldBlock'),scheduledBlock=$('csScheduledTimeBlock');
 if(!boardedBlock||!scheduledBlock)return false;
 time.setAttribute('aria-label','Time Boarded');
 const label=boardedBlock.querySelector('label[for="csTimeOn"]');if(label)label.textContent='Time Boarded';
 if(!$('csTimingPair')){
  const pair=document.createElement('div');pair.id='csTimingPair';pair.className='full';
  pair.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start;min-width:0';
  boardedBlock.before(pair);scheduledBlock.hidden=false;boardedBlock.classList.remove('full');
  pair.append(scheduledBlock,boardedBlock);
 }
 return true;
}
function updateReliability(){
 const boarded=minutesOf($('csTimeOn')?.value),scheduled=minutesOf($('csScheduledTime')?.value);
 const actual=Number.isFinite(boarded)&&Number.isFinite(scheduled);
 const validEstimate=selectedJourney&&(!formDate()||formDate()===selectedJourney.date)&&selectedJourney.scheduled===clean($('csScheduledTime')?.value);
 const delay=actual?timeDifference(boarded,scheduled):validEstimate?selectedJourney.delay:null;
 // The yellow/red timing marker is independent of the issue form.
 showTimingMarker(delay,actual);
 const type=$('csServiceReliability'),notes=$('csServiceReliabilityNotes');
 if(!type||!notes)return;
 // Recover a generated note from a restored draft, without deleting free text.
 if(!autoComment&&type.value==='Late Running'&&!manualLateCategory){
  const existing=notes.value.split('\n').find(x=>/^Service late by \d+ minutes?( \(estimated\))?$/.test(x));
  if(existing){autoComment=existing;autoCategory=true;}
 }
 if(!Number.isFinite(delay)||delay<=5){clearAutoReliability();if(Number.isFinite(delay)&&delay<=5&&type.value==='Late Running'&&!manualLateCategory&&!notes.value.trim()){type.value='';notify(type);}return;}
 if(type.value&&type.value!=='Late Running'){clearAutoReliability();return;}
 if(!type.value){type.value='Late Running';autoCategory=true;manualLateCategory=false;notify(type);}
 const comment='Service late by '+delay+' minute'+(delay===1?'':'s')+(actual?'':' (estimated)');
 const lines=notes.value?notes.value.split('\n'):[];
 const index=autoComment?lines.indexOf(autoComment):-1;
 if(index>=0)lines[index]=comment;else if(!lines.includes(comment))lines.push(comment);
 const next=lines.join('\n');autoComment=comment;
 if(notes.value!==next){notes.value=next;notify(notes);}
}
function clearTiming(){
 selectedJourney=null;const scheduled=$('csScheduledTime');if(scheduled)scheduled.value='';
 clearAutoReliability();manualLateCategory=false;showTimingMarker(null,false);
}
function selectJourney(row){
 ensureTimingFields();
 selectedJourney={date:row.date,scheduled:row.scheduled,delay:Number.isFinite(row.delay)?row.delay:null,service:clean(row.service).toUpperCase(),boarding:clean($('csBoarding')?.value).toLowerCase(),destination:clean(row.destination).toLowerCase()};
 const scheduled=$('csScheduledTime');if(scheduled){scheduled.value=row.scheduled;notify(scheduled);}
 const picked=selectedJourney;
 updateReliability();
 for(const ms of [100,400,1000])setTimeout(()=>{if(selectedJourney===picked&&(!$('csServiceReliability')?.value||!$('csServiceReliabilityNotes')?.value))updateReliability();},ms);
}
function apply(row,name,code,coords){
 clearTiming();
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

const transferKey='inspectorHubLiveBusAutofillV1';
function validateTransfer(p,now=Date.now()){
 if(!p||p.version!==1||!Number.isFinite(p.created)||p.created>now+5000||now-p.created>600000||!routeOK(clean(p.service))||!clean(p.destination)||clean(p.destination).length>240||!clean(p.stopName)||clean(p.stopName).length>240||!codeToken(p.stopCode)||!Number.isFinite(minutesOf(p.scheduled))||!/^\d{4}-\d{2}-\d{2}$/.test(p.date||''))return null;
 return {service:clean(p.service),destination:clean(p.destination)==='Destination not listed'?'':clean(p.destination),fleet:/^\d{3,6}$/.test(clean(p.fleet))?clean(p.fleet):'',scheduled:p.scheduled,date:p.date,delay:Number.isFinite(p.delay)&&now-p.created<120000?p.delay:null,name:clean(p.stopName),code:codeToken(p.stopCode),coords:Array.isArray(p.coords)&&p.coords.length===2&&p.coords.every(Number.isFinite)&&Math.abs(p.coords[0])<=180&&Math.abs(p.coords[1])<=90?p.coords:null,inspector:clean(p.inspector)};
}
function pendingTransfer(){try{return validateTransfer(JSON.parse(sessionStorage.getItem(transferKey)||'null'));}catch(e){return null;}}
function dismissTransfer(){try{sessionStorage.removeItem(transferKey);}catch(e){}$('csBoardTransferNotice')?.remove();}
function transferNotice(message,retry){let box=$('csBoardTransferNotice');if(!box){box=document.createElement('div');box.id='csBoardTransferNotice';box.style.cssText='padding:10px;margin:8px 0;border:1px solid #e8aa3d;border-radius:9px;color:#fff;background:#17324b;font-size:13px';$('toggleCheckEntryBtn')?.insertAdjacentElement('afterend',box);}box.replaceChildren(document.createTextNode(message));if(retry){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Apply selected bus';b.onclick=()=>consumeTransfer();box.appendChild(b);}const cancel=document.createElement('button');cancel.type='button';cancel.className='btn';cancel.textContent='Dismiss';cancel.onclick=dismissTransfer;box.appendChild(cancel);}
function hasInspectionDraft(){const ids=['csDriver','csServiceSearch','csService','csFleet','csBoarding','csDestination','csTimeOn','csScheduledTime','csDriverReason','csNSANotes','csVehicleIssueNotes','csServiceReliability','csServiceReliabilityNotes','csNatureOffence','csPassengers'];return ids.some(id=>clean($(id)?.value))||($('csDriverReport')?.value&&!/^No Driver Report$/i.test($('csDriverReport').value))||($('csVehicleIssue')?.value&&!/^No Vehicle Issues$/i.test($('csVehicleIssue').value))||($('csNSA')?.value==='No');}
let transferApplying=false,transferBlocked=false;
function consumeTransfer(){
 const p=pendingTransfer();if(!p||transferApplying)return false;
 const inspector=typeof getInspector==='function'?getInspector():'';
 if(!inspector||!$('loginPage')?.classList.contains('hidden')||!$('toggleCheckEntryBtn')?.dataset.entryControlsReady||!$('checkTypeChooser')||!$('csServiceReliability')||!$('csScheduledTime')||!$('csServiceSearch')||!$('csDestinationChoice'))return false;
 if(p.inspector&&p.inspector!==inspector){dismissTransfer();return true;}
 transferApplying=true;
 try{
  if(typeof openSection==='function')openSection('checksheet');else document.querySelector('[data-open="checksheet"]')?.click();
  document.querySelector('[data-check-type="inspection"]')?.click();
  const toggle=$('toggleCheckEntryBtn');if(toggle?.getAttribute('aria-expanded')==='false')toggle.click();
  if(hasInspectionDraft()){transferBlocked=true;transferNotice('An unfinished inspection is already open. Save or clear it first, then tap Apply selected bus. Your existing draft has not been changed.',true);return true;}
  // Reuse the existing auto-fill logic; never write the boarding time or submit.
  field('csDate',currentDateTime().date);
  apply(p,p.name,p.code,p.coords);selectJourney(p);
  dismissTransfer();transferBlocked=false;
  transferNotice('Bus details added from Live Bus Stop Display. Check the details and enter the actual boarding time and driver before submitting.',false);
  return true;
 }finally{transferApplying=false;}
}
function startTransferListener(){
 if(!pendingTransfer())return;
 let ticks=0;const timer=setInterval(()=>{if(transferBlocked||!pendingTransfer()||consumeTransfer()||++ticks>=180)clearInterval(timer);},500);
 document.addEventListener('inspector-hub-login-change',()=>setTimeout(()=>{if(!transferBlocked)consumeTransfer();},1800));
}

function init(){
 const box=$('csNextBusTools');
 if(!box||!$('csNextBusBtn'))return false;
 if(box.dataset.bound==='1')return true;
 const mounted=ensureTimingFields();
 if(!mounted){const section=$('checksheet');if(section){const observer=new MutationObserver(()=>{if(ensureTimingFields())observer.disconnect();});observer.observe(section,{childList:true,subtree:true});}}
 window.inspectorUpdateScheduledTiming=updateReliability;
 window.inspectorClearScheduledTiming=clearTiming;
 window.inspectorAcceptRouteHubTransfer=function(payload){
  const p=validateTransfer(payload),who=typeof getInspector==='function'?getInspector():'';
  if(!p||!who||p.inspector&&p.inspector!==who||!$('loginPage')?.classList.contains('hidden')||!$('toggleCheckEntryBtn')?.dataset.entryControlsReady||!$('checkTypeChooser')||!$('csServiceReliability')||!$('csScheduledTime')||!$('csServiceSearch')||!$('csDestinationChoice'))return false;
  try{sessionStorage.setItem(transferKey,JSON.stringify(payload));transferBlocked=false;return consumeTransfer();}catch(e){return false;}
 };
 updateReliability();
 function handleTiming(e){
  const id=e.target.id;
  if(id==='csServiceReliability'&&e.isTrusted){manualLateCategory=e.target.value==='Late Running';autoCategory=false;return;}
  if(id==='csScheduledTime'||id==='csTimeOn'){
   if(id==='csScheduledTime'&&e.isTrusted)selectedJourney=null;
   updateReliability();return;
  }
  if(!selectedJourney||!e.isTrusted)return;
  if((id==='csServiceSearch'&&clean(e.target.value).toUpperCase()!==selectedJourney.service)||
     (id==='csBoarding'&&clean(e.target.value).toLowerCase()!==selectedJourney.boarding)||
     (id==='csDate'&&formDate()&&formDate()!==selectedJourney.date)||
     (id==='csDestinationManual'&&clean(e.target.value).toLowerCase()!==selectedJourney.destination)||
     (id==='csDestinationChoice'&&e.target.value!=='__manual__'&&clean(e.target.value).toLowerCase()!==selectedJourney.destination))clearTiming();
 }
 document.addEventListener('input',handleTiming,true);
 document.addEventListener('change',handleTiming,true);
 document.addEventListener('focusout',e=>{if(['csTimeOn','csScheduledTime'].includes(e.target.id))updateReliability();});
 box.dataset.bound='1';
 startTransferListener();
 const version=$('csNextBusBuild');if(version)version.textContent='Bus tools v29';
 const style=document.createElement('style');style.id='csNextBusCss';
 style.textContent='#csNextBusTools{padding:7px 0 3px;display:grid;gap:5px}#csNextBusTools button{width:100%;min-height:42px;border-radius:9px;border:1px solid #416783;background:#17324b;color:white;font-weight:800;padding:8px;cursor:pointer}#csNextBusTools #csNextBusBtn{background:#eea83e;color:#07131e;border-color:#eea83e}#csNextBusTools button:disabled{opacity:.6}#csNextBusStatus{font-size:12px;color:#c5d2dc;line-height:1.35}#csNextBusChoices{display:grid;gap:5px}#csNextBusTools input,#csNextBusTools textarea{width:100%;box-sizing:border-box;background:#0a1b2a;border:1px solid #416783;border-radius:8px;padding:8px;color:white;margin:5px 0;font:inherit}#checksheet #csLiveMap[open]{max-height:68vh;max-height:68dvh;overflow:auto}';
 style.textContent+='#csNextBusTools .csDepartureHeader{padding:8px 2px}#csNextBusTools .csDepartureHeader strong{font-size:16px;display:block}#csNextBusTools .csDepartureMeta{font-size:12px;color:#c5d2dc;line-height:1.4;margin:4px 0}#csNextBusTools .csDepartureActions{display:flex;gap:6px}#csNextBusTools .csDepartureActions button{flex:1;min-width:0;font-size:12px}#csNextBusTools .csDepartureScroll{max-height:52vh;overflow:auto;border:1px solid #416783;border-radius:9px}#csNextBusTools .csDepartureTable{width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px}#csNextBusTools .csDepartureTable th{position:sticky;top:0;z-index:1;background:#17324b;color:#c5d2dc;font-size:10px;text-align:left;padding:8px 4px}#csNextBusTools .csDepartureTable th:first-child{width:16%}#csNextBusTools .csDepartureTable th:nth-child(2){width:40%}#csNextBusTools .csDepartureTable th:nth-child(3),#csNextBusTools .csDepartureTable th:nth-child(4){width:22%}#csNextBusTools .csDepartureTable td{padding:8px 4px;border-bottom:1px solid #31536d;vertical-align:middle;overflow-wrap:anywhere;color:#fff}#csNextBusTools .csDepartureTable tr{cursor:pointer}#csNextBusTools .csDepartureTable td small{display:block;color:#c5d2dc;font-size:11px;margin-top:3px}#csNextBusTools .csDepartureTable td:last-child{color:#a6d0ff;font-weight:700}#csNextBusTools .csDeparturePick{padding:6px 2px;min-height:38px;color:#eea83e;background:transparent;border:0;font-size:16px}#csNextBusTools .csDepartureSelected td{background:#235442}#csNextBusTools .csDepartureSelected td:first-child{box-shadow:inset 4px 0 #7bd9a4}';
 style.textContent+='#csNextBusTools{margin:6px 0 8px!important;padding:0!important;border:0!important;background:transparent!important;gap:4px!important}#csNextBusTools #csNextBusBtn{min-height:44px!important;font-size:13px!important;padding:6px 10px!important;margin:0!important;line-height:1.15}#csNextBusStatus[hidden],#csNextBusChoices:empty{display:none!important}#csNextBusTools .csCompactStop{min-height:38px;font-size:13px;text-align:left;padding:6px 9px;line-height:1.25}#csNextBusChoices{gap:4px}#checksheet:has(#toggleCheckEntryBtn[aria-expanded="false"]) .csStopSearchWrap{display:none!important}';
 style.textContent+='#csNextBusTools .csDepartureTable th:first-child{width:19%}#csNextBusTools .csDepartureTable th:nth-child(2){width:55%}#csNextBusTools .csDepartureTable th:nth-child(3){width:26%}#csNextBusTools .csDepartureTable tr{cursor:default}#csNextBusTools .csDepartureService{font-size:17px;color:#eea83e;display:block;text-align:center}#csNextBusTools .csDepartureTable td{border-bottom:0}#csNextBusTools .csBusActionRow td{padding:0 6px 7px;border-bottom:1px solid #31536d}#csNextBusTools .csBusRowActions{display:grid;grid-template-columns:1fr 1fr;gap:6px}#csNextBusTools .csBusRowActions button{min-height:44px;font-size:12px;padding:5px 4px;line-height:1.2}#csNextBusTools .csBusFill{background:#eea83e;color:#07131e;border-color:#eea83e}#csNextBusTools .csBusFill[aria-pressed="true"]{background:#235442;color:white;border-color:#7bd9a4}#csNextBusTools .csBusActionRow.csDepartureSelected td{box-shadow:none}';
 style.textContent+='#csNextBusTools .csDepartureTable td .csBusLate{color:#ffc76d;font-weight:800;font-size:11px;line-height:1.3;overflow-wrap:normal}';
 if(!$('csNextBusCss'))document.head.appendChild(style);
 const status=t=>{const el=$('csNextBusStatus');el.textContent=t;el.hidden=!t;};
 const choices=$('csNextBusChoices');
 status('');
 let busy=false,revision=0;
 const main=$('csNextBusBtn');
 function expanded(on){main.setAttribute('aria-expanded',String(on));main.textContent=on?'Hide nearby buses':'Nearby buses / Auto-fill';}
 function reset(){revision++;choices.replaceChildren();status('');expanded(false);}
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='csCompactStop';b.textContent=label;b.onclick=fn;choices.appendChild(b);}
 function use(row,name,code,coords){
  if(!name){status('Stop name unavailable.');return false;}
  if(!document.getElementById('checksheet')?.classList.contains('active')||box.classList.contains('inspectionModeHidden')){status('Open Inspection before applying a bus.');return false;}
  apply(row,name,code,coords);
  const toggle=$('toggleCheckEntryBtn');if(toggle?.getAttribute('aria-expanded')==='false')toggle.click();
  if(row.scheduled)selectJourney(row);
  status('Added '+row.service+(row.fleet?' · '+row.fleet:' · Enter fleet manually'));return true;
 }
 function openBusTimes(url,title){
  const map=$('csLiveMap'),body=map?.querySelector('.csMapBody');
  if(!map||!body){window.open(url,'_blank','noopener,noreferrer');return;}
  let frame=body.querySelector('iframe');
  if(!frame){frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');frame.setAttribute('allow','geolocation');body.prepend(frame);}
  frame.title=title;frame.src=url;const fallback=body.querySelector('.csMapFallback');if(fallback)fallback.href=url;
  map.open=true;requestAnimationFrame(()=>map.scrollIntoView({block:'start',behavior:'auto'}));
 }
 function openStop(code){openBusTimes('https://bustimes.org/stops/'+encodeURIComponent(code),'BusTimes stop departures');}
 function trackBus(row){
  if(!/^\d+$/.test(row.journeyId)){status('Tracking unavailable for this bus.');return;}
  openBusTimes('https://bustimes.org/map#journey='+encodeURIComponent(row.journeyId),'BusTimes live journey — '+(row.fleet||row.service));
 }
 function renderBoard(data,code){
  choices.replaceChildren();
  const header=document.createElement('div');header.className='csDepartureHeader';
  const title=document.createElement('strong');title.textContent=data.name;header.appendChild(title);
  const meta=document.createElement('div');meta.className='csDepartureMeta';meta.textContent=(data.rows.some(r=>r.scheduledOnly)?'Live buses / scheduled fallback':'Tracked buses')+(data.updated?' · '+data.updated:'')+(data.partial?' · some departures may be missing':'');header.appendChild(meta);
  choices.appendChild(header);
  const actions=document.createElement('div');actions.className='csDepartureActions';choices.appendChild(actions);
  if(code){
   const refresh=document.createElement('button');refresh.type='button';refresh.textContent='↻ Refresh live buses';refresh.onclick=()=>chooseStops(true);actions.appendChild(refresh);
   const link=document.createElement('button');link.type='button';link.textContent='View BusTimes stop';link.onclick=()=>openStop(code);actions.appendChild(link);
  }
  const scroll=document.createElement('div');scroll.className='csDepartureScroll';
  const table=document.createElement('table');table.className='csDepartureTable';
  table.innerHTML='<thead><tr><th scope="col">Service</th><th scope="col">Destination / Fleet</th><th scope="col">Scheduled / Expected</th></tr></thead>';
  const tbody=document.createElement('tbody');table.appendChild(tbody);
  for(const row of data.rows){
   if(row.passed||row===data.rows.find(r=>!r.passed)&&data.rows.some(r=>r.passed)){const section=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=3;cell.textContent=row.passed?'Already passed — last tracked bus':'Upcoming buses';cell.style.cssText='font-weight:bold;color:#fff;background:#385166;padding:8px';section.appendChild(cell);tbody.appendChild(section);}
   const tr=document.createElement('tr');const service=document.createElement('td');
   const badge=document.createElement('strong');badge.className='csDepartureService';badge.textContent=row.service;
   service.appendChild(badge);tr.appendChild(service);
   const destination=document.createElement('td');const name=document.createElement('strong');name.textContent=row.destination;destination.appendChild(name);
   const fleet=document.createElement('small');fleet.textContent=row.fleet?'Fleet '+row.fleet:'Fleet not listed';destination.appendChild(fleet);tr.appendChild(destination);
   const time=document.createElement('td');time.textContent=row.scheduled||'—';
   const eta=document.createElement('small');eta.textContent=row.passed?(row.passedAt?'Passed '+row.passedAt:'Recently passed · estimated'):row.expected?'Est. '+row.expected:'Est. —';time.appendChild(eta);
   if(row.lateLabel){const late=document.createElement('small');late.className='csBusLate';late.style.color=row.delay===null?'#c5d2dc':row.delay>0?'#ff8585':row.delay<0?'#ffc76d':'#7bd9a4';late.textContent=row.lateLabel;time.appendChild(late);}tr.appendChild(time);
   const actionRow=document.createElement('tr');actionRow.className='csBusActionRow';
   const actionCell=document.createElement('td');actionCell.colSpan=3;
   const buttons=document.createElement('div');buttons.className='csBusRowActions';
   const fill=document.createElement('button');fill.type='button';fill.className='csBusFill';fill.textContent='Auto-fill sheet';fill.setAttribute('aria-pressed','false');
   fill.setAttribute('aria-label','Auto-fill service '+row.service+' to '+row.destination+' fleet '+(row.fleet||'not listed'));
   fill.onclick=()=>{if(!use(row,data.name,code,data.coords))return;tbody.querySelectorAll('tr').forEach(x=>x.classList.remove('csDepartureSelected'));tbody.querySelectorAll('.csBusFill').forEach(x=>x.setAttribute('aria-pressed','false'));tr.classList.add('csDepartureSelected');actionRow.classList.add('csDepartureSelected');fill.setAttribute('aria-pressed','true');};
   const track=document.createElement('button');track.type='button';track.className='csBusTrack';track.textContent='Track bus ↗';track.disabled=!/^\d+$/.test(row.journeyId);track.setAttribute('aria-label','Track service '+row.service+' fleet '+(row.fleet||'not listed')+' on BusTimes map');track.onclick=()=>trackBus(row);
   buttons.append(fill,track);actionCell.appendChild(buttons);actionRow.appendChild(actionCell);tbody.append(tr,actionRow);
  }
  scroll.appendChild(table);choices.appendChild(scroll);
 }
 async function show(code,name){
  if(busy)return;busy=true;const token=++revision;choices.replaceChildren();$('csNextBusBtn').disabled=true;
  status('Loading buses…');
  try{
   const data=await lookup(code);if(token!==revision)return;
   const stopName=data.name||name;
   if(!stopName)throw Error('Stop name unavailable.');
   status('');
   renderBoard({...data,name:stopName,updated:currentDateTime().time},code);
  }catch(e){if(token!==revision)return;status(e.noVerifiedRows?e.message+' BusTimes stop may still show assigned departures.':'Unable to load BusTimes live data.');button('Retry',()=>chooseStops(true));button('View BusTimes stop',()=>openStop(code));}
  finally{busy=false;$('csNextBusBtn').disabled=false;}
 }
 function selected(){
  const boarding=$('csBoarding'),value=boarding?.value||'',code=stopCode(value)||(value&&value===boarding?.dataset.nextBusStopName?codeToken(boarding.dataset.stopCode):'');
  return code?{code,name:clean(value.replace(/\s*\([^)]*\)\s*$/,''))}:null;
 }
 async function chooseStops(force=false){
  if(busy)return;
  expanded(true);
  const s=selected();
  busy=true;const token=++revision;$('csNextBusBtn').disabled=true;choices.replaceChildren();status('Finding stops…');
  try{
   let stops=[],liveError=null;
   try{stops=await nearby(force);}catch(e){liveError=e;}
   if(token!==revision)return;
   let found=(stops||[]).filter(s=>codeToken(s.code)).slice(0,8);
   // No usable online identifiers is also a failure: try the official local Scottish stop list.
   if(!found.length&&typeof window.inspectorFindNearbyStops==='function'){
    try{stops=await window.inspectorFindNearbyStops(force);found=(stops||[]).filter(s=>codeToken(s.code)).slice(0,8);}catch(e){if(!liveError)liveError=e;}
   }
   if(token!==revision)return;
   if(s&&!found.some(x=>codeToken(x.code)===s.code))found.unshift({...s,dist:null});
   if(!found.length&&liveError)throw liveError;
   if(!found.length)throw Error('No nearby stops with a code');
   status('Choose a stop');
   for(const s of found)button(s.name+(s.dist!=null?' · '+s.dist+' m':''),()=>show(codeToken(s.code),s.name));
  }catch(e){if(token!==revision)return;status('Stop lookup: '+(e.name==='AbortError'?'BusTimes request timed out':e.message||'Connection failed'));button('Retry GPS stop search',()=>chooseStops(true));button('Enter BusTimes stop code',()=>{const code=stopCode(prompt('Enter the ATCO stop code or BusTimes stop URL')||'');if(code)show(code,code);});if(s)button(s.name,()=>show(s.code,s.name));}
  finally{busy=false;$('csNextBusBtn').disabled=false;}
 }
 main.onclick=()=>{if(busy)return;if(main.getAttribute('aria-expanded')==='true'){reset();return;}chooseStops();};
 document.addEventListener('click',e=>{
  if(e.target.closest('#clearCheckFormBtn'))clearTiming();
  if(e.target.closest('#clearCheckFormBtn,#saveCheckSheetBtn,[data-open="home"],[data-check-type]'))reset();
 });
 return true;
}
if(!init()){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else {let n=0;const timer=setInterval(()=>{if(init()||++n>120)clearInterval(timer);},250);}}
})();