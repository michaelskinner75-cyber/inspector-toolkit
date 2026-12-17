(function(){
'use strict';

const $=id=>document.getElementById(id);
const sources=['Inspections','Timing Checks','Early Running'];
const leafletUrl='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet';
let map,markers,leafletRequest,catalogueRequest,loading=false;

function allowed(){
 return typeof michaelSessionActive==='function'&&michaelSessionActive()&&$('loginPage')?.classList.contains('hidden');
}

function loadLeaflet(){
 if(leafletRequest)return leafletRequest;
 const css=document.createElement('link');
 css.rel='stylesheet';
 css.href=leafletUrl+'.css';
 css.integrity='sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
 css.crossOrigin='anonymous';
 const script=document.createElement('script');
 script.src=leafletUrl+'.js';
 script.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
 script.crossOrigin='anonymous';
 leafletRequest=Promise.all([css,script].map(asset=>new Promise((resolve,reject)=>{
  asset.onload=resolve;
  asset.onerror=reject;
  document.head.append(asset);
 }))).catch(error=>{
  css.remove();
  script.remove();
  leafletRequest=null;
  throw error;
 });
 return leafletRequest;
}

function nameKey(value){
 return String(value??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

function loadCatalogue(){
 if(catalogueRequest)return catalogueRequest;
 catalogueRequest=Promise.allSettled([
  fetch('scotland-bus-stops.json').then(response=>{
   if(!response.ok)throw new Error('Stop catalogue unavailable');
   return response.json();
  }).then(data=>data.stops),
  Promise.resolve().then(()=>window.inspectorWestBusStops())
 ]).then(results=>{
  const codes=new Map(),names=new Map();
  for(const result of results){
   for(const [lat,lon,code,name,locality,indicator] of result.value||[]){
    if(!code||!Number.isFinite(lat)||!Number.isFinite(lon))continue;
    const point=[lat,lon];
    codes.set(code.toUpperCase(),point);
    const keys=new Set([name,locality+' '+name,name+' '+locality,name+' '+indicator,
     locality+' '+name+' '+indicator,name+' '+locality+' '+indicator].map(nameKey));
    for(const key of keys){
     if(!key)continue;
     if(!names.has(key))names.set(key,new Map());
     names.get(key).set(code,point);
    }
   }
  }
  const incomplete=results.some(result=>result.status==='rejected');
  if(incomplete)catalogueRequest=null;
  return {codes,names,incomplete};
 });
 return catalogueRequest;
}

function pointFor(location,{codes,names}){
 const coords=location.match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/);
 if(coords){
  const lat=Number(coords[1]),lon=Number(coords[2]);
  return Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat!==0||lon!==0)?[lat,lon]:null;
 }
 const code=location.match(/\(([a-z0-9]+)\)$/i)?.[1]||location;
 const coded=codes.get(code.toUpperCase());
 if(coded)return coded;
 // A recorded stop code that is missing from the catalogue must not resolve to a different stop.
 if(/^\d{3}[a-z0-9]{4,}$/i.test(code))return null;
 const candidates=names.get(nameKey(location));
 if(!candidates)return null;
 const points=[...candidates.values()];
 return points.every(([lat,lon])=>lat===points[0][0]&&lon===points[0][1])?points[0]:null;
}

function popup(records){
 const root=document.createElement('div');
 const title=document.createElement('strong');
 title.textContent=records[0].location;
 root.append(title);
 const list=document.createElement('ul');
 list.className='checksMapPopupList';
 for(const record of records){
  const item=document.createElement('li');
  item.textContent=[record.date.split('-').reverse().join('/'),record.time,record.label,
   record.service&&'Service '+record.service,record.inspector].filter(Boolean).join(' · ');
  list.append(item);
 }
 root.append(list);
 return root;
}

function draw(catalogue,refreshFailed){
 const L=window.L;
 const range=$('checksMapRange').value;
 const today=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'})
  .format(new Date()).split('/').reverse().join('-');
 const start=new Date(today);
 if(range!=='all')start.setUTCDate(start.getUTCDate()-Number(range)+1);
 const dateKey=start.toISOString().slice(0,10);
 const groups=new Map();
 let mapped=0,unmapped=0;
 const records=window.inspectorCheckMapRecords().sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time));
 for(const record of records){
  if(range!=='all'&&record.date<dateKey)continue;
  const inspection=record.kind==='inspection';
  const location=String(record.raw[inspection?8:3]??'').trim();
  const point=pointFor(location,catalogue);
  if(!point){unmapped++;continue;}
  const key=point.join(',');
  if(!groups.has(key))groups.set(key,{point,records:[]});
  groups.get(key).records.push({...record,location,service:record.raw[inspection?5:4]});
  mapped++;
 }
 if(!map){
  map=L.map($('checksMapCanvas'),{scrollWheelZoom:false});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
   maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  markers=L.layerGroup().addTo(map);
 }
 markers.clearLayers();
 for(const {point,records} of groups.values()){
  const title=records[0].location+' ('+records.length+(records.length===1?' check)':' checks)');
  L.marker(point,{title,alt:title}).bindPopup(()=>popup(records),{maxHeight:210}).addTo(markers);
 }
 map.invalidateSize();
 if(groups.size)map.fitBounds([...groups.values()].map(group=>group.point),{padding:[30,30],maxZoom:16});
 else map.setView([56.22,-3.25],9);
 $('checksMapStatus').textContent=[
  mapped+' mapped · '+unmapped+' without a matched location.',
  refreshFailed?'Some shared checks could not be refreshed.':'',
  catalogue.incomplete?'Some stop data is unavailable.':''
 ].filter(Boolean).join(' ');
}

