(function(){
'use strict';
const $=id=>document.getElementById(id);
function init(){
 const home=$('home'),row=$('homeQuickTools'),panels=$('homeQuickPanels');
 if(!home||!row||!panels||row.dataset.ready)return;
 row.dataset.ready='1';
 let opened='',scheduled=false;
 const entries=[['updates','homeQuickUpdates','importantUpdatesBar'],['stops','homeQuickStops','homeNearestStopCard']];
 function sync(){
  scheduled=false;
  for(const [key,buttonId,panelId] of entries){
   const b=$(buttonId),p=$(panelId);
   if(!b)continue;
   const available=!!p&&!p.hidden;
   if(b.hidden===available)b.hidden=!available;
   if(!available&&opened===key)opened='';
   if(p&&p.parentElement!==panels)panels.appendChild(p);
  }
  for(const [key,buttonId,panelId] of entries){
   const b=$(buttonId),p=$(panelId),on=opened===key&&!!p&&!p.hidden;
   if(b&&b.getAttribute('aria-expanded')!==String(on))b.setAttribute('aria-expanded',String(on));
   if(p)p.classList.toggle('homeQuickExpanded',on);
  }
  const chat=$('icTile');
  if(chat&&chat.parentElement!==row)row.appendChild(chat);
 }
 function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(sync);}}
 for(const [key,buttonId] of entries){
  $(buttonId).addEventListener('click',()=>{
   opened=opened===key?'':key;sync();
   if(opened==='stops'&&$('homeNearestBody')?.hidden)$('homeNearestToggle')?.click();
  });
 }
 document.addEventListener('click',e=>{
  if(e.target.closest('#icTile,[data-open="home"],#changeInspectorBtn,#loginBtn,[data-login-name]')){
   opened='';sync();
  }
 });
 document.addEventListener('inspector-hub-login-change',()=>{opened='';sync();});
 new MutationObserver(schedule).observe(home,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
 sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();