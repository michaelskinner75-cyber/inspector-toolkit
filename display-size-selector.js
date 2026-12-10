(function(){
'use strict';
const KEY='inspectorDisplaySize';
const MODES={phone:'Standard Phone',plus:'Large Phone',duo:'iPhone Duo',ipad:'iPad',laptop:'Laptop / PC'};
function chooseDefault(){
 const w=Math.max(document.documentElement.clientWidth||0,window.innerWidth||0);
 const h=Math.max(document.documentElement.clientHeight||0,window.innerHeight||0);
 if(w>=1000&&w>h)return'laptop';
 if(w>=700)return'ipad';
 if(w>=430)return'plus';
 return'phone';
}
function apply(mode){
 if(!MODES[mode])mode=chooseDefault();
 document.body.classList.remove('display-phone','display-plus','display-ipad','display-laptop','display-large','display-duo');
 document.body.classList.add('display-'+mode);
 document.documentElement.dataset.displaySize=mode;
 localStorage.setItem(KEY,mode);
 document.querySelectorAll('[data-display-size]').forEach(b=>{
  const on=b.dataset.displaySize===mode;
  b.classList.toggle('selected',on);
  b.setAttribute('aria-pressed',String(on));
 });
}
function addStyles(){
 if(document.getElementById('displaySizeCss'))return;
 const s=document.createElement('style');
 s.id='displaySizeCss';
 s.textContent=`
 .displaySizeBox{margin:14px 0 10px;padding:12px;background:#081823;border:1px solid #36586f;border-radius:12px;text-align:left}
 .displaySizeTitle{font-size:13px;font-weight:900;text-align:center;margin-bottom:9px;color:#f4f3ee}
 .displaySizeChoices{display:grid;grid-template-columns:repeat(2,1fr);gap:7px}
 .displaySizeChoice{min-height:66px;padding:8px 5px!important;background:#173a59!important;border:2px solid #47749a!important;font-size:12px!important;text-align:center!important;box-shadow:none!important}
 .displaySizeChoice .sizeIcon{display:block;font-size:23px;margin-bottom:4px}
 .displaySizeChoice.selected{background:#eea83e!important;color:#0b1b2b!important;border-color:#fff0c7!important}
 .displaySizeHint{text-align:center;color:#b8c5ce;font-size:11px;margin-top:8px}
 body.display-phone .wrap{max-width:430px;padding:4px}
 body.display-phone .machine{padding:6px;border-width:3px;border-radius:12px}
 body.display-phone .brandHeader{padding:8px;gap:6px}
 body.display-phone .brandLogo{max-height:115px}
 body.display-phone .brandTitle{font-size:20px}
 body.display-phone .nav,body.display-phone .grid,body.display-phone .grid2{grid-template-columns:1fr!important}
 body.display-phone .nav button{min-height:58px;font-size:14px;padding:10px 31px 10px 9px}
 body.display-phone button,body.display-phone .btn,body.display-phone .backBtn{font-size:14px;padding:11px 8px}
 body.display-phone .field,body.display-phone .searchBar{font-size:16px;padding:11px}
 body.display-phone .filterBar{grid-template-columns:repeat(2,1fr)!important}
 body.display-phone .coverageSummary,body.display-phone .dbStats{grid-template-columns:repeat(2,1fr)!important}
 body.display-phone .loggedInBox{grid-template-columns:1fr!important}
 body.display-phone .loginPage{padding:8px;align-items:flex-start;overflow:auto}
 body.display-phone .loginCard{margin-top:8px;padding:12px;border-width:3px}
 body.display-phone .loginTitle{font-size:20px;padding:11px}
 body.display-phone .displaySizeChoices{grid-template-columns:1fr}
 body.display-phone .displaySizeChoice{min-height:48px;display:flex;align-items:center;justify-content:center;gap:9px}
 body.display-phone .displaySizeChoice .sizeIcon{display:inline;margin:0}
 body.display-plus .wrap{max-width:620px;padding:7px}
 body.display-plus .machine{padding:9px;border-width:4px}
 body.display-plus .nav,body.display-plus .grid,body.display-plus .grid2{grid-template-columns:repeat(2,1fr)!important}
 body.display-plus .nav button{min-height:70px}
 body.display-plus .brandLogo{max-height:155px}
 body.display-ipad .wrap{max-width:900px;min-height:100vh;padding:8px 10px 14px}
 body.display-ipad .machine{min-height:calc(100vh - 22px);padding:14px;border-width:4px;display:flex;flex-direction:column}
 body.display-ipad .brandHeader{padding:14px 16px}
 body.display-ipad .brandLogo{width:min(320px,46%);max-height:165px}
 body.display-ipad .brandTitle{font-size:30px}
 body.display-ipad #home.active{display:flex;flex:1;flex-direction:column;min-height:calc(100vh - 285px)}
 body.display-ipad #home>.panel{margin-top:10px}
 body.display-ipad #home>.nav{flex:1;align-content:stretch;grid-auto-rows:minmax(88px,1fr)}
 body.display-ipad .nav{grid-template-columns:repeat(2,1fr)!important;gap:13px;margin-top:14px}
 body.display-ipad .grid{grid-template-columns:repeat(2,1fr)!important;gap:11px}
 body.display-ipad .grid2{grid-template-columns:repeat(2,1fr)!important;gap:11px}
 body.display-ipad .nav button{min-height:88px;font-size:17px;padding:16px 40px 16px 16px}
 body.display-ipad .nav button::before{font-size:27px}
 body.display-ipad .panel,body.display-ipad .log{padding:15px}
 body.display-ipad .field,body.display-ipad .searchBar{font-size:17px;padding:14px}
 body.display-ipad button,body.display-ipad .btn,body.display-ipad .backBtn{font-size:16px}
 body.display-ipad .serviceFrame{height:760px}
 body.display-laptop .wrap{width:calc(100% - 32px);max-width:none;min-height:100vh;padding:12px 16px}
 body.display-laptop .machine{min-height:calc(100vh - 24px);padding:20px 22px;border-width:4px;display:flex;flex-direction:column}
 body.display-laptop .brandHeader{padding:16px 22px}
 body.display-laptop .brandLogo{width:min(390px,32%);max-height:170px}
 body.display-laptop .brandTitle{font-size:38px}
 body.display-laptop #home.active{display:flex;flex:1;flex-direction:column;min-height:calc(100vh - 300px)}
 body.display-laptop #home>.panel{margin-top:14px}
 body.display-laptop #home>.nav{flex:1;align-content:stretch;grid-auto-rows:minmax(96px,1fr)}
 body.display-laptop .nav{grid-template-columns:repeat(4,1fr)!important;gap:16px;margin-top:16px}
 body.display-laptop .grid{grid-template-columns:repeat(4,1fr)!important;gap:14px}
 body.display-laptop .grid2{grid-template-columns:repeat(2,1fr)!important;gap:14px}
 body.display-laptop .nav button{min-height:96px;font-size:18px;padding:18px 46px 18px 18px}
 body.display-laptop .nav button::before{font-size:30px}
 body.display-laptop .panel,body.display-laptop .log{padding:20px}
 body.display-laptop .field,body.display-laptop .searchBar{font-size:18px;padding:15px}
 body.display-laptop button,body.display-laptop .btn,body.display-laptop .backBtn{font-size:17px}
 body.display-laptop .serviceFrame{height:calc(100vh - 250px);min-height:720px}
 body.display-duo .wrap{width:100%;max-width:1100px;padding:6px;box-sizing:border-box}
 body.display-duo .machine{padding:9px;border-width:3px;min-width:0}
 body.display-duo .nav,body.display-duo .grid,body.display-duo .grid2{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px}
 body.display-duo .nav button{min-height:64px;font-size:15px}
 body.display-duo .field,body.display-duo .searchBar{font-size:16px;min-width:0}
 body.display-duo .panel,body.display-duo .log{min-width:0;padding:10px}
 body.display-duo .brandLogo{max-height:120px}
 body.display-duo .displaySizeChoices{grid-template-columns:repeat(2,minmax(0,1fr))}
 @media(min-width:580px){body.display-duo .nav{grid-template-columns:repeat(3,minmax(0,1fr))!important}body.display-duo .machine{padding:12px}body.display-duo #michaelDayPlanner .dpColumns{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
 @media(max-width:579px){body.display-duo #michaelDayPlanner .dpColumns{grid-template-columns:1fr!important}}
 @media(max-width:420px){body.display-duo .grid,body.display-duo .grid2,body.display-duo .nav{grid-template-columns:1fr!important}body.display-duo .machine{padding:6px}body.display-duo .wrap{padding:4px}}
 /* Compact Duo home only; keep inspection inputs and other layouts unchanged. */
 body.display-duo .brandHeader{padding:6px!important;gap:7px!important;min-height:0!important}
 body.display-duo .brandLogo{width:min(180px,45%)!important;max-height:54px!important;object-fit:contain}
 body.display-duo .brandTitle{font-size:clamp(15px,4vw,23px)!important;line-height:1.1}
 body.display-duo .brandSub{font-size:11px!important;line-height:1.2}
 body.display-duo #home .nav{gap:6px!important;margin-top:6px!important;grid-auto-rows:auto!important}
 body.display-duo #home .nav button{min-height:48px!important;padding:8px 25px 8px 8px!important;font-size:14px!important;line-height:1.15}
 body.display-duo #home .panel{padding:7px!important;margin-top:6px!important;margin-bottom:6px!important}
 body.display-duo #home .searchBar{padding:8px!important}
 @media(max-width:579px){body.display-duo .brandHeader{flex-direction:row!important;display:flex!important;align-items:center!important}body.display-duo #home .nav{grid-template-columns:repeat(2,minmax(0,1fr))!important}body.display-duo #home .nav button{min-height:54px!important;font-size:13px!important}}
 @media(min-width:580px){body.display-duo #home .nav button{min-height:52px!important;font-size:15px!important}body.display-duo .brandLogo{max-height:48px!important}}
 @media screen {
 html[data-display-size="duo"]{height:auto!important;min-height:100%;overflow-y:auto!important;overflow-x:hidden!important;margin:0!important;padding:0!important}
 html[data-display-size="duo"] body.display-duo{display:block!important;position:static!important;width:100%!important;height:auto!important;max-width:none!important;margin:0!important;padding:0!important;min-height:100vh;overflow:visible!important}
 html[data-display-size="duo"] body.display-duo .wrap{display:block!important;width:100%!important;height:auto!important;min-height:0!important;max-width:none!important;margin:0!important;padding:0!important;box-sizing:border-box!important}
 html[data-display-size="duo"] body.display-duo .wrap .machine{display:block!important;width:100%!important;height:auto!important;max-width:none!important;min-height:100vh;min-height:100dvh;margin:0!important;box-sizing:border-box!important;border-width:3px!important;border-radius:14px!important;padding:7px!important}
 }
 /* Fit only the home dashboard; expanded tools and forms retain natural scrolling. */
 body.display-duo.duo-fit-home .wrap .machine{zoom:var(--duo-home-scale,1);width:calc(100% / var(--duo-home-scale,1))!important;min-height:calc(100dvh / var(--duo-home-scale,1))!important}
 body.display-duo.duo-fit-home .credit{margin:4px 0!important;font-size:11px!important}
 body.display-duo.duo-fit-home #homeQuickTools{margin:5px 0!important;gap:5px!important}
 body.display-duo.duo-fit-home #homeQuickTools>button,body.display-duo.duo-fit-home #homeQuickTools>#icTile{min-height:40px!important;padding:5px 3px!important}
 body.display-duo.duo-fit-home #home .nav button{min-height:46px!important;padding-top:6px!important;padding-bottom:6px!important}
 body.display-duo.duo-fit-home #home .panel{margin:5px 0!important;padding:6px!important}
 @media screen {
 html[data-display-size="duo"] body.display-duo:not(.duo-fit-home) .wrap .machine{height:100dvh!important;min-height:0!important;max-height:100dvh!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain;scrollbar-width:thin}
 html[data-display-size="duo"] body.display-duo:not(.duo-fit-home) .wrap{height:100dvh!important;overflow:hidden!important}
 html[data-display-size="duo"] body.display-duo:not(.duo-fit-home){height:100dvh!important;min-height:0!important;overflow:hidden!important}
 body.display-duo .section:not(#home){min-width:0;max-width:100%;box-sizing:border-box}
 body.display-duo .section:not(#home) .grid,body.display-duo .section:not(#home) .grid2{min-width:0}
 body.display-duo .section:not(#home) .field{max-width:100%;box-sizing:border-box}
 }
 @media(max-width:1200px){body.display-laptop .nav{grid-template-columns:repeat(3,1fr)!important}}
 @media(max-width:760px){body.display-ipad .nav,body.display-ipad .grid,body.display-ipad .grid2,body.display-laptop .nav,body.display-laptop .grid,body.display-laptop .grid2{grid-template-columns:1fr!important}}
 `;
 document.head.appendChild(s);
}
function build(){
 const card=document.querySelector('#loginPage .loginCard');
 if(!card||document.getElementById('displaySizeBox'))return;
 const version=document.getElementById('loginVersion');
 const box=document.createElement('div');
 box.id='displaySizeBox';box.className='displaySizeBox';
 box.innerHTML='<div class="displaySizeTitle">Choose screen layout</div><div class="displaySizeChoices"><button type="button" class="displaySizeChoice" data-display-size="phone"><span class="sizeIcon">📱</span>Standard Phone</button><button type="button" class="displaySizeChoice" data-display-size="plus"><span class="sizeIcon">📲</span>Large Phone</button><button type="button" class="displaySizeChoice" data-display-size="duo"><span class="sizeIcon">📖</span>iPhone Duo</button><button type="button" class="displaySizeChoice" data-display-size="ipad"><span class="sizeIcon">▯</span>iPad</button><button type="button" class="displaySizeChoice" data-display-size="laptop"><span class="sizeIcon">💻</span>Laptop / PC</button></div><div class="displaySizeHint">Your choice is remembered for next time.</div>';
 if(version)card.insertBefore(box,version);else{const loginBtn=document.getElementById('loginBtn');if(loginBtn)card.insertBefore(box,loginBtn);else card.appendChild(box);}
 box.addEventListener('click',e=>{const b=e.target.closest('[data-display-size]');if(b)apply(b.dataset.displaySize);});
 apply(localStorage.getItem(KEY)||chooseDefault());
}
let fitFrame=0;
function fitDuoHome(){
 const body=document.body,home=document.getElementById('home'),machine=document.querySelector('.wrap .machine');
 if(!machine||!home)return;
 const active=body.classList.contains('display-duo')&&home.classList.contains('active')&&!home.querySelector('[aria-expanded="true"]')&&!home.querySelector('input:focus,textarea:focus');
 body.classList.toggle('duo-fit-home',active);
 if(!active){body.style.removeProperty('--duo-home-scale');return;}
 body.style.setProperty('--duo-home-scale','1');
 const height=document.documentElement.clientHeight||window.innerHeight;
 const natural=machine.getBoundingClientRect().height;
 if(height>0&&natural>height+1){
  const scale=Math.max(.72,Math.min(1,(height-2)/natural));
  body.style.setProperty('--duo-home-scale',String(scale));
 }
}
function queueFit(){if(fitFrame)return;fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitDuoHome();});}
function init(){addStyles();apply(localStorage.getItem(KEY)||chooseDefault());build();queueFit();window.addEventListener('resize',queueFit);window.addEventListener('orientationchange',queueFit);document.addEventListener('focusin',queueFit);document.addEventListener('focusout',queueFit);document.addEventListener('click',queueFit);const home=document.getElementById('home');if(home){new MutationObserver(queueFit).observe(home,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden','aria-expanded']});}new MutationObserver(queueFit).observe(document.body,{attributes:true,attributeFilter:['class']});document.fonts?.ready.then(queueFit);window.addEventListener('load',queueFit);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();