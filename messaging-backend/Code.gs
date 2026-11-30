// Standalone Apps Script project; deploy separately from the existing Hub Sheets API.
const IM_USERS=['M Skinner','A Fairbairn','A Duncan'];
const IM_HEADER=['Message ID','Sender','Recipient','Created UTC','Body (JSON text)','Edited UTC','Deleted UTC'];
const IM_READ_HEADER=['Message ID','Inspector','Read UTC'];
function imHash(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(x=>('0'+(x&255).toString(16)).slice(-2)).join('');}
function imJson(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function imError(s){throw new Error(s);}
function imSheet(name,header){const id=PropertiesService.getScriptProperties().getProperty('IM_SPREADSHEET_ID');if(!id)imError('Messaging has not been configured.');const book=SpreadsheetApp.openById(id);let sheet=book.getSheetByName(name);if(!sheet){sheet=book.insertSheet(name);sheet.appendRow(header);sheet.setFrozenRows(1);}return sheet;}
function imRows(sheet){const n=sheet.getLastRow();return n<2?[]:sheet.getRange(2,1,n-1,sheet.getLastColumn()).getValues();}
function imVisible(r,actor){return !r[6]&&(r[2]==='group'||r[1]===actor||r[2]===actor);}
function imText(value){if(typeof value!=='string'||!value.trim()||value.length>2000)imError('Message must contain 1–2,000 characters.');return JSON.stringify(value.trim());}
function imID(id){if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))imError('Invalid message ID.');return id;}
function imList(ms,rs,actor){
 const read=new Set(imRows(rs).filter(r=>r[1]===actor).map(r=>String(r[0])));
 return imRows(ms).filter(r=>imVisible(r,actor)).map(r=>({id:String(r[0]),from:r[1],to:r[2],created:String(r[3]),text:JSON.parse(r[4]),edited:!!r[5],read:r[1]===actor||read.has(String(r[0]))}));
}
// Google verifies the inspector; no manually entered messaging PIN or password.
function imGoogleLogin(p,actor){
 const props=PropertiesService.getScriptProperties();
 const client=props.getProperty('IM_GOOGLE_CLIENT_ID'),secret=props.getProperty('IM_GOOGLE_CLIENT_SECRET'),origin=props.getProperty('IM_GOOGLE_ORIGIN');
 const expected=String(props.getProperty('IM_EMAIL_'+actor)||'').trim().toLowerCase();
 if(!client||!secret||!origin||!expected)imError('Messaging has not been configured.');
 if(typeof p.authorizationCode!=='string'||!p.authorizationCode||p.authorizationCode.length>4096)imError('Access denied.');
 const exchange=UrlFetchApp.fetch('https://oauth2.googleapis.com/token',{method:'post',payload:{code:p.authorizationCode,client_id:client,client_secret:secret,redirect_uri:origin,grant_type:'authorization_code'},muteHttpExceptions:true});
 if(exchange.getResponseCode()!==200)imError('Google sign-in failed. Try again.');
 const tokens=JSON.parse(exchange.getContentText());
 if(!tokens.access_token)imError('Google sign-in failed. Try again.');
 const user=UrlFetchApp.fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+tokens.access_token},muteHttpExceptions:true});
 if(user.getResponseCode()!==200)imError('Google sign-in failed. Try again.');
 const identity=JSON.parse(user.getContentText()),email=String(identity.email||'').toLowerCase();
 const subject=props.getProperty('IM_SUB_'+actor);
 // Workspace and Gmail addresses are authoritative; other accounts need an explicitly pinned subject.
 if(!identity.email_verified||!identity.sub||email!==expected||(subject?identity.sub!==subject:!(email.endsWith('@gmail.com')||String(identity.hd||'').toLowerCase()===email.split('@')[1])))imError('Google account does not match this inspector.');
 const session=Utilities.getUuid()+'-'+Utilities.getUuid(),expires=Date.now()+60*60*1000;
 CacheService.getScriptCache().put('im_session_'+imHash(session),JSON.stringify({actor,expires,email,sub:identity.sub}),3600);
 return {session,expires};
}
function imSession(p,actor){
 if(typeof p.session!=='string'||p.session.length>100||!p.session)imError('Session expired. Sign in again.');
 const value=CacheService.getScriptCache().get('im_session_'+imHash(p.session));
 if(!value)imError('Session expired. Sign in again.');
 const record=JSON.parse(value),props=PropertiesService.getScriptProperties();
 if(record.actor!==actor||record.expires<=Date.now()||record.email!==String(props.getProperty('IM_EMAIL_'+actor)||'').trim().toLowerCase()||(props.getProperty('IM_SUB_'+actor)&&record.sub!==props.getProperty('IM_SUB_'+actor)))imError('Session expired. Sign in again.');
}
function doGet(){return imJson({ok:false,error:'Use authenticated messaging requests.'});}
function doPost(e){
 let lock;
 try{
 if(!e||!e.postData||e.postData.contents.length>50000)imError('Invalid request.');
 const p=JSON.parse(e.postData.contents),actor=p.actor;
 if(!IM_USERS.includes(actor))imError('Access denied.');
 const login=p.action==='login'?imGoogleLogin(p,actor):null;
 if(!login)imSession(p,actor);
 if(p.action==='logout'){CacheService.getScriptCache().remove('im_session_'+imHash(p.session));return imJson({ok:true});}
 lock=LockService.getScriptLock();if(!lock.tryLock(15000))imError('Messaging is busy. Retry.');
 const ms=imSheet('Inspector Messages',IM_HEADER),rs=imSheet('Inspector Message Reads',IM_READ_HEADER),now=new Date().toISOString();
 const rows=imRows(ms);
 if(p.action==='send'){
 const id=imID(p.id),body=imText(p.text);
 if(p.to!=='group'&&(!IM_USERS.includes(p.to)||p.to===actor))imError('Invalid recipient.');
 const prior=rows.find(r=>String(r[0])===id);
 if(prior){if(prior[1]!==actor||prior[2]!==p.to||prior[4]!==body||prior[6])imError('Message ID already used.');}
 else ms.appendRow([id,actor,p.to,now,body,'','']);
 }else if(p.action==='edit'||p.action==='delete'){
 const id=imID(p.id),i=rows.findIndex(r=>String(r[0])===id);
 if(i<0||rows[i][1]!==actor)imError('Message not found.');
 const r=rows[i];
 if(p.action==='edit'){
 if(r[6])imError('Message has been deleted.');
 const body=imText(p.text);
 if(r[4]!==body){ms.getRange(i+2,5,1,2).setValues([[body,now]]);}
 }else if(!r[6]){
 // Tombstone prevents a retried send from restoring a deleted message.
 ms.getRange(i+2,5,1,3).setValues([['',r[5]||'',now]]);
 }
 }else if(p.action==='read'){
 if(!Array.isArray(p.ids)||p.ids.length>1000)imError('Invalid read request.');
 const requested=new Set(p.ids.map(imID)),already=new Set(imRows(rs).filter(r=>r[1]===actor).map(r=>String(r[0])));
 const add=rows.filter(r=>requested.has(String(r[0]))&&imVisible(r,actor)&&r[1]!==actor&&!already.has(String(r[0]))).map(r=>[String(r[0]),actor,now]);
 if(add.length)rs.getRange(rs.getLastRow()+1,1,add.length,3).setValues(add);
 }else if(p.action!=='list'&&p.action!=='login')imError('Unknown action.');
 SpreadsheetApp.flush();
 return imJson({ok:true,messages:imList(ms,rs,actor),...(login||{})});
 }catch(err){
 const allowed=['Session expired. Sign in again.','Google sign-in failed. Try again.','Google account does not match this inspector.','Invalid request.','Access denied.','Messaging is busy. Retry.','Messaging has not been configured.','Invalid recipient.','Message ID already used.','Message not found.','Message has been deleted.','Invalid read request.','Invalid message ID.','Message must contain 1–2,000 characters.','Unknown action.'];
 return imJson({ok:false,error:allowed.includes(err.message)?err.message:'Messaging storage error. Retry.'});
 }finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
// Owner-only editor function. Creates/reuses a private spreadsheet.
// Run from Apps Script editor; never expose these codes in the repository or message history.
function setupInspectorMessaging(){
 const props=PropertiesService.getScriptProperties();
 if(!props.getProperty('IM_SPREADSHEET_ID')){
 const book=SpreadsheetApp.create('Inspector Hub — Private Messaging');
 props.setProperty('IM_SPREADSHEET_ID',book.getId());
 }
 imSheet('Inspector Messages',IM_HEADER);imSheet('Inspector Message Reads',IM_READ_HEADER);
 console.log('Messaging spreadsheet ID: '+props.getProperty('IM_SPREADSHEET_ID'));
}
// Configure IM_GOOGLE_CLIENT_ID, IM_GOOGLE_CLIENT_SECRET, IM_GOOGLE_ORIGIN and IM_EMAIL_<inspector> in Script Properties.
