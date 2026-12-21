(function(){
'use strict';
const $=id=>document.getElementById(id);
const TARGETS=['busTimes','serviceTimetables','utrack','ticketFinder','journeyPlanner','driverKnowledge','michaelServiceTimes','reportsChecks','driversHandbook'];
const SERVICE_UPDATES_URL='https://www.stagecoachbus.com/regional-service-updates/east-scotland/glenrothes-leven-and-kirkcaldy';
const BUS_STATIONS=[
  ['Glasgow Buchanan','https://bustimes.org/stops/60903826','🏙️'],
  ['Dunfermline Bus Station','https://bustimes.org/stations/650GD1601','🚌'],
  ['St Andrews Bus Station','https://bustimes.org/stations/650GN9501','⛳'],
  ['Glenrothes Bus Station','https://bustimes.org/stations/650GK1201','🚌'],
  ['Leven Bus Station','https://bustimes.org/stations/650GK1501','🚌'],
  ['Dundee Seagate','https://bustimes.org/stations/640GL00040','🌉'],
  ['Arbroath Bus Station','https://bustimes.org/stations/649G1730','🚌'],
  ['Perth Bus Station','https://bustimes.org/stops/64804255','🚌'],
  ['Perth Mill Street','https://bustimes.org/stations/648G221005','🏙️'],
  ['Victoria Hospital Kirkcaldy','https://bustimes.org/stops/6500K1580','🏥']
];
function isMichael(){const stored=(localStorage.getItem('activeInspector')||'').trim().toLowerCase();return stored==='m skinner';}
function isAdminButton(el){const t=((el?.textContent||'')+' '+(el?.dataset?.open||'')+' '+(el?.id||'')).toLowerCase();return t.includes('admin')||t.includes('management overview')||t.includes('management summary');}
function removeRestricted(root){if(!root)return;[...root.querySelectorAll('button,a')].forEach(el=>{if(isAdminButton(el)&&!isMichael())el.remove();});}
function findAdminButtons(nav){return [...nav.querySelectorAll('button[data-open]')].filter(isAdminButton);}
function removeHomeLink(nav){if(!nav)return;[...nav.querySelectorAll('button,a')].forEach(el=>{if(el.id!=='serviceUpdatesDirect'&&(el.textContent||'').toLowerCase().includes('service updates'))el.remove();});}
function addServiceUpdates(dest){let link=$('serviceUpdatesDirect');if(!link){link=document.createElement('a');link.id='serviceUpdatesDirect';link.className='oltDirectLink';link.href=SERVICE_UPDATES_URL;link.target='_blank';link.rel='noopener';link.innerHTML='<span class="navIcon">⚠️</span><span>Service Updates</span>';}dest.appendChild(link);}
function buildBusStationsSection(){if($('busStations'))return;const machine=document.querySelector('.machine');if(!machine)return;const section=document.createElement('section');section.id='busStations';section.className='section';section.innerHTML='<button class="backBtn" data-open="otherLinksTools">← Back</button><h2>Bus Stations – All Stances</h2><div class="oltHero busStationHero"><span>🚌</span><div><b>BusTimes Station Boards</b><small>Combined station pages showing scheduled departures and stance information.</small></div></div><div class="nav oltNav" id="busStationsNav"></div>';machine.appendChild(section);const nav=$('busStationsNav');BUS_STATIONS.forEach(([name,url,icon])=>{const a=document.createElement('a');a.className='oltDirectLink busStationLink';a.href=url;a.target='_blank';a.rel='noopener';a.innerHTML='<span class="navIcon">'+icon+'</span><span>'+name+'<small>All available stances</small></span>';nav.appendChild(a);});}
function addBusStationsButton(dest){buildBusStationsSection();let btn=$('busStationsBtn');if(!btn){btn=document.createElement('button');btn.id='busStationsBtn';btn.dataset.open='busStations';btn.innerHTML='<span class="navIcon">🚌</span><span>Bus Stations – All Stances</span>';}dest.appendChild(btn);}
function loadNearbyTool(){if($('nearbyCheckSuggestionScript'))return;const s=document.createElement('script');s.id='nearbyCheckSuggestionScript';s.src='nearby-check-suggestions.js?v=20260716-197';document.body.appendChild(s);}
function syncRouteRecorder(){ $('routeRecorderTool')?.remove(); }
function syncLiveBusDisplay(){ $('liveBusDisplayTool')?.remove(); }
function syncBusRouteSatNav(nav){if(!nav)return;let link=$('busRouteSatNavTool');if(!link){link=document.createElement('a');link.id='busRouteSatNavTool';link.className='oltDirectLink';link.href='bus-route-satnav/index.html?v=20261221-recorder-login';link.target='_top';link.innerHTML='<span class="navIcon">🧭</span><span>Route Hub<small>Map · Live times · Recording</small></span>';link.addEventListener('click',e=>{try{if(window.parent!==window&&typeof window.parent.openInspectorRouteHub==='function'&&window.parent.openInspectorRouteHub()){e.preventDefault();return;}}catch(err){} });}if(link.parentElement!==nav)nav.appendChild(link);}
function enforceAccess(){const home=$('home'),nav=home?.querySelector('.nav'),dest=$('otherToolsNav');removeRestricted(nav);removeRestricted(dest);syncRouteRecorder(dest);syncLiveBusDisplay(dest);syncBusRouteSatNav(nav);window.syncChecksMapTool?.();if(!isMichael()){$('managementToolsBtn')?.remove();$('managementLoginBtn')?.remove();}}
function moveHomeTools(nav,dest){
 if(!nav||!dest)return;
 for(const id of TARGETS){
  const button=nav.querySelector('button[data-open="'+id+'"]');
  if(!button)continue;
  dest.appendChild(button);
  const back=$(id)?.querySelector('.backBtn[data-open="home"]');
  if(back)back.dataset.open='otherLinksTools';
 }
}
function setup(){const home=$('home'),nav=home?.querySelector('.nav');removeHomeLink(nav);if(!home||!nav||$('otherLinksTools')){const dest=$('otherToolsNav');if(dest){moveHomeTools(nav,dest);addBusStationsButton(dest);addServiceUpdates(dest);}enforceAccess();loadNearbyTool();return;}const folderBtn=document.createElement('button');folderBtn.dataset.open='otherLinksTools';folderBtn.innerHTML='<span class="navIcon">🧰</span>Other Links &amp; Tools';nav.appendChild(folderBtn);const section=document.createElement('section');section.id='otherLinksTools';section.className='section';section.innerHTML='<button class="backBtn" data-open="home">← Back</button><h2>Other Links &amp; Tools</h2><div class="oltHero"><span>🧰</span><div><b>Other Links &amp; Tools</b><small>Useful operational links and reference tools.</small></div></div><div class="nav oltNav" id="otherToolsNav"></div>';const anchor=$('busTimes')||document.querySelector('.section:last-of-type');anchor.parentNode.insertBefore(section,anchor);const dest=$('otherToolsNav');moveHomeTools(nav,dest);addBusStationsButton(dest);addServiceUpdates(dest);findAdminButtons(nav).forEach(b=>{if(isMichael())dest.appendChild(b);else b.remove();});[...dest.querySelectorAll('button[data-open]')].forEach(b=>{const page=$(b.dataset.open);const back=page?.querySelector('.backBtn[data-open="home"]');if(back)back.dataset.open='otherLinksTools';});const observer=new MutationObserver(()=>{removeHomeLink(nav);moveHomeTools(nav,dest);findAdminButtons(nav).forEach(b=>{if(isMichael()){dest.appendChild(b);const page=$(b.dataset.open);const back=page?.querySelector('.backBtn[data-open="home"]');if(back)back.dataset.open='otherLinksTools';}else b.remove();});enforceAccess();});observer.observe(home,{childList:true,subtree:true});loadNearbyTool();}
function style(){if($('otherLinksToolsCss'))return;const s=document.createElement('style');s.id='otherLinksToolsCss';s.textContent=`.oltHero{display:flex;align-items:center;gap:13px;margin:10px 0 16px;padding:16px;border-radius:15px;background:linear-gradient(135deg,#071b2d,#123c5f);border-left:7px solid #f4a51c}.oltHero>span{font-size:38px}.oltHero b{display:block;font-size:20px}.oltHero small{display:block;margin-top:4px;opacity:.75}.oltNav{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.oltNav button,.oltDirectLink{min-height:64px}.oltDirectLink{display:flex;align-items:center;justify-content:center;gap:10px;padding:12px;border:1px solid #36586f;border-radius:12px;background:#102b40;color:#fff;text-decoration:none;font-weight:700;text-align:center}.oltDirectLink .navIcon{font-size:22px}.oltDirectLink:active{transform:scale(.99)}#busRouteSatNavTool{border-color:#67d5b0;background:linear-gradient(135deg,#103b49,#102b40)}#busRouteSatNavTool small{display:block;margin-top:3px;color:#c0dfdb;font-size:11px;font-weight:500}.busStationHero{border-left-color:#58d68d}.busStationLink span:last-child{display:flex;flex-direction:column}.busStationLink small{font-size:11px;opacity:.65;font-weight:500;margin-top:3px}.oltNav:empty:after{content:'No tools are available.';display:block;padding:16px;opacity:.7}@media(max-width:620px){.oltNav{grid-template-columns:1fr}.oltHero b{font-size:18px}}`;document.head.appendChild(s);}
function init(){style();setup();enforceAccess();window.addEventListener('storage',e=>{if(e.key==='activeInspector'||e.key==='michaelLoginExpiresAt')enforceAccess();});window.addEventListener('focus',enforceAccess);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,350));else setTimeout(init,350);
})();