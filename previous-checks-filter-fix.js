(function(){
'use strict';
let activeFilter=localStorage.getItem('checkFilter')||'today';
let sortOrder=localStorage.getItem('previousChecksSortOrder')==='oldest'?'oldest':'newest';

function inspectionRows(){
 const source=(typeof cloud!=='undefined'&&cloud['Inspections'])||[];
 if(!source.length)return[];
 const first=(source[0]||[]).map(v=>String(v||'').trim().toLowerCase());
 const hasHeader=first.some(v=>['date','time','inspector','depot','driver','service','fleet'].includes(v));
 return source.slice(hasHeader?1:0).filter(r=>Array.isArray(r)&&r.some(v=>String(v||'').trim()));
}
// Shared Other Work records use [date, recordedAt, inspector, from, until, description].
// The first row may be a header; this is a read-only addition to Previous Checks.
function otherWorkRows(){
 const source=(typeof cloud!=='undefined'&&cloud&&cloud['Other Work'])||[];
 if(!Array.isArray(source))return[];
 return source.filter(r=>Array.isArray(r)&&r.length>=6&&String(r[0]||'').trim().toLowerCase()!=='date'&&r.some(v=>String(v??'').trim()));
}
function savedTiming(v){
 if(typeof v==='number'&&v>=0&&v<1){const n=Math.round(v*1440)%1440;return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
 const raw=String(v??'').trim();if(!raw)return '';
 const m=raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
 if(m&&+m[1]<24&&+m[2]<60)return m[1].padStart(2,'0')+':'+m[2];
 const f=typeof formatTimeValue==='function'?formatTimeValue(v):raw;
 return /^\d{2}:\d{2}$/.test(f)?f:'';
}
function checkTime(value){
 const m=String(value??'').trim().match(/^(\d{1,2}):(\d{2})/);
 return m&&Number(m[1])<24&&Number(m[2])<60?Number(m[1])*60+Number(m[2]):-1;
}
function validDate(v){
 if(v instanceof Date&&!isNaN(v)){const d=new Date(v);d.setHours(0,0,0,0);return d;}
 const s=String(v||'').trim();
 let m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/);
 if(m){
  const day=Number(m[1]),month=Number(m[2])-1,year=Number(m[3].length===2?'20'+m[3]:m[3]);
  const d=new Date(year,month,day);d.setHours(0,0,0,0);
  if(d.getFullYear()===year&&d.getMonth()===month&&d.getDate()===day)return d;
 }
 m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
 if(m){
  const year=Number(m[1]),month=Number(m[2])-1,day=Number(m[3]);
  const d=new Date(year,month,day);d.setHours(0,0,0,0);
  if(d.getFullYear()===year&&d.getMonth()===month&&d.getDate()===day)return d;
 }
 const d=new Date(s);
 if(!isNaN(d)){d.setHours(0,0,0,0);return d;}
 return null;
}
function mondayStart(date){
 const d=new Date(date);d.setHours(0,0,0,0);
 const day=d.getDay();d.setDate(d.getDate()-(day===0?6:day-1));
 return d;
}
function dateMatches(d,filter){
 if(!d)return filter==='all';
 const now=new Date();now.setHours(0,0,0,0);
 if(filter==='today')return d.getTime()===now.getTime();
 if(filter==='week'){
  const start=mondayStart(now),end=new Date(start);end.setDate(end.getDate()+7);
  return d>=start&&d<end;
 }
 if(filter==='month')return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth();
 return true;
}
function selectedFilter(){
 const q=(document.getElementById('checkSearch')?.value||'').trim();
 return q?'all':activeFilter;
}
function markButtons(){
 document.querySelectorAll('[data-check-filter]').forEach(b=>b.classList.toggle('active',b.dataset.checkFilter===activeFilter));
}
function safe(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
// Read the saved reliability field directly, independently of the NSA decorator.
function cardReliability(value,scheduled,actual){
 const issue=String(value??'').trim();
 const empty=!issue||/^(?:none|no (?:service\s*(?:\/\s*)?)?(?:reliability\s*(?:\/\s*)?)?issues?(?: to record| recorded)?(?:\s*\(optional\))?|n\s*\/\s*a|not applicable|[-–—])$/i.test(issue);
 const late=/^(?:late running\b|service late\b|late by\b)/i.test(issue);
 const other=!empty&&!late;
 function minutes(v){
  if(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<1)return Math.round(v*1440)%1440;
  const m=String(v??'').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:null;
 }
 const a=minutes(actual),s=minutes(scheduled);
 let delay=a!==null&&s!==null?((a-s+2160)%1440)-720:null;
 let estimated=false;
 if(delay===null&&late){
  const m=issue.match(/(?:late\s+by\s+|late running\s*[:—–-]?\s*|\b)(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b/i);
  if(m){delay=Number(m[1]);estimated=/\bestimated\b/i.test(issue);}
 }
 const tags=[];
 if(delay!==null&&delay>0){
  const severe=delay>5;
  tags.push({kind:severe?'red':'yellow',text:(severe?'RELIABILITY ISSUE · ':'')+'LATE RUNNING · '+(estimated?'EST. ':'')+delay+' MIN'});
 }else if(delay===null&&late){tags.push({kind:'yellow',text:'LATE RUNNING · TIME NOT RECORDED'});}
 if(other)tags.push({kind:'red',text:'RELIABILITY ISSUE'});
 return tags;
}
function splitCheckNotes(value){
 const vehicle=[],driver=[];
 String(value||'').split(/\r?\n/).forEach(part=>{
  let line=part.trim();
  if(!line||line==='-')return;
  if(/^Vehicle (?:issue|comments?)\s*:/i.test(line)){
   const boundary=line.match(/\s+(?=Driver\s+(?:failed|was|did|has|had|advised|informed|reported|confirmed|refused|apologised)\b)/i);
   if(boundary){const pos=boundary.index;vehicle.push(line.slice(0,pos).trim());line=line.slice(pos).trim();if(line)driver.push(line);}
   else vehicle.push(line);
  }else driver.push(line);
 });
 return{vehicle:vehicle.join('\n'),driver:driver.join('\n')};
}
function ensureSortControl(){
 const search=document.getElementById('checkSearch');
 if(!search||!search.parentElement)return;
 let select=document.getElementById('checkSortOrder');
 if(!select){
  const wrap=document.createElement('div');
  wrap.id='checkSortControls';
  wrap.innerHTML='<label for="checkSortOrder">ORDER OF CHECKS</label><select id="checkSortOrder" class="field"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>';
  search.insertAdjacentElement('afterend',wrap);
  select=wrap.querySelector('select');
  select.addEventListener('change',function(){
   sortOrder=this.value==='oldest'?'oldest':'newest';
   try{localStorage.setItem('previousChecksSortOrder',sortOrder);}catch(err){}
   renderFixedChecks();
  });
 }
 if(select.value!==sortOrder)select.value=sortOrder;
}
function renderFixedChecks(){
 const list=document.getElementById('checkList');
 if(!list)return;
 ensureSortControl();
 const q=(document.getElementById('checkSearch')?.value||'').trim().toLowerCase();
 const filter=selectedFilter();
 // Combine the two shared sheets for display only; do not alter source records.
 let entries=[
  ...inspectionRows().map(row=>({kind:'inspection',row})),
  ...otherWorkRows().map(row=>({kind:'other',row}))
 ].map((entry,index)=>({...entry,index})).filter(entry=>dateMatches(validDate(entry.row[0]),filter));
 if(q)entries=entries.filter(entry=>{
  const searchable=entry.kind==='other'?'Other Work '+entry.row.map(v=>String(v??'')).join(' '):entry.row.map(v=>String(v??'')).join(' ');
  return searchable.toLowerCase().includes(q);
 });
 entries.sort((a,b)=>{
  const ad=validDate(a.row[0]),bd=validDate(b.row[0]);
  const day=(ad?ad.getTime():0)-(bd?bd.getTime():0);
  const at=checkTime(a.kind==='other'?a.row[3]:(a.row[7]||a.row[1]));
  const bt=checkTime(b.kind==='other'?b.row[3]:(b.row[7]||b.row[1]));
  // Preserve the 24-hour time displayed on each card. Reverse this order on demand.
  const delta=day||at-bt||a.index-b.index;
  return sortOrder==='oldest'?delta:-delta;
 });
 const expanded=new Set(Array.from(list.querySelectorAll('.compactCheck[data-pcf-key]')).filter(card=>card.querySelector('.compactDetails.show')).map(card=>card.dataset.pcfKey));
 list.innerHTML=entries.map((entry,i)=>{
  const r=entry.row;
  const key=JSON.stringify([entry.kind,r[0],r[1],r[2],r[3],r[4],r[5],r[6],r[15],entry.index]);
  const isOpen=expanded.has(key),openClass=isOpen?' show':'',aria=isOpen?'true':'false';
  const date=typeof formatDateValue==='function'?formatDateValue(r[0]):r[0]||'-';
  if(entry.kind==='other'){
   const from=typeof formatTimeValue==='function'?formatTimeValue(r[3]):r[3]||'-';
   const until=typeof formatTimeValue==='function'?formatTimeValue(r[4]):r[4]||'-';
   const note=String(r[5]??'').trim(),snippet=note.length>95?note.slice(0,92)+'…':note;
   const details='<b>Other Work</b><br>Inspector: '+safe(r[2]||'-')+'<br>Date: '+safe(date)+'<br>Time From: '+safe(from)+'<br>Time Until: '+safe(until)+'<br>Description:<div class="pcfOtherDescription">'+safe(note||'-')+'</div>';
   return '<div class="compactCheck pcfOtherWork" data-pcf-key="'+safe(key)+'"><div class="compactTop" role="button" tabindex="0" aria-expanded="'+aria+'" aria-controls="pcf'+i+'" data-toggle="pcf'+i+'"><div class="compactMain">'+safe(date)+' '+safe(from)+'–'+safe(until)+' | OTHER WORK</div><div class="compactSub">'+safe(r[2]||'Inspector not recorded')+' • '+safe(snippet||'No description')+'</div></div><div class="compactDetails'+openClass+'" id="pcf'+i+'">'+details+'</div></div>';
  }
  const timeOn=typeof formatTimeValue==='function'?formatTimeValue(r[7]):r[7]||'-';
  const scheduled=r[21]!==undefined&&r[21]!==null&&r[21]!==''?savedTiming(r[21]):'';
  const ref=r[15]||'';
  const status=typeof statusMark==='function'?statusMark(r):(r[13]||'OK');
  const cls=typeof statusClass==='function'?statusClass(r):'';
  const notes=splitCheckNotes(r[14]);
  const reliabilityMarker=cardReliability(r[20],scheduled,savedTiming(r[7])).map(tag=>'<span class="pcfReliabilityMarker pcfReliability-'+tag.kind+'">'+safe(tag.text)+'</span>').join('');
  const details=[ref?'<b>Offence Reference: '+safe(ref)+'</b>':'','Inspector: '+safe(r[2]||'-'),'Depot: '+safe(r[3]||'-'),'Driver: '+safe(r[4]||'-'),'Service: '+safe(r[5]||'-'),'Fleet: '+safe(r[6]||'-'),'Date: '+safe(date),'Scheduled time: '+safe(scheduled||'Not recorded'),'Time boarded: '+safe(timeOn),'Journey: '+safe((r[8]||'-')+' to '+(r[9]||'-')),'NSA: '+safe(r[10]||'-')+(r[10]==='No'?' - '+safe(r[11]||'-')+' - '+safe(r[12]||'-'):''),(r[20]?'Service / Reliability Issues: '+safe(r[20]):''),'Driver Report: '+safe(r[13]||'-'),(notes.driver?safe(notes.driver):'')].filter(Boolean);
  return '<div class="compactCheck '+safe(cls)+'" data-pcf-key="'+safe(key)+'"><div class="compactTop" role="button" tabindex="0" aria-expanded="'+aria+'" aria-controls="pcf'+i+'" data-toggle="pcf'+i+'"><div class="compactMain">'+safe(date)+' '+safe(timeOn)+' | '+safe(r[5]||'-')+' | '+safe(r[6]||'-')+' | '+safe(r[4]||'-')+' | '+safe(status)+(ref?' | '+safe(ref):'')+'</div><div class="compactSub">'+safe(r[3]||'-')+' • '+safe(r[8]||'-')+' → '+safe(r[9]||'-')+' • '+safe(r[2]||'-')+'</div>'+reliabilityMarker+'</div><div class="compactDetails'+openClass+'" id="pcf'+i+'" data-vehicle-notes="'+safe(notes.vehicle)+'" data-card-reliability-managed="1" data-service-reliability="'+safe(r[20]||'')+'">'+details.join('<br>')+'</div></div>';
 }).join('')||'No checks or other work for this view.';
 markButtons();
}


// Match the existing expandable Previous Checks cards, with a distinct Other Work accent.
if(!document.getElementById('pcfOtherWorkStyle')){
 const css=document.createElement('style');css.id='pcfOtherWorkStyle';
 css.textContent='.compactCheck.pcfOtherWork{border-left-color:#aa91e5}.pcfOtherDescription{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:4px}#checkSortControls{display:flex;gap:10px;align-items:center;justify-content:flex-end;flex-wrap:wrap;margin:10px 0 5px}#checkSortControls label{font-size:12px;font-weight:800;color:#cdd9e4;letter-spacing:.02em}#checkSortOrder{width:auto;min-width:155px;max-width:100%;padding:10px 12px;border:1px solid #48637b;border-radius:8px;background:#123047;color:#fff;font-weight:800;font-size:14px}';
 css.textContent+=`\n#checkList .compactCheck[data-pcf-key]{border-left-width:5px!important;border-radius:8px!important;margin:5px 0!important;padding:0!important;overflow:hidden}
#checkList .compactCheck[data-pcf-key] .checkOutcomeLabel{display:none!important}
#checkList .compactCheck[data-pcf-key] .compactTop{position:relative;display:block;min-height:44px!important;padding:7px 26px 7px 9px!important;box-sizing:border-box;cursor:pointer}
#checkList .compactCheck[data-pcf-key] .compactTop::after{content:"";position:absolute;right:10px;top:16px;width:7px;height:7px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);pointer-events:none}
#checkList .compactCheck[data-pcf-key]:has(.compactDetails.show) .compactTop::after{transform:rotate(225deg);top:19px}
#checkList .compactCheck[data-pcf-key] .compactMain{font-size:13px!important;line-height:1.25!important;overflow-wrap:anywhere}
#checkList .compactCheck[data-pcf-key] .compactSub{font-size:11px!important;line-height:1.25!important;margin-top:2px!important;overflow-wrap:anywhere}
#checkList .compactCheck[data-pcf-key]:not(:has(.compactDetails.show)) .compactMain{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
#checkList .compactCheck[data-pcf-key]:not(:has(.compactDetails.show)) .compactSub{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#checkList .compactCheck[data-pcf-key] .checkStatusStack{position:static!important;transform:none!important;display:flex!important;flex-direction:row!important;flex-wrap:wrap;align-items:center;width:auto!important;gap:4px!important;margin-top:4px}
#checkList .compactCheck[data-pcf-key] .checkStatusStack>span{font-size:8px!important;padding:3px 5px!important;border-radius:4px!important;line-height:1.1!important}
#checkList .compactCheck[data-pcf-key] .pcfReliabilityMarker{display:table;margin-top:4px;background:#b93440;color:#fff;font-size:8px;font-weight:900;padding:3px 5px;border-radius:4px;line-height:1.1}
#checkList .compactCheck[data-pcf-key] .pcfReliabilityMarker.pcfReliability-yellow{background:#f3c34f;color:#2b2100}
#checkList .compactCheck[data-pcf-key] .pcfReliabilityMarker.pcfReliability-red{background:#b93440;color:#fff}
#checkList .compactCheck[data-pcf-key]:has([data-card-reliability-managed]) .checkStatusStack>.reliabilityIssueBadge{display:none!important}
#checkList .compactCheck[data-pcf-key]:has([data-card-reliability-managed]) .checkStatusStack:not(:has(> .nsaBad, > :not(.nsaBadge):not(.reliabilityIssueBadge))){display:none!important;margin-top:0!important}
#checkList .compactCheck[data-pcf-key].pcfOtherWork .checkStatusStack{display:none!important}
#checkList .compactCheck[data-pcf-key] .savedCheckShareBtn{display:none!important}
#checkList .compactCheck[data-pcf-key]:has(.compactDetails.show) .savedCheckShareBtn{position:static!important;display:inline-block!important;margin-top:8px;min-height:36px}
#checkList .compactCheck[data-pcf-key] .compactTop:focus-visible{outline:2px solid #fff;outline-offset:-2px}
#checkList .compactCheck[data-pcf-key] .compactDetails.show{overflow-wrap:anywhere}
#checkList .compactCheck[data-pcf-key].pcfOtherWork{border-left-color:#aa91e5!important}`;
 document.head.appendChild(css);
}

document.addEventListener('keydown',function(e){
 const top=e.target.closest?.('#checkList .compactTop[role="button"]');
 if(!top||e.target!==top||(e.key!=='Enter'&&e.key!==' '))return;
 e.preventDefault();top.click();
});
document.addEventListener('click',function(e){
 const top=e.target.closest?.('#checkList .compactTop[role="button"]');
 if(!top||e.target.closest('button,a,input,select,textarea'))return;
 const detail=document.getElementById(top.dataset.toggle);
 if(detail)top.setAttribute('aria-expanded',String(detail.classList.contains('show')));
});
window.renderChecks=renderFixedChecks;
document.addEventListener('click',function(e){
 const b=e.target.closest('[data-check-filter]');
 if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 activeFilter=b.dataset.checkFilter||'today';
 try{checkFilter=activeFilter;}catch(err){}
 localStorage.setItem('checkFilter',activeFilter);
 renderFixedChecks();
},true);
document.addEventListener('input',function(e){if(e.target&&e.target.id==='checkSearch')renderFixedChecks();},true);
const oldAll=window.renderAll;
window.renderAll=function(){if(typeof oldAll==='function')oldAll();renderFixedChecks();};
window.addEventListener('load',function(){setTimeout(renderFixedChecks,1000);});
})();