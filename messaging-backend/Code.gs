// Standalone Apps Script project; deploy separately from the existing Hub Sheets API.
const IM_USERS=['M Skinner','A Fairbairn','A Duncan'];
const IM_HEADER=['Message ID','Sender','Recipient','Created UTC','Body (JSON text)','Edited UTC','Deleted UTC'];
const IM_READ_HEADER=['Message ID','Inspector','Read UTC'];
function imHash(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(x=>('0'+(x&255).toString(16)).slice(-2)).join('');}
function imEqual(a,b){a=String(a||'');b=String(b||'');let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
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
function doGet(){return imJson({ok:false,error:'Use authenticated messaging requests.'});}
function doPost(e){
 let lock;
 try{
 if(!e||!e.postData||e.postData.contents.length>50000)imError('Invalid request.');
 const p=JSON.parse(e.postData.contents),actor=p.actor,code=p.code;
 if(!IM_USERS.includes(actor)||typeof code!=='string'||code.length>160)imError('Access denied.');
 const hash=PropertiesService.getScriptProperties().getProperty('IM_HASH_'+actor);
 if(!hash||!imEqual(hash,imHash(code)))imError('Access denied.');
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
 }else if(p.action!=='list')imError('Unknown action.');
 SpreadsheetApp.flush();
 return imJson({ok:true,messages:imList(ms,rs,actor)});
 }catch(err){
 const allowed=['Invalid request.','Access denied.','Messaging is busy. Retry.','Messaging has not been configured.','Invalid recipient.','Message ID already used.','Message not found.','Message has been deleted.','Invalid read request.','Invalid message ID.','Message must contain 1–2,000 characters.','Unknown action.'];
 return imJson({ok:false,error:allowed.includes(err.message)?err.message:'Messaging storage error. Retry.'});
 }finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
// Owner-only editor function. Creates/reuses a private spreadsheet, generates missing credentials.
// Run from Apps Script editor; never expose these codes in the repository or message history.
function setupInspectorMessaging(){
 const props=PropertiesService.getScriptProperties();
 if(!props.getProperty('IM_SPREADSHEET_ID')){
 const book=SpreadsheetApp.create('Inspector Hub — Private Messaging');
 props.setProperty('IM_SPREADSHEET_ID',book.getId());
 }
 imSheet('Inspector Messages',IM_HEADER);imSheet('Inspector Message Reads',IM_READ_HEADER);
 IM_USERS.forEach(actor=>{
 if(!props.getProperty('IM_HASH_'+actor)){
 const code=Utilities.getUuid()+'-'+Utilities.getUuid();
 props.setProperty('IM_HASH_'+actor,imHash(code));
 console.log(actor+': '+code);
 }
 });
 console.log('Messaging spreadsheet ID: '+props.getProperty('IM_SPREADSHEET_ID'));
}
// To rotate a code, delete only IM_HASH_<inspector> in Script Properties, then run setup again.
