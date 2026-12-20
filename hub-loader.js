(function(){
const frame=document.getElementById('hubFrame');
const fresh=Date.now();
const criticalScripts=['inspection-save-recovery.js?v=20261209-tolerance-19','team-chat-notes.js?v=20261130-no-home-tile-1','home-today-checks.js?v=20260904-dedupe-count-1','reports-checks-folder.js?v=20261129-home-report-shortcuts-1'];
const scripts=['services.js?v=20261103-remove-73b-1','external-tools-launch.js?v=20260716-179','v2.js?v=20261030-sheets-master-1','v2-init.js?v=20260710-42','core-fix.js?v=20261030-depots-verified-2','service-autocomplete-fix.js?v=20261217-west-3','checksheet-auto-region.js?v=20261217-west-3','checksheet-destination-suggest.js?v=20261110-region-destinations-1','west-stop-catalogue.js?v=20261110-official-naptan-18069-1','checksheet-nearby-stops.js?v=20261217-west-3','checksheet-stop-search.js?v=20261110-west-complete-search-2','report-search.js?v=20260904-search-2','report-search-share-bridge.js?v=20261208-reliability-label-21','coverage-direct.js?v=20260711-44','ux-save-fix.js?v=20261030-submit-reset-verified-2','date-format-fix.js?v=20260710-42','checksheet-polish.js?v=20261208-reliability-label-21','nsa-log-polish.js?v=20260710-42','nsa-depot-dropdown.js?v=20260710-42','timing-checks-polish.js?v=20260710-42','final-evening-fix.js?v=20260710-42','employee-directory.js?v=20260711-58','employee-cloud.js?v=20260910-instant-1','morning-run-out.js?v=20261201-compact-cards-1','morning-run-out-employee-lookup.js?v=20260907-3','morning-run-out-pdf.js?v=20261201-advance-drafts-2','driver-dropdown-fix.js?v=20260711-71','remove-other-depot-label.js?v=20260711-61','employee-directory-pin.js?v=20260711-56','home-brand-only.js?v=20260711-62','blank-check-guard.js?v=20260711-64','ghost-check-filter.js?v=20260711-65','small-screen-polish.js?v=20260711-67','default-hidden-sections.js?v=20260711-76','report-delete-fix.js?v=20260711-69','checksheet-order-stability.js?v=20260711-72','timing-driver-lookup.js?v=20260711-78','report-location-fix.js?v=20260712-79','driver-history-warning.js?v=20260714-140','display-size-selector.js?v=20261210-duo-105','management-prehide.js?v=20260715-155','management-summary.js?v=20260716-183','management-service-areas.js?v=20260721-231','management-depot-summary.js?v=20260712-105','home-led-smooth.js?v=20260717-201','home-stop-refresh.js?v=20261110-stop-timeout-1','home-valid-tickets.js?v=20260910-lochgelly-zone-fix-1','home-today-checks.js?v=20260904-dedupe-count-1','offence-reference.js?v=20260713-123','checksheet-journey-status.js?v=20260714-146','report-reference-display.js?v=20260714-141','previous-checks-filter-fix.js?v=20261209-late-threshold-26','team-chat-notes.js?v=20260713-127','team-date-range-filters-v2.js?v=20260713-131','team-input-toggle.js?v=20260713-132','team-tab-counts.js?v=20260713-130','team-notes-home-counter.js?v=20260713-128','drivers-handbook-tool.js?v=20260714-148','other-links-tools.js?v='+fresh,'guide-tickets-fares.js?v=20261127-one-ticket-2026-1','service-directory-manager.js?v=20261030-sheets-master-2','management-links-access.js?v=20260806-1','reports-checks-folder.js?v=20261129-home-report-shortcuts-1','timing-checks-sheet.js?v=20260715-163','integrated-check-entry.js?v=20261208-reliability-label-21','checks-map.js?v=20261217-check-range-1','check-entry-controls.js?v=20260717-219','checksheet-ticket-dropdown.js?v=20260716-175','home-global-search.js?v=20261130-planner-drivers-1','home-small-logout.js?v=20260717-207','login-version.js?v=20260721-231','service-coverage-model.js?v=20261103-area-filters-2','service-coverage-tracker.js?v=20261207-planner-timetable-review-2','service-master-sync.js?v=20261103-remove-73b-1','checksheet-depot-options.js?v=20261217-west-3','home-driver-action-ticker.js?v=20261103-checksheet-merged-driver-1','home-important-updates.js?v=20261209-routehub-2','checksheet-suggested-coverage.js?v=20261203-home-important-updates-1','day-planner-print-ticket.js?v=20261112-ticket-size-1','michael-day-planner.js?v=20261214-login-fix-1','michael-service-times.js?v=20261104-verified-lazy-load-6','depot-region-nearby-repair.js?v=20261217-west-3' ];
let finished=false,started=false,settleTimer=0,deadlineTimer=0;

/* Opt-in direct entry from a Home Screen shortcut. Use the existing form and login,
   never set the inspector, submit a report or imitate sign-in. */
const quickCheck = new URLSearchParams(window.location.search).get('view') === 'checksheet';
let quickOpened = false, quickListening = false;
if(quickCheck)document.title='Michael’s Check Sheet';
function wireQuickCheck(){
 if(!quickCheck||quickOpened)return;
 const d=frame.contentDocument,w=frame.contentWindow;
 if(!d||!w)return;
 function isMichael(){
   try{return typeof w.getInspector==='function'&&w.getInspector()==='M Skinner'&&d.getElementById('loginPage')?.classList.contains('hidden');}
   catch(e){return false;}
 }
 function expandEntry(tries=0){
   if(!isMichael()||!d.getElementById('checksheet')?.classList.contains('active'))return;
   const toggle=d.getElementById('toggleCheckEntryBtn');
   if(toggle?.dataset.entryControlsReady==='1'){
     if(toggle.dataset.entryOpen!=='1')toggle.click();
     return;
   }
   if(tries<80){setTimeout(()=>expandEntry(tries+1),100);return;}
   if(toggle&&toggle.getAttribute('aria-expanded')==='false')toggle.click();
 }
 function openAfterLogin(){
   if(quickOpened||!isMichael()||typeof w.openSection!=='function')return;
   const section=d.getElementById('checksheet');
   if(!section)return;
   quickOpened=true;
   w.openSection('checksheet');
   expandEntry();
 }
 if(!quickListening){
   quickListening=true;
   d.addEventListener('inspector-hub-login-change',()=>setTimeout(openAfterLogin,0));
 }
 openAfterLogin();
}

function finish(){if(finished)return;finished=true;clearTimeout(settleTimer);clearTimeout(deadlineTimer);try{frame.contentDocument?.getElementById('hubStartupPrehide')?.remove();}catch(e){}try{wireQuickCheck();}catch(e){}requestAnimationFrame(()=>requestAnimationFrame(()=>{document.body.classList.add('hub-ready');setTimeout(()=>document.getElementById('hubBoot')?.remove(),250);}));}
// Observe only the homepage layout, not changing clock text, live counters or cloud data.
function homeSignature(d){const h=d.getElementById('home');if(!h)return '';const w=d.defaultView;const describe=(e)=>[e.id||e.tagName,e.getAttribute('data-open')||'',e.hidden?1:0,w.getComputedStyle(e).display,e.offsetWidth,e.offsetHeight];const children=Array.from(h.children);const nav=h.querySelector('.nav');const quick=d.getElementById('homeQuickTools');const personal=d.getElementById('myHomeTools');return JSON.stringify([children.map(describe),[nav,quick,personal].map(x=>x?Array.from(x.children).map(describe):[])]);}
function settleHome(d){if(finished)return;const start=Date.now();let last='',changed=start;const status=document.querySelector('#hubBoot .bootSub');if(status)status.textContent='Preparing homepage layout…';function check(){if(finished)return;const now=Date.now();let signature;try{signature=homeSignature(d);}catch(e){finish();return;}if(signature!==last){last=signature;changed=now;}if((now-start>=3400&&now-changed>=850)||now-start>=6500){finish();return;}settleTimer=setTimeout(check,150);}check();}
function baseName(src){return String(src||'').split('?')[0].split('/').pop();}
function hasScript(d,src){const wanted=baseName(src);return [...d.scripts].some(s=>baseName(s.getAttribute('src'))===wanted);}
function loadList(d,list,i,done){if(i>=list.length){done();return;}if(hasScript(d,list[i])){loadList(d,list,i+1,done);return;}const s=d.createElement('script');s.src=list[i];s.onload=()=>loadList(d,list,i+1,done);s.onerror=()=>loadList(d,list,i+1,done);d.body.appendChild(s);}
function loadNext(d,i){if(i>=scripts.length){settleHome(d);return;}if(hasScript(d,scripts[i])){loadNext(d,i+1);return;}const s=d.createElement('script');s.src=scripts[i];s.onload=()=>loadNext(d,i+1);s.onerror=()=>loadNext(d,i+1);d.body.appendChild(s);}
function applyNsaFaultOnly(d){if(!d||!d.head||d.getElementById('hubNsaFaultOnlyCss'))return;const css=d.createElement('style');css.id='hubNsaFaultOnlyCss';css.textContent='#checkList .compactCheck .nsaBadge:not(.nsaBad){display:none!important}#checkList .compactCheck .checkStatusStack:not(:has(> .nsaBad, > :not(.nsaBadge))){display:none!important;margin-top:0!important}';d.head.appendChild(css);}
function start(){if(started||finished)return;let d;try{d=frame.contentDocument;}catch(e){finish();return;}if(!d||!d.getElementById('home'))return;started=true;applyNsaFaultOnly(d);if(!d.getElementById('hubStartupPrehide')){const pre=d.createElement('style');pre.id='hubStartupPrehide';pre.textContent='#home .nav{visibility:hidden}';d.head.appendChild(pre);}if(!d.getElementById('v2Css')){const css=d.createElement('link');css.id='v2Css';css.rel='stylesheet';css.href='v2.css?v=20260711-45';d.head.appendChild(css);}loadList(d,criticalScripts,0,()=>loadNext(d,0));}
frame.addEventListener('load',start);
// Cached iframe loads may complete before this dynamically loaded script attaches its listener.
try{if(frame.contentDocument?.readyState==='complete')start();}catch(e){}
// Never leave the hub trapped on the loading screen if a script or network request stalls.
deadlineTimer=setTimeout(finish,24000);
})();