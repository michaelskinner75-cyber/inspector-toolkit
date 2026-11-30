/* Shared inspector chat — same Sheets event-log connection as My Day Planner. */
(function(){
'use strict';
if(window.sharedInspectorChat)return;window.sharedInspectorChat=true;
const SHEET='Inspector Chat',CACHE='inspectorChatRowsV1',QUEUE='inspectorChatPendingV1';
const $=id=>document.getElementById(id),str=v=>String(v??''),uid=()=>crypto.randomUUID();
const labels={'M Skinner':'Michael Skinner','A Fairbairn':'Drew Fairbairn','A Duncan':'Ali Duncan'};
function inspector(){const n=str(typeof getInspector==='function'?getInspector():'').trim();return Object.prototype.hasOwnProperty.call(labels,n)&&$('loginPage')?.classList.contains('hidden')?n:'';}
function readLocal(k,f){try{return JSON.parse(localStorage.getItem(k)||'null')??f;}catch(e){return f;}}
function writeLocal(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
let remote=readLocal(CACHE,[]),pending=readLocal(QUEUE,[]),person='',edit='',loaded=false,working=false,refreshAt=0,error='',showCount=80;
let renderedKey='';
function decode(s){try{return JSON.parse(str(s));}catch(e){return null;}}
function unpack(rows){
 const messages=new Map(),reads=new Map(),txs=new Set();
 for(const r of rows){
  if(!Array.isArray(r)||r.length<6)continue;
  const [tx,kind,id,who,stamp,body]=r.map(str);
  if(!tx.startsWith('chat:')||txs.has(tx))continue;txs.add(tx);
  const value=decode(body);
  if(kind==='SEND'&&!messages.has(id)&&typeof value==='string'){
   messages.set(id,{id,who,stamp,body:value,edited:false,deleted:false});
  }else if(kind==='READ'&&Array.isArray(value)){
   if(!reads.has(who))reads.set(who,new Set());value.forEach(x=>reads.get(who).add(x));
  }else if(kind==='EDIT'||kind==='DELETE'){
   const m=messages.get(id);if(!m||m.who!==who||m.deleted)continue;
   if(kind==='DELETE'){m.deleted=true;m.body='';}
   else if(typeof value==='string'){m.body=value;m.edited=true;}
  }
 }
 return {messages:[...messages.values()].filter(m=>!m.deleted),reads,txs};
}
function state(){return unpack([...remote,...pending.map(p=>p.row)]);}
function persist(){writeLocal(CACHE,remote);writeLocal(QUEUE,pending);}
function endpoint(){if(typeof WEB_APP_URL!=='string'||!WEB_APP_URL)throw Error('Sheets connection unavailable');return WEB_APP_URL;}
async function getRows(){
 const url=endpoint(),ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
 try{const res=await fetch(url+(url.includes('?')?'&':'?')+'sheet='+encodeURIComponent(SHEET)+'&_='+Date.now(),{cache:'no-store',signal:ctrl.signal});
 if(!res.ok)throw Error('Sheet unavailable');const j=await res.json();if(!Array.isArray(j?.data))throw Error('Sheet unavailable');return j.data;}
 finally{clearTimeout(timer);}
}
async function post(row){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
 try{await fetch(endpoint(),{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:JSON.stringify({sheet:SHEET,row}),signal:ctrl.signal});}
 finally{clearTimeout(timer);}
}
function accept(rows){remote=rows;const ids=unpack(rows).txs;pending=pending.filter(p=>!ids.has(p.row[0]));loaded=true;persist();}
function queue(kind,id,value){
 if(!person)return;
 const row=['chat:'+uid(),kind,id,person,'utc:'+new Date().toISOString(),JSON.stringify(value)];
 pending.push({row,last:0});persist();render();sync(true);
}
async function sync(force=false){
 if(working||!person||document.hidden||(!force&&Date.now()-refreshAt<15000))return;
 working=true;refreshAt=Date.now();error='';render();
 try{
  try{accept(await getRows());}catch(e){if(!pending.some(p=>p.row[3]===person))throw e;}
  // Same transaction ID on retry; reducer ignores duplicate rows.
  const send=pending.filter(p=>p.row[3]===person&&Date.now()-p.last>30000).slice(0,12);
  for(const p of send){if(p.row[3]!==inspector())break;p.last=Date.now();persist();try{await post(p.row);}catch(e){break;}}
  if(send.length)accept(await getRows());
 }catch(e){error='Google Sheets unavailable — retrying automatically';}
 finally{working=false;render();markRead();}
}
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const active=()=>!!person&&$('inspectorChat')?.classList.contains('active')&&!document.hidden;
function unseen(st){const seen=st.reads.get(person)||new Set();return st.messages.filter(m=>m.who!==person&&!seen.has(m.id));}
function markRead(){
 if(!active()||!loaded||working)return;
 const st=state(),visible=new Set(st.messages.slice(-showCount).map(m=>m.id)),ids=unseen(st).filter(m=>visible.has(m.id)).map(m=>m.id);
 if(ids.length)queue('READ','-',ids.slice(0,100));
}
function render(){
 const tile=$('icTile');if(!tile)return;
 tile.hidden=!person;
 if(!person){$('icList').replaceChildren();return;}
 const st=state(),newMessages=unseen(st),ownPending=pending.filter(p=>p.row[3]===person);
 tile.textContent='💬 Inspector Chat'+(newMessages.length?' · '+newMessages.length+' new':'');
 tile.classList.toggle('icUnread',newMessages.length>0);
 $('icStatus').textContent=error||(ownPending.length?'Saving to Google Sheets…':working?'Refreshing…':loaded?'Google Sheets synced ✓':'Loading chat…');
 $('icSend').textContent=edit?'Save changes':'Send';
 $('icCancel').hidden=!edit;
 $('icOlder').hidden=st.messages.length<=showCount;
 const key=JSON.stringify([person,showCount,st.messages,[...newMessages.map(m=>m.id)],ownPending.map(p=>p.row[2])]);
 if(key===renderedKey)return;renderedKey=key;
 const list=$('icList'),nearEnd=list.scrollHeight-list.clientHeight-list.scrollTop<90,oldTop=list.scrollTop;
 list.replaceChildren();
 if(!st.messages.length)list.append(node('p',loaded?'No messages yet. Start the conversation.':'Loading messages…','icMeta'));
 const unreadIds=new Set(newMessages.map(m=>m.id));
 for(const m of st.messages.slice(-showCount)){
  const own=m.who===person,card=node('article',null,'icBubble'+(own?' icOwn':'')+(unreadIds.has(m.id)?' icNew':''));
  const dt=new Date(m.stamp.replace(/^utc:/,'')),time=isNaN(dt)?'':dt.toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short'});
  card.append(node('div',(labels[m.who]||m.who)+' · '+time+(m.edited?' · Edited':'')+(ownPending.some(p=>p.row[2]===m.id)?' · Saving…':''),'icMeta'),node('div',m.body,'icBody'));
  if(own){const actions=node('div',null,'icActions'),b=node('button','Edit'),d=node('button','Delete');b.type=d.type='button';
   b.onclick=()=>{edit=m.id;$('icText').value=m.body;render();$('icText').focus();};
   d.onclick=()=>{if(confirm('Delete this message for everyone?')){if(edit===m.id)clear();queue('DELETE',m.id,'');}};
   actions.append(b,d);card.append(actions);}
  list.append(card);
 }
 if(nearEnd)list.scrollTop=list.scrollHeight;else list.scrollTop=oldTop;
}
function clear(){edit='';$('icText').value='';render();}
function send(){
 if(!person||person!==inspector())return;
 const body=$('icText').value.trim();if(!body||body.length>2000)return;
 if(edit){const m=state().messages.find(x=>x.id===edit&&x.who===person);if(!m){clear();return;}}
 queue(edit?'EDIT':'SEND',edit||'msg:'+uid(),body);clear();
}
function checkPerson(){const who=inspector();if(who===person)return;person=who;edit='';renderedKey='';showCount=80;$('icText').value='';render();if(person)sync(true);}
function init(){
 const home=$('home'),machine=document.querySelector('.machine');if(!home||!machine||$('inspectorChat'))return;
 const style=node('style');style.textContent=
 '#icTile{display:block;width:100%;box-sizing:border-box;margin:10px 0;padding:13px;border:1px solid #52738b;border-radius:11px;background:#18334b;color:white;font-weight:800;font-size:16px}#icTile.icUnread{background:#ab3030;border-color:#ff9797}#icTile[hidden],#inspectorChat [hidden]{display:none!important}#inspectorChat .icHeader{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}#icList{max-height:50vh;min-height:110px;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:8px 3px;box-sizing:border-box}#inspectorChat .icBubble{align-self:flex-start;width:fit-content;max-width:88%;min-width:0;box-sizing:border-box;border:1px solid #45677e;border-radius:12px;background:#132e43;color:#fff;padding:10px;overflow-wrap:anywhere}#inspectorChat .icOwn{align-self:flex-end;background:#24495b}#inspectorChat .icNew{border-left:4px solid #ffaf42}#inspectorChat .icMeta{font-size:12px;color:#c1d2df;margin-bottom:5px}#inspectorChat .icBody{white-space:pre-wrap;font-size:15px}#inspectorChat .icActions{display:flex;gap:6px;margin-top:8px}#inspectorChat .icActions button{background:#17334a;color:white;border:1px solid #52738b;padding:6px 10px;border-radius:7px}#inspectorChat .icCompose{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:8px;margin-top:8px}#icText{min-height:56px;max-height:160px;resize:vertical;box-sizing:border-box;width:100%;margin:0;font-size:16px}#icSend{width:auto;min-width:70px;margin:0;padding:13px 10px}#icStatus{font-size:12px;min-height:18px;margin:8px 0;color:#b7cbd9}@media(max-width:480px){#icList{max-height:46vh}#inspectorChat .icBubble{max-width:94%}}';
 document.head.append(style);
 const tile=node('button','💬 Inspector Chat');tile.id='icTile';tile.type='button';tile.dataset.open='inspectorChat';
 home.insertBefore(tile,home.firstChild);
 const section=node('section');section.id='inspectorChat';section.className='section';
 section.innerHTML='<button class="backBtn" data-open="home">← Back</button><div class="icHeader"><h2>Inspector Chat</h2><button class="backBtn" id="icRefresh" type="button">Refresh</button></div><p class="icMeta">Shared with all inspectors</p><button class="backBtn" id="icOlder" type="button" hidden>Show older messages</button><div id="icList" role="log" aria-label="Inspector chat"></div><div class="icCompose"><textarea id="icText" class="field" rows="2" maxlength="2000" placeholder="Write a message…"></textarea><button id="icSend" class="btn" type="button">Send</button></div><button id="icCancel" class="backBtn" type="button" hidden>Cancel edit</button><p id="icStatus" role="status"></p>';
 machine.append(section);
 $('icSend').onclick=send;$('icCancel').onclick=clear;$('icRefresh').onclick=()=>sync(true);
 $('icOlder').onclick=()=>{showCount+=80;render();markRead();};
 tile.onclick=()=>{checkPerson();setTimeout(()=>{render();$('icList').scrollTop=$('icList').scrollHeight;markRead();sync(true);},0);};
 document.addEventListener('inspector-hub-login-change',checkPerson);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkPerson();sync(true);}});
 setInterval(()=>{checkPerson();sync();},3000);checkPerson();
}
if(document.readyState==='complete')init();else window.addEventListener('load',init);
})();