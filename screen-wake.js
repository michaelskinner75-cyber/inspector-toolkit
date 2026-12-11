(function(){
'use strict';
const key='inspectorKeepAwake';let enabled=true,lock=null,pending=false,failed=false;
try{enabled=localStorage.getItem(key)!=='false';}catch(e){}
const buttons=new Set();
function render(){for(const b of buttons){if(!b.isConnected){buttons.delete(b);continue;}b.textContent='Keep screen awake: '+(!enabled?'Off':lock&&!lock.released?'On':!navigator.wakeLock?'Unsupported':failed?'Tap to retry':'Waiting');b.setAttribute('aria-pressed',String(enabled));}}
async function sync(){if(!enabled||document.hidden){if(lock){const old=lock;lock=null;try{await old.release();}catch(e){}}render();return;}if(!navigator.wakeLock||pending||lock&&!lock.released){render();return;}pending=true;try{const next=await navigator.wakeLock.request('screen');if(!enabled||document.hidden){await next.release();}else{lock=next;failed=false;next.addEventListener('release',()=>{if(lock===next)lock=null;render();});}}catch(e){failed=true;}finally{pending=false;render();}}
function toggle(){enabled=!enabled;try{localStorage.setItem(key,String(enabled));}catch(e){}sync();}
function mount(frame){try{const d=frame.contentDocument;if(!d||!d.body||d.URL==='about:blank')return;let b=d.getElementById('inspectorWakeToggle');if(!b){b=d.createElement('button');b.id='inspectorWakeToggle';b.type='button';b.style.cssText='font-size:11px;padding:6px 9px;min-height:32px;border:1px solid #63849a;border-radius:7px;background:#173a59;color:white;cursor:pointer';b.onclick=()=>{if(enabled&&(!lock||lock.released))sync();else toggle();};const host=d.querySelector('#home .panel')||d.querySelector('#mapActions');if(!host)return;host.appendChild(b);}buttons.add(b);render();d.addEventListener('pointerup',sync,{passive:true});}catch(e){}}
for(const id of ['hubFrame','routeHubFrame']){const f=document.getElementById(id);if(f){f.addEventListener('load',()=>mount(f));mount(f);}}
document.addEventListener('visibilitychange',sync);window.addEventListener('pageshow',sync);window.addEventListener('pagehide',()=>{if(lock){const old=lock;lock=null;old.release().catch(()=>{});}});document.addEventListener('pointerup',sync,{passive:true});sync();
})();