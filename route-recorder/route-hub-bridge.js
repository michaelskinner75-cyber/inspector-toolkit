(function(){
'use strict';
const embedded=new URLSearchParams(location.search).get('embed')==='routehub'&&parent!==window;
const el=id=>document.getElementById(id);
let routeContext=null,lastState='',liveDrawAt=0,cameraPending=false,startPending=false,exportMapCache=null;
function send(type,data={}){if(embedded)parent.postMessage({type,...data},location.origin);}
function recorderState(){return {recording:!!active&&!!recorder&&recorder.state!=='inactive',saving:!!saving,exporting:!!exporting,camera:!!stream,preparing:cameraPending||startPending||!!active&&(!recorder||recorder.state==='inactive')};}
function report(force=false){
 const state=recorderState();
 const text=JSON.stringify(state);if(force||text!==lastState){lastState=text;send('routehub-recorder-state',state);}
}
function validPoint(p){return Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;}
function sanitiseRoute(data){if(!Array.isArray(data))return [];let total=0;return data.filter(Array.isArray).map(line=>line.filter(validPoint)).filter(line=>line.length>=2).filter(line=>{total+=line.length;return total<=24000;});}
function positionAt(r,t){const points=r?.points||[];if(!points.length)return null;const p=findAt(points,t);return p&&Number.isFinite(p.lon)&&Number.isFinite(p.lat)&&Math.abs(p.t-t)<12?p:null;}
let cachedLines=null,cachedIndex=null;
function routeIndex(lines){if(lines===cachedLines)return cachedIndex;const map=new Map(),size=.01;for(const line of lines||[])for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i];if(!validPoint(a)||!validPoint(b))continue;const seg={a,b},x0=Math.floor(Math.min(a[0],b[0])/size),x1=Math.floor(Math.max(a[0],b[0])/size),y0=Math.floor(Math.min(a[1],b[1])/size),y1=Math.floor(Math.max(a[1],b[1])/size);if((x1-x0+1)*(y1-y0+1)>100)continue;for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const key=x+','+y;if(!map.has(key))map.set(key,[]);map.get(key).push(seg);}}cachedLines=lines;cachedIndex=map;return map;}
function routeNear(lines,p){const index=routeIndex(lines),x=Math.floor(p.lon/.01),y=Math.floor(p.lat/.01),found=new Set();for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(const s of index.get(i+','+j)||[])found.add(s);return found;}
function drawMini(ctx,r,p,x,y,w,h){
 if(!p||!validPoint([p.lon,p.lat]))return false;
 const k=w/260,cos=Math.cos(p.lat*Math.PI/180),heading=Number.isFinite(p.heading)&&p.speed>3?p.heading:0,rad=heading*Math.PI/180,mpp=750/w,anchor=[x+w*.5,y+h*.62];
 const xy=q=>{const dx=(q[0]-p.lon)*111320*cos/mpp,dy=-(q[1]-p.lat)*111320/mpp;return [anchor[0]+dx*Math.cos(rad)+dy*Math.sin(rad),anchor[1]-dx*Math.sin(rad)+dy*Math.cos(rad)];};
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.fillStyle='#e9eee8';ctx.fillRect(x,y,w,h);ctx.lineJoin='round';ctx.lineCap='round';
 // Draw available local road geometry, never copy cross-origin map pixels.
 const cx=Math.floor(p.lon/D),cy=Math.floor(p.lat/D),seen=new Set();ctx.beginPath();
 for(let i=cx-1;i<=cx+1;i++)for(let j=cy-1;j<=cy+1;j++)for(const s of cells.get(i+','+j)||[]){if(seen.has(s))continue;seen.add(s);const a=xy(s.a),b=xy(s.b);if(Math.max(a[0],b[0])<x||Math.min(a[0],b[0])>x+w||Math.max(a[1],b[1])<y||Math.min(a[1],b[1])>y+h)continue;ctx.moveTo(...a);ctx.lineTo(...b);}
 ctx.strokeStyle='#fff';ctx.lineWidth=3*k;ctx.stroke();ctx.strokeStyle='#c1c7c6';ctx.lineWidth=.7*k;ctx.stroke();
 const lines=r?.hubRouteLines||[];
 if(lines.length){ctx.beginPath();for(const s of routeNear(lines,p)){ctx.moveTo(...xy(s.a));ctx.lineTo(...xy(s.b));}ctx.strokeStyle='#fff';ctx.lineWidth=6*k;ctx.stroke();ctx.strokeStyle='#1667e6';ctx.lineWidth=4*k;ctx.stroke();}
 const points=r?.points||[];if(points.length){const t=p.t??Infinity;let hi=points.length-1;if(Number.isFinite(t)){let lo=0;while(lo<hi){let m=Math.ceil((lo+hi)/2);if(points[m].t<=t)lo=m;else hi=m-1;}}
 ctx.beginPath();let started=false;for(let i=Math.max(0,hi-240);i<=hi;i++){const q=points[i];if(!Number.isFinite(q.lon)||!Number.isFinite(q.lat)||q.accuracy>75){started=false;continue;}const a=xy([q.lon,q.lat]);if(started&&i>0&&q.t-points[i-1].t<15)ctx.lineTo(...a);else ctx.moveTo(...a);started=true;}ctx.strokeStyle=lines.length?'#148666':'#1667e6';ctx.lineWidth=3*k;ctx.stroke();}
 ctx.translate(...anchor);ctx.rotate((Number.isFinite(p.heading)?p.heading-heading:0)*Math.PI/180);ctx.beginPath();ctx.moveTo(0,-9*k);ctx.lineTo(7*k,7*k);ctx.lineTo(0,3*k);ctx.lineTo(-7*k,7*k);ctx.closePath();ctx.fillStyle='#145be5';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2*k;ctx.stroke();ctx.restore();
 ctx.save();ctx.strokeStyle='#fff';ctx.lineWidth=2*k;ctx.strokeRect(x,y,w,h);ctx.fillStyle='rgba(14,35,48,.86)';ctx.fillRect(x,y+h-15*k,w,15*k);ctx.fillStyle='#fff';ctx.font='bold '+(9*k)+'px system-ui';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText('Route map · © OpenStreetMap',x+5*k,y+h-7.5*k,w-10*k);ctx.restore();return true;
}
function drawPreview(){
 if(Date.now()-liveDrawAt<500)return;liveDrawAt=Date.now();
 const canvas=el('liveRouteMap');if(!canvas)return;
 canvas.hidden=!el('recordMap').checked||!stream||!lastPos||lastPos.accuracy>75;
 if(canvas.hidden)return;
 const p={lon:lastPos.longitude,lat:lastPos.latitude,heading:lastPos.heading,speed:lastPos.speed==null?null:lastPos.speed*2.23694,t:active?(performance.now()-started)/1000:0};
 drawMini(canvas.getContext('2d'),active||{hubRouteLines:routeContext?.lines},p,0,0,canvas.width,canvas.height);
}
function drawEditor(){
 const canvas=el('editRouteMap'),p=current&&positionAt(current,el('player').currentTime||0);canvas.hidden=!current?.showRouteMap||!p||p.accuracy>75;
 if(!canvas.hidden)drawMini(canvas.getContext('2d'),current,p,0,0,canvas.width,canvas.height);
}
const basePosition=onPosition;onPosition=function(p){basePosition(p);drawPreview();};
const oldUpdate=updateEditor;updateEditor=function(force=false){oldUpdate(force);drawEditor();};
const oldOpen=openRoute;openRoute=async function(id){await oldOpen(id);if(current?.id===id){el('showRouteMap').checked=!!current.showRouteMap;drawEditor();}};
const oldDraw=drawOverlay;drawOverlay=function(ctx,v,t){oldDraw(ctx,v,t);if(!current?.showRouteMap)return;const p=positionAt(current,t);if(!p||p.accuracy>75)return;const w=ctx.canvas.width,h=ctx.canvas.height,mw=Math.min(w*.25,h*.38),mh=mw*.72,cw=Math.max(80,Math.round(mw)),ch=Math.max(60,Math.round(mh));if(!exportMapCache||exportMapCache.route!==current||exportMapCache.p!==p||exportMapCache.roads!==roads||exportMapCache.canvas.width!==cw||exportMapCache.canvas.height!==ch){const canvas=exportMapCache?.canvas||document.createElement('canvas');canvas.width=cw;canvas.height=ch;drawMini(canvas.getContext('2d'),current,p,0,0,cw,ch);exportMapCache={route:current,p,roads,canvas};}ctx.drawImage(exportMapCache.canvas,w-mw-w*.025,h-mh-h*.15,mw,mh);};
el('recordMap').onchange=()=>{if(active){active.showRouteMap=el('recordMap').checked;checkpoint().catch(()=>{});}liveDrawAt=0;drawPreview();};
el('showRouteMap').onchange=()=>{if(!current||exporting){el('showRouteMap').checked=!!current?.showRouteMap;return;}current.showRouteMap=el('showRouteMap').checked;put('routes',current).catch(e=>status('editStatus',e.message));drawEditor();};
const baseCamera=el('camera').onclick;el('camera').onclick=async function(){if(cameraPending)return;cameraPending=true;report(true);try{await baseCamera.call(this);if(stream&&embedded)send('routehub-recorder-request-gps');}finally{cameraPending=false;report(true);}};
const baseStart=el('start').onclick;
el('start').onclick=async function(){if(startPending||active||saving)return;startPending=true;report(true);try{await baseStart.call(this);if(active){active.showRouteMap=el('recordMap').checked;active.hubRouteLines=routeContext?.lines||[];try{await checkpoint();}catch(e){status('captureStatus','Map metadata could not be saved: '+e.message);}}}finally{startPending=false;report(true);}};
const baseFinish=finishRecording;finishRecording=async function(){report(true);try{return await baseFinish();}finally{el('liveRouteMap').hidden=true;report(true);}};
const baseRelease=releaseCamera;releaseCamera=function(){baseRelease();el('liveRouteMap').hidden=true;report(true);};
if(embedded){
 document.documentElement.classList.add('routeHubEmbedded');window.routeHubRecorderStatus=recorderState;
 window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==parent)return;const d=e.data;
  if(d?.type==='routehub-recorder-context'&&!active&&!saving&&!exporting){routeContext={lines:sanitiseRoute(d.lines)};el('service').value=String(d.service||'').slice(0,30);el('destination').value=String(d.destination||'').slice(0,160);}
  if(d?.type==='routehub-recorder-gps'&&stream&&Date.now()-lastNativeFixAt>4000&&Number.isFinite(d.at)&&Date.now()-d.at>=0&&Date.now()-d.at<10000&&validPoint([d.lon,d.lat])&&Number.isFinite(d.accuracy)&&d.accuracy>=0&&d.accuracy<=100){onPosition({coords:{latitude:d.lat,longitude:d.lon,accuracy:d.accuracy,speed:Number.isFinite(d.speed)&&d.speed>=0?d.speed:null,heading:Number.isFinite(d.heading)&&d.heading>=0&&d.heading<360?d.heading:null}});}
  if(d?.type==='routehub-recorder-view'){if(d.visible&&stream)el('preview').play().catch(()=>{});report(true);}
  if(d?.type==='routehub-recorder-release'&&!active&&!saving&&!exporting&&!cameraPending&&!startPending)releaseCamera();
 });
 setInterval(()=>report(),500);send('routehub-recorder-ready');report(true);
}
})();