async function render(refresh=false){
 if(!allowed()||loading)return;
 loading=true;
 const status=$('checksMapStatus'),button=$('checksMapRefresh');
 button.disabled=true;
 status.textContent=refresh?'Refreshing shared checks…':'Loading check locations…';
 try{
  const updates=refresh?Promise.allSettled(sources.map(sheet=>fetchCloudSheet(sheet,15000))):[];
  const [,catalogue,results]=await Promise.all([loadLeaflet(),loadCatalogue(),updates]);
  if(allowed()&&$('checksMap')?.classList.contains('active')){
   draw(catalogue,results.some(result=>result.status==='rejected'));
  }
 }catch(error){
  if(allowed())status.textContent='Unable to load the map. Tap Refresh to try again.';
 }finally{
  loading=false;
  button.disabled=false;
 }
}

function createSection(){
 const page=document.createElement('section');
 page.id='checksMap';
 page.className='section';
 page.innerHTML=`
  <button class="backBtn" data-open="otherLinksTools">← Back</button>
  <h2>Checks Map</h2>
  <div class="checksMapControls">
   <label>Date range <select class="field" id="checksMapRange">
    <option value="1">Today</option>
    <option value="7">Last 7 days</option>
    <option value="30" selected>Last 30 days</option>
    <option value="all">All dates</option>
   </select></label>
   <button id="checksMapRefresh" class="backBtn">Refresh</button>
  </div>
  <p id="checksMapStatus" role="status"></p>
  <div id="checksMapCanvas" aria-label="Map of completed inspection and timing checks"></div>
  <p class="small">Stop data from NaPTAN, licensed under the Open Government Licence v3.0.</p>`;
 document.querySelector('.machine').append(page);
 $('checksMapRefresh').addEventListener('click',()=>render(true));
 $('checksMapRange').addEventListener('change',()=>render());
 if(!$('checksMapStyle')){
  const style=document.createElement('style');
  style.id='checksMapStyle';
  style.textContent='.checksMapControls{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.checksMapControls .field{width:auto;margin-left:5px}#checksMapCanvas{height:clamp(280px,54vh,650px);border-radius:10px;background:#dce5eb;isolation:isolate}.checksMapPopupList{padding-left:18px;margin:6px 0}.checksMapPopupList li+li{margin-top:5px}';
  document.head.append(style);
 }
}

function syncTool(){
 const button=$('checksMapTool'),page=$('checksMap');
 if(!allowed()){
  button?.remove();
  if(page?.classList.contains('active'))openSection('home');
  map?.remove();
  map=null;
  markers=null;
  page?.remove();
  return;
 }
 const nav=$('otherToolsNav');
 if(!nav||button)return;
 const tool=document.createElement('button');
 tool.id='checksMapTool';
 tool.innerHTML='<span class="navIcon" aria-hidden="true">📍</span><span>Checks Map</span>';
 tool.addEventListener('click',()=>{
  if(!allowed())return;
  if(!$('checksMap'))createSection();
  openSection('checksMap');
  render(true);
 });
 nav.append(tool);
}


function routeHubCheckBounds(range,custom,today){
 range=String(range);
 if(!['1','7','30','90','all','custom'].includes(range))throw Error('Invalid range');
 if(range==='all')return {min:null,max:today};
 if(range==='custom'){
  const valid=key=>{if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return false;const d=new Date(key+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===key;};
  if(!valid(custom?.from)||!valid(custom?.to)||custom.from>custom.to||custom.to>today)throw Error('Invalid custom date range');
  return {min:custom.from,max:custom.to};
 }
 const start=new Date(today+'T12:00:00Z');start.setUTCDate(start.getUTCDate()-Number(range)+1);
 return {min:start.toISOString().slice(0,10),max:today};
}
window.inspectorRouteHubChecks=async function(range='30',center=null,radius=3000,custom=null){
 if(!allowed())throw Error('Checks map is restricted to Michael.');
 const today=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).split('/').reverse().join('-');
 const {min,max}=routeHubCheckBounds(range,custom,today);
 const catalogue=await loadCatalogue();if(!allowed())throw Error('Session expired');
 const groups=new Map();let unmapped=0;
 for(const record of window.inspectorCheckMapRecords()){
  if(record.date>max||min&&record.date<min)continue;
  const inspection=record.kind==='inspection',location=String(record.raw[inspection?8:3]??'').trim(),point=pointFor(location,catalogue);
  if(!point){unmapped++;continue;}
  const p=[point[1],point[0]];
  if(center&&Math.hypot((p[0]-center[0])*111320*Math.cos(center[1]*Math.PI/180),(p[1]-center[1])*111320)>radius)continue;
  const key=p.join(','),g=groups.get(key)||{p,location,count:0,latest:'',service:''};g.count++;
  if(record.date>=g.latest){g.latest=record.date;g.service=String(record.raw[inspection?5:4]??'');}
  groups.set(key,g);
 }
 return {points:[...groups.values()].slice(0,500),unmapped,incomplete:catalogue.incomplete||groups.size>500};
};
window.syncChecksMapTool=syncTool;
document.addEventListener('inspector-hub-login-change',syncTool);
const login=$('loginPage');
if(login)new MutationObserver(syncTool).observe(login,{attributes:true,attributeFilter:['class']});
syncTool();
})();
