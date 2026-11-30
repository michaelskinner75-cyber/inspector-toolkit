(()=> {
'use strict';
if(window.inspectorMessagingInstalled)return;
window.inspectorMessagingInstalled=true;
const ENDPOINT=''; // Set to the separate, deployed Apps Script /exec URL.
const GOOGLE_CLIENT_ID=''; // Public OAuth web client ID; never place the client secret here.
const USERS=['M Skinner','A Fairbairn','A Duncan'];
const names={'M Skinner':'Michael Skinner','A Fairbairn':'Drew Fairbairn','A Duncan':'Ali Duncan','group':'All inspectors'};
const me=()=>{const x=typeof getInspector==='function'?getInspector():'';return USERS.includes(x)&&document.getElementById('loginPage')?.classList.contains('hidden')?x:'';};
const $=id=>document.getElementById(id);
let actor='',session='',rows=[],thread='group',busy=false,loading=false,editing='',generation=0,lastSync=0,failedSend=null;
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;};
function reset(restore=false){if(!restore&&actor&&session&&ENDPOINT){fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'logout',actor,session}),keepalive:true}).catch(()=>{});}actor=me();session='';try{if(restore&&actor){const saved=JSON.parse(sessionStorage.getItem('imSession')||'null');if(saved?.actor===actor&&saved.expires>Date.now())session=saved.session;}else sessionStorage.removeItem('imSession');}catch(e){}rows=[];thread='group';editing='';failedSend=null;generation++;lastSync=0;if($('imBody')){$('imBody').value='';$('imStatus').textContent='';render();}}
function checkActor(){if(actor!==me())reset();return actor;}
function status(s){$('imStatus').textContent=s;}
function setBusy(v){busy=v;['imSend','imUnlock','imRefresh','imCancel'].forEach(id=>{if($(id))$(id).disabled=v;});$('imBody').disabled=v; }
async function api(action,data={}){
 const who=actor,epoch=generation;
 if(!ENDPOINT||!who||(!session&&action!=='login'))throw Error('Messaging is not connected.');
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),20000);
 try {
 const res=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action,actor:who,session,...data}),signal:ctrl.signal,cache:'no-store'});
 if(!res.ok)throw Error('Connection failed.');
 const out=await res.json();
 if(epoch!==generation||who!==me())throw Error('Inspector changed.');
 if(!out.ok){if(out.error==='Session expired. Sign in again.'){session='';rows=[];try{sessionStorage.removeItem('imSession');}catch(e){}render();}throw Error(out.error||'Messaging request failed.');}
 return out;
 } finally {clearTimeout(timeout);}
}
const inThread=(r,t)=>t==='group'?r.to==='group':r.to!=='group'&&((r.from===actor&&r.to===t)||(r.from===t&&r.to===actor));
const unread=(r)=>r.from!==actor&&!r.read;
const active=()=>$('inspectorMessages')?.classList.contains('active')&&!document.hidden&&$('loginPage')?.classList.contains('hidden');
function render(){
 const tile=$('imTile');if(!tile)return;
 tile.hidden=!actor;
 const count=rows.filter(unread).length;
 tile.textContent='Messages'+(count?' ('+count+' new)':'');
 tile.classList.toggle('imUnread',count>0);
 $('imLock').hidden=!!session&&!!ENDPOINT;
 $('imMain').hidden=!session||!ENDPOINT;
 $('imUnlock').disabled=!ENDPOINT||!GOOGLE_CLIENT_ID||busy||!window.google?.accounts?.oauth2;
 $('imSetup').textContent=ENDPOINT&&GOOGLE_CLIENT_ID?'Continue with your work Google account. No messaging PIN is required.':'Messaging is awaiting secure Google Sheets setup.';
 $('imThreads').replaceChildren();
 ['group',...USERS.filter(x=>x!==actor)].forEach(t=>{
 const n=rows.filter(r=>inThread(r,t)&&unread(r)).length;
 const b=el('button',names[t]+(n?' · '+n+' new':''),'imThread');b.type='button';b.setAttribute('aria-pressed',String(t===thread));
 b.onclick=()=>{if(busy)return;thread=t;editing='';failedSend=null;$('imBody').value='';render();markVisible();};
 $('imThreads').append(b);
 });
 $('imHeading').textContent=names[thread]||'';
 $('imSend').textContent=editing?'Save changes':'Send message';
 $('imCancel').hidden=!editing;
 const list=$('imList'),oldTop=list.scrollTop,nearEnd=list.scrollHeight-list.clientHeight-oldTop<70;
 list.replaceChildren();
 const visible=rows.filter(r=>inThread(r,thread));
 if(!visible.length)list.append(el('p','No messages yet.','imMeta'));
 visible.forEach(r=>{
 const card=el('article',null,'imMessage'+(r.from===actor?' imOwn':'')+(unread(r)?' imNew':''));
 const date=new Date(r.created);
 card.append(el('div',names[r.from]+' · '+(isNaN(date)?'':date.toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short'}))+(r.edited?' · Edited':'')+(unread(r)?' · New':''),'imMeta'),el('div',r.text,'imText'));
 if(r.from===actor){
 const controls=el('div',null,'imActions');
 const edit=el('button','Edit');edit.type='button';edit.onclick=()=>{if(busy)return;editing=r.id;failedSend=null;$('imBody').value=r.text;render();$('imBody').focus();};
 const del=el('button','Delete');del.type='button';del.onclick=()=>{if(!busy&&confirm('Delete this message for everyone?'))mutate('delete',{id:r.id});};
 controls.append(edit,del);card.append(controls);
 }
 list.append(card);
 });
 if(nearEnd||oldTop===0)list.scrollTop=list.scrollHeight;else list.scrollTop=oldTop;
}
async function markVisible(){
 if(!active()||!session||busy||!actor)return;
 const ids=rows.filter(r=>inThread(r,thread)&&unread(r)).map(r=>r.id);
 if(!ids.length)return;
 const epoch=generation,who=actor;
 try{await api('read',{ids});if(epoch!==generation||who!==me())return;rows=rows.map(r=>ids.includes(r.id)?{...r,read:true}:r);render();}catch(e){status('Read status could not sync. It will retry.');}
}
async function refresh(force=false){
 if(!checkActor()||!session||loading||busy||document.hidden||(!force&&Date.now()-lastSync<15000))return;
 loading=true;const epoch=generation;
 try{const out=await api('list');if(epoch!==generation)return;rows=out.messages;lastSync=Date.now();render();status('Up to date');await markVisible();}
 catch(e){if(epoch===generation)status('Not synced: '+e.message);}
 finally{loading=false;}
}
function unlock(){
 if(!checkActor()||busy||!ENDPOINT||!GOOGLE_CLIENT_ID||!window.google?.accounts?.oauth2)return;
 const epoch=generation,who=actor;
 const client=google.accounts.oauth2.initCodeClient({
 client_id:GOOGLE_CLIENT_ID,scope:'openid email',ux_mode:'popup',
 select_account:true,
 callback:async response=>{
 if(epoch!==generation||who!==me())return;
 if(!response.code){status('Google sign-in was not completed.');return;}
 setBusy(true);
 try{const out=await api('login',{authorizationCode:response.code});if(epoch!==generation)return;session=out.session;rows=out.messages;lastSync=Date.now();try{sessionStorage.setItem('imSession',JSON.stringify({actor,session,expires:out.expires}));}catch(e){}status('Connected');render();}
 catch(e){if(epoch===generation){session='';status('Could not sign in: '+e.message);render();}}
 finally{setBusy(false);render();}
 if(epoch===generation)markVisible();
 },
 error_callback:()=>status('Google sign-in was cancelled or blocked.')
 });
 client.requestCode();
}
async function mutate(action,data){
 if(busy||!checkActor()||!session)return;
 const epoch=generation;setBusy(true);status('Saving…');
 try{
 const out=await api(action,data);
 if(epoch!==generation)return;
 rows=out.messages;lastSync=Date.now();
 if(action==='send'||action==='edit'){$('imBody').value='';editing='';failedSend=null;}
 if(action==='delete'&&editing===data.id){editing='';$('imBody').value='';}
 render();status('Saved to Google Sheets');
 }catch(e){if(epoch===generation)status('Not confirmed: '+e.message+'. Retry without changing your message.');}
 finally{setBusy(false);}
}
function send(){
 const text=$('imBody').value.trim();if(!text||busy)return;
 if(text.length>2000){status('Maximum 2,000 characters.');return;}
 if(editing){mutate('edit',{id:editing,text});return;}
 if(!failedSend||failedSend.text!==text||failedSend.to!==thread)failedSend={id:crypto.randomUUID(),to:thread,text};
 mutate('send',failedSend);
}
function init(){
 if($('inspectorMessages'))return;
 const home=$('home'),machine=document.querySelector('.machine');if(!home||!machine)return;
 const style=el('style');style.textContent=
 '#imTile{display:block;width:100%;margin:10px 0;padding:12px;border-radius:12px;background:#18334b;color:#fff;border:1px solid #52738b;font-weight:800;text-align:center}#imTile[hidden],#inspectorMessages [hidden]{display:none!important}#imTile.imUnread{background:#ad3030;border-color:#f5a4a4}#inspectorMessages .imThreads{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:10px 0}#inspectorMessages button{cursor:pointer}#inspectorMessages .imThread{min-width:0;overflow-wrap:anywhere;border:1px solid #476780;background:#17334a;color:white;padding:9px 4px;border-radius:8px}#inspectorMessages .imThread[aria-pressed=true]{background:#b85b00;border-color:#ffb96f}#imList{display:flex;flex-direction:column;gap:8px;max-height:48vh;min-height:100px;overflow:auto;padding:5px}#inspectorMessages .imMessage{background:#142d42;border:1px solid #476780;border-radius:11px;padding:10px;align-self:flex-start;width:min(88%,650px);box-sizing:border-box;overflow-wrap:anywhere}#inspectorMessages .imOwn{align-self:flex-end;background:#24495a}#inspectorMessages .imNew{border-left:4px solid #ffae42}#inspectorMessages .imMeta{font-size:12px;color:#b9cbd7;margin-bottom:5px}#inspectorMessages .imText{white-space:pre-wrap}#inspectorMessages .imActions{display:flex;gap:8px;margin-top:7px}#inspectorMessages .imActions button{background:#17334a;color:white;border:1px solid #52738b;border-radius:7px;padding:7px 12px}#imBody{width:100%;box-sizing:border-box;min-height:68px;resize:vertical}#imStatus{min-height:1.3em;overflow-wrap:anywhere}#imMain .imComposer{margin-top:10px}';
 document.head.append(style);
 const tile=el('button','Messages');tile.id='imTile';tile.type='button';tile.dataset.open='inspectorMessages';
 home.insertBefore(tile,home.firstChild);
 const section=el('section');section.id='inspectorMessages';section.className='section';
 section.innerHTML='<button class="backBtn" data-open="home">← Back</button><h2>Inspector Messages</h2><div id="imLock" class="panel"><p id="imSetup"></p><button class="btn" id="imUnlock" type="button">Continue with Google</button></div><div id="imMain" hidden><div id="imThreads" class="imThreads"></div><h3 id="imHeading"></h3><button id="imRefresh" type="button" class="backBtn">Refresh messages</button><div id="imList" role="log" aria-label="Conversation"></div><div class="imComposer"><textarea id="imBody" class="field" maxlength="2000" placeholder="Write a message…"></textarea><button id="imSend" class="btn" type="button">Send message</button><button id="imCancel" type="button" class="backBtn" hidden>Cancel edit</button></div></div><p id="imStatus" role="status" aria-live="polite"></p>';
 machine.append(section);
 $('imUnlock').onclick=unlock;$('imRefresh').onclick=()=>refresh(true);$('imSend').onclick=send;$('imCancel').onclick=()=>{editing='';$('imBody').value='';render();};
 tile.addEventListener('click',()=>{checkActor();render();setTimeout(()=>{refresh(true);markVisible();},0);});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkActor();refresh(true);}});
 document.addEventListener('click',e=>{if(e.target.closest('#changeInspectorBtn'))reset();},true);
 document.addEventListener('inspector-hub-login-change',()=>{checkActor();refresh(true);});
 window.addEventListener('storage',e=>{if(e.key==='activeInspector')checkActor();});
 if(GOOGLE_CLIENT_ID){const script=el('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=render;script.onerror=()=>status('Google sign-in could not load.');document.head.append(script);}
 setInterval(()=>{checkActor();refresh();},3000);
 reset(true);refresh(true);
}
if(document.readyState==='complete')init();else window.addEventListener('load',init);
})();