(function(){
'use strict';
const $=id=>document.getElementById(id), M=window.InspectorCoverageModel;
if(!M)return;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>c==='&'?'&amp;':c==='<'?'&lt;':c==='>'?'&gt;':c==='"'?'&quot;':'&#39;');
const today=()=>M.date(new Date()),clock=()=>new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});
let filter='all',editing='',lastRefresh=0,refreshing=null;
const coverageAreaKey='inspectorCoverageAreaFilterV1';
let areaFilter='all';
try{const saved=localStorage.getItem(coverageAreaKey);if(['all','fife','strathtay'].includes(saved))areaFilter=saved;}catch(err){}
const coverageSortKey='inspectorCoverageSortOrderV1';
let sortOrder='recent';
try{const stored=localStorage.getItem(coverageSortKey);if(['recent','oldest','service'].includes(stored))sortOrder=stored;}catch(e){}

function coverageInspectorArea(){
 let name='';
 try{name=typeof getInspector==='function'?getInspector():localStorage.getItem('activeInspector')||'';}catch(err){}
 const norm=String(name||'').toLowerCase().trim().replace(/\./g,'').replace(/\s+/g,' ');
 if(['m skinner','michael skinner','a fairbairn','drew fairbairn'].includes(norm))return 'fife';
 if(['a duncan','ali duncan','alan duncan'].includes(norm))return 'strathtay';
 return 'all';
}
// Apply this when opening Service Coverage and when the inspector changes.
// Manual filtering remains available until the next visit.
function applyInspectorCoverageDefaults(){
 areaFilter=coverageInspectorArea();
 sortOrder='oldest';
 filter='all';
 const from=$('sctFrom'),to=$('sctTo'),sort=$('sctSort');
 if(from)from.value='';
 if(to)to.value='';
 if(sort)sort.value=sortOrder;
 try{
  localStorage.setItem(coverageAreaKey,areaFilter);
  localStorage.setItem(coverageSortKey,sortOrder);
 }catch(err){}
 render();
}


// Coverage-only advisory; service codes and Google Sheets matching remain unchanged.
// Coverage-only timetable advisory based on published operator timetable summaries.
// These are informational labels, never part of the service ID or Google Sheets rows.
// Timetable annotations only; never alter service codes or cloud records.
// Show exact departure times only where corroborated by published timetable data.
// Coverage-only, source-checked service notes. Do not infer operating windows.
// 7D: Stagecoach published timetable; 41A: Stagecoach timetable effective 24 Nov 2025.
// Published Stagecoach East Scotland first-departure overview; checked 2 November 2026.
// Data is presentation-only. Never changes check-sheet services or Google Sheets matching.
// A first departure is for the route as a whole, not a particular boarding stop.
// Values can differ on weekends, school holidays or service-change dates.
const firstDepartureRows=[["b1l131tj","1","Dunfermline James Street E - Dunfermline James Street E","05:45","NoSun"],["b5peres","1","Perth Mill Street A - Perth South Street M","05:25",""],["b4orfws","1A","Dunfermline James Street E - Dunfermline James Street E","05:44","NoSun"],["b1qmo05o","1A","Perth Mill Street A - Perth Mill Street A","18:20",""],["b15gy5qi","2","Dunfermline James Street A - Dunfermline James Street A","06:08","NoSun"],["b1slm4av","2","Perth - Letham & Tulloch","06:05",""],["b1iivzpb","2A","Dunfermline James Street A - Dunfermline James Street A","06:12","NoSun"],["be2ktaf","2A","Perth Mill Street B - Perth Mill Street B","18:50",""],["b7zn6yo","3","Dunfermline bus station - Townhill turning circle","06:19","NoSun"],["b15te0z7","3","Perth Kinnoull Street H - Perth South Street O","08:55","NoSun"],["bhhu8f2","3A","Perth Kinnoull Street H - Perth Kinnoull Street H","09:55","NoSun"],["b4rmcgz","4","Dunfermline Bus Station 10 - Blairhall Houldsworth Street","05:15","NoSun"],["b1swh4sv","4","Perth - Bertha Park","07:54","NoSun"],["b1pklwmq","4A","Dunfermline Bus Station 10 - Steelend Turning Circle","05:45","NoSun"],["b1mi4w4t","4B","Halbeath Fife Leisure Park - Blairhall Houldsworth Street","18:45",""],["b1062tdq","4C","Halbeath Fife Leisure Park - Blairhall Houldsworth Street","22:15",""],["b10faasi","5","Perth Mill Street F - Perth Mill Street A","07:40","NoSun"],["b134a7xr","6","Crombie Ordnance Road Turning Circle - Dunfermline Bus Station","07:10","NoSun"],["bnl5bb2","6","Perth - Craigie and Moncrieffe","07:10","NoSun"],["b1jddyoe","6A","Ferrytoll Park & Ride 1 - Steelend Turning Circle","19:06",""],["bnkudmn","7","Dunfermline bus station - Kirkcaldy bus station - Leven bus station","04:56",""],["b10irq09","7","Perth Mill Street D - Perth Mill Street D","06:16","NoSun"],["b11eh1ic","7A","Dunfermline bus station - Kirkcaldy bus station - Leven bus station","05:15",""],["b16rru10","7A","Perth South Street M - Perth Mill Street D","07:31",""],["bheb6m3","7B","Kelty Westcroft Way - Dalgety Bay Shopping Centre","05:18","NoSun"],["bzz92sd","7B","Perth Mill Street D - Perth South Street M","18:00","NoSun"],["b16rsq5b","7C","Broxden Park & Ride to Perth City Centre","10:00","Sun"],["b1fuj1fr","7C","Kelty Westcroft Way - Dalgety Bay Parish Church","05:48","NoSun"],["b1hst4l0","7D","Kelty Keltyhill Avenue - North Queensferry Battery Road Turning Circle","18:45","Sun07:40"],["bqpcb44","X7","Montrose High Street - Dundee bus station - Invergowrie","05:00",""],["b1euvqkz","8","Dunfermline Bus Station 11 - High Valleyfield Health Centre","05:37","NoSun"],["b1vpm6l0","8","Perth Mill Street C - Perth Mill Street C","06:50",""],["b1khx9vt","8A","Dunfermline Bus Station 11 - Alloa Shillinghill 1","05:17",""],["bfdz2gm","8S","Perth Mill Street C - Perth South Street M","08:15","MF"],["b611i2v","9","North Muirton - Perth city centre","05:15",""],["bjtdj84","11","Perth Kinnoull Street H - Perth South Street O","07:02","NoSun"],["bswjygt","11A","Perth South Street O - Perth Kinnoull Street H","11:45","Sun"],["bhayp37","11S","Oakbank Community Centre - Oakbank Community Centre","07:49","MF"],["b1shipon","12","Gannochy or MRH - Viewlands","09:18","NoSun"],["b1k0aiym","13","Perth Scott Street V - East Huntingtower Dobbies Garden Centre","09:30","NoSun"],["b1vc2jlk","13A","Perth Kinnoull Street T - East Huntingtower Dobbies Garden Centre","09:15","NoSun"],["btqf2vi","14","Perth Kinnoull Street T - Pitcairngreen Hotel","07:00","NoSun"],["bmvt0ll","14A","Kirkcaldy bus station - Chapel Fife Central Retail Park","18:40",""],["bami81t","14A","Perth Kinnoull Street T - Pitcairngreen Hotel","08:07","NoSun"],["bcxrrv","15","Perth - Crieff - St Fillans","04:57",""],["b1lscvxq","15A","Perth - Crieff - Stirling","06:35",""],["b1mk2q2s","16","Perth Mill Street F - Dundee City Centre Bus Station","05:38","NoSun"],["b1yw6i2e","16B","Perth Mill Street F - Dundee City Centre Bus Station","18:35",""],["b1pxihjp","17","Perth - Auchterarder","06:47",""],["by1nfbl","19","Rosyth - Dunfermline - Ballingry","04:20",""],["b176pxdu","20","Dundee City Centre Seagate Bus Station 1 - Kirriemuir High Street","05:47",""],["b1l82abg","20C","Dundee City Centre Seagate Bus Station 1 - Glamis Castle","11:00","Sun"],["b1y89485","21","Forfar Royal Bank of Scotland - Stracathro Porter's Lodge","06:00","NoSun"],["b1ocwxuj","21A","Forfar East High Street - Stracathro Hospital","06:13",""],["b1ccrokz","21B","Forfar Royal Bank of Scotland - Stracathro Porter's Lodge","07:20","MF"],["b1umyamf","21D","Dundee City Centre Seagate Bus Station 1 - Forfar Royal Bank of Scotland","08:05","MF"],["b1bf78gi","22","Dundee City Centre Seagate Bus Station 1 - Kirriemuir Bank Street","08:45","NoSun"],["babkb8p","22D","Dundee bus station - Glamis - Kirriemuir Square","07:33","MF"],["b7glq3n","X22","Dunfermline Bus Station - Stirling Bus Station","06:45",""],["b1apx714","23","Perth - Aberfeldy via Inveralmond and Dunkeld","05:45",""],["b1xg98ev","23A","Perth - Aberfeldy via Stanley and Waterloo","22:45","Sat"],["b1c3soii","23X","Aberfeldy - Birnam - Luncarty - Inveralmond","00:14","Sat"],["b16xrp19","24","Ballinluig - Pitlochry","06:40","NoSun"],["b6484gn","X24","Glasgow - Dunfermline - Glenrothes - St Andrews","04:40",""],["b1kxphal","X24A","Glasgow - Dunfermline - Kirkcaldy - Glenrothes","21:00",""],["b1coc22u","27","Kirriemuir High Street - Arbroath Bus Station","06:15",""],["b1xwipk3","27","Perth Mill Street F - Pitlochry West End Car Park","06:25","Sat"],["buc1uca","27B","Forfar Community Campus - Arbroath Bus Station","15:55","MonThu"],["b12bc03l","27X","Inveralmond Bus Depot - Ballinluig Tulliemet Road End","06:00","NoSun"],["b8hi110","X27","Glasgow Buchanan bus station - Kirkcaldy - Leven","04:25",""],["b1m8lmrx","28","Queen Margaret Hospital - Dunfermline - Falkirk Vicar Street","05:33","NoSun"],["b1bbnggo","30","Arbroath bus station - Westway - Montrose/Brechin - Stracathro Hospital","05:50",""],["b1snaorg","30A","Arbroath Bus Station 2 - Edzell Panmure Arms","07:07",""],["bfwul7u","30B","Arbroath Bus Station 2 - Stracathro Porter's Lodge","18:45",""],["b16bvjzr","30C","Arbroath Bus Station 2 - Warddykes Brothock Way Terminus","14:15","MF"],["b18vtwd6","32","Kirkcaldy Bus Station 6 - Glenrothes Bus Station","05:42","NoSun"],["bvuvboj","32A","Kirkcaldy Bus Station 6 - Glenrothes Bus Station","18:15",""],["b1y91inf","33","Arbroath Bus Station 2 - Midgrip Inverarity Crescent","07:51","MF"],["b1l9n26s","33","Kirkcaldy Bus Station 10 - Dunfermline Bus Station","05:56",""],["b1b3zknr","33A","Kirkcaldy - Dunfermline via Cowdenbeath and Kelty","18:35",""],["b1dhhap8","34","Kirkcaldy Bus Station 7 - Kirkcaldy Bus Station","07:10",""],["bojmql6","34","Perth Mill Street E - Dunkeld North Car Park","06:09",""],["b1btzj3f","34A","Kirkcaldy Bus Station 7 - Kirkcaldy Bus Station","06:10",""],["b1mewbwj","34A","Perth Mill Street E - Dunkeld North Car Park","09:25",""],["b8703um","34B","Kirkcaldy Bus Station 7 - Kirkcaldy Bus Station","07:45","MF"],["bg06wha","34C","Perth Mill Street E - Spittalfield","08:50","Sun"],["b1e7rejo","35","Kirkcaldy Bus Station 8 - Chapel Glen Bruar Place","06:19","NoSun"],["b1twxkqx","35A","Kirkcaldy Bus Station 8 - Chapel Glen Bruar Place","17:50",""],["bctjzah","36","Glenrothes bus station - Newburgh High Street","07:02","NoSat"],["bphegz5","37","Kirkcaldy Bus Station 11 - Glenrothes Bus Station","06:27",""],["b4ubhu4","37A","Kirkcaldy Bus Station 11 - Glenrothes Bus Station","07:10",""],["b1tnmrr5","38","Glenrothes circular via Auchmuty and Pitteuchar","07:50","NoSun"],["b8l6ynp","39","Kirkcaldy Bus Station 12 - Newcastle Rosemount Road","05:40",""],["buf7qsp","39A","Kirkcaldy Bus Station 12 - Leslie Allan Street","06:52","NoSun"],["bq5t7ky","39B","Kirkcaldy Bus Station 12 - Leslie Allan Street","19:04",""],["brr01mk","40","Arbroath bus station - Brechin - Stracathro Hospital","07:30","NoSun"],["b1karrcq","40","Glenrothes bus station - Cupar - Dundee bus station","06:25",""],["b1qycmmj","41","Kirkcaldy / Leven - Cupar - Dundee","19:31",""],["bw0q9ij","41A","Dundee - Cupar - Leven","22:45","Sun22:17"],["b1aoj8yx","41B","Leven - Cupar - Dundee","18:55",""],["b1bz83l7","42","Hospitalfield - Arbroath bus station","10:15","Sun"],["bid8dlu","42","Tayport - Dundee city centre","06:38","NoSun"],["b1qwemqn","43","Methil Toll Bar - Whitehill Turning Circle","06:11",""],["b1yoh4qg","43A","Methilhill Grieve Street - Whitehill Turning Circle","06:38","NoSun"],["byuugyr","44","Leven Bus Station 6 - Glenrothes Bus Station","06:50","NoSun"],["bl0v9ew","44A","Leven Bus Station 6 - Glenrothes Bus Station","18:38",""],["b18dk4ni","44B","Leven Bus Station 6 - Viewfield Adam Smith College","07:57","MF"],["b1kqpv5o","46","Kirkcaldy - Leven - Dundee","06:05","NoSun"],["br563wp","47","Ferryden Inchbrayock Road - Midgrip Inverarity Crescent","08:03",""],["baefvip","47A","Hillhead of Hedderwick - Montrose Academy","07:53","MF"],["b98x550","47A","Leven - Cameron Bridge - Muiredge roundabout","19:58",""],["bkimvzy","47B","Ferryden Pier - Midgrip Inverarity Crescent","08:18","MF"],["b19d5sn3","48","Leven Bus Station 7 - Leven Bus Station","05:07",""],["b1o6ulko","49","Leven bus station - Kennoway - Cameron Bridge","05:05",""],["b1r5b4ki","51","Abernyte - Perth PRI","09:22","TueThu"],["b190y6ly","X51","Dunfermline bus station - Livingston bus terminal","07:40",""],["b1jwghux","52","Montrose Forties Road - Montrose Forties Road","08:42","NoSun"],["bqaqfav","X55","Edinburgh bus station - Dunfermline bus station","00:15",""],["b1o82xbi","56","Kinross Park and Ride - Perth Bus Station","09:30","NoSun"],["biku3mp","56A","Abernethy - Bridge of Earn - Perth","19:40","NoSun"],["b1n458bo","56B","Kinross Park and Ride - Perth Bus Station","08:56","Sun"],["bkpbm4c","57","Dundee - Blairgowrie - Perth South Street","05:35",""],["bxa77wr","57A","Dundee - Blairgowrie - Perth Bus Station","06:30",""],["b1i256jb","57U","Dundee - Blairgowrie - Perth","07:41","MF"],["b11gysk9","X57","Edinburgh bus station - Halbeath Park & Ride","06:45",""],["b12lvi3x","58","Blairgowrie Wellmeadow C - Perth Royal Infirmary","09:00",""],["b1943rlo","58A","Blairgowrie Wellmeadow C - Viewlands Academy","07:45","NoSun"],["brllg5n","X58","Edinburgh - Dalgety Bay - Kirkcaldy - Leven - St Andrews","04:55",""],["b1xnxgtm","59","Dundee - Blairgowrie","06:40",""],["b1uzhbxb","59","Glenrothes Bus Station 5 - St Andrews Bus Station","20:00","NoSun"],["b174zaw3","X59","Edinburgh - Halbeath - Glenrothes - Cupar - St Andrews","04:55",""],["bq5mmt4","X59A","Edinburgh - Halbeath - Glenrothes - Cupar - St Andrews","06:04",""],["b1e22fvz","60","Blairgowrie - Dunkeld North Car Park","10:55","TueThu"],["bf89ncb","X61","Edinburgh - Halbeath - Kirkcaldy - Leven - Anstruther - St Andrews","05:25",""],["b1xc01hk","63","Blairgowrie Town Service","09:01","NoSun"],["bwftpm8","65","Perth - Newburgh","06:06",""],["b10m58uh","70","Inveralmond - Perth - Bertha Park","04:58","NoSun"],["bi7xhu","71","Blairgowrie - Tarvie","06:55","NoSun"],["b1p3aamp","72","Arbroath - Dundee - Ninewells Hospital","05:10","NoSun"],["b1v15qod","73","Carnoustie Westhaven Park - Arbroath - Dundee Whitehall Street","04:42",""],["b1ximkzz","74","Shanwell circular via Carnoustie, Ethiebeaton Park and Monifieth","07:12","NoSun"],["bz5uj5j","74B","Ethiebeaton Park - Dundee Whitehall Street","19:05",""],["b5thbxm","75","Arbroath circular via Kirkton and Timmergreens","06:45","NoSun"],["b4s45nt","75A","Arbroath circular via Kirkton and Timmergreens","18:18",""],["bpwz62i","76","Arbroath Bus Station 4 circular","07:45","NoSun"],["bn5vdil","76A","Arbroath Bus Station 4 circular","07:17",""],["bxnwgrg","81","Dunfermline Bus Station 13 circular","18:45",""],["bj8dsmj","81A","Dunfermline Bus Station 13 circular","19:15",""],["b1d99a1d","82","Dunfermline Bus Station 13 circular","18:30",""],["b4cm4fo","82A","Dunfermline Bus Station 13 circular","19:00",""],["b1jb4w06","83","Dunfermline - Duloch Park - Dalgety Bay - St Davids Harbour","18:51",""],["bkahtja","83","House of Bruar - Aberfeldy","11:03","Sun"],["bo46wfs","87","Wellwood - Dunfermline - Duloch Park - Dalgety Bay - Inverkeithing","06:20","NoSun"],["b1h6q9zh","88","North Queensferry - Ferrytoll - Inverkeithing","09:25","NoSun"],["b1a3mu0","88A","Kincardine High Street - Inverkeithing Railway Station","05:45","NoSun"],["b17lwx6g","90","St Andrews Bus Station 4 circular","07:10","NoSun"],["b2ve97r","90A","St Andrews Bus Station 4 circular","07:25","NoSun"],["b3svnfq","90B","St Andrews Bus Station 4 circular","08:45",""],["b1y2n1b1","90C","St Andrews Bus Station 4 circular","06:30","NoSun"],["b7lfmv3","91","St Andrews Bus Station 4 circular","05:25",""],["b19fsbli","91A","St Andrews Bus Station 4 circular","06:05",""],["b1l7wjb2","95","Leven - Anstruther - St Andrews","04:35",""],["b1s6wwjk","99","St Andrews - Dundee City Centre","05:00",""],["b1r0ckof","99S","St Andrews - Dundee bus station","00:30","MonThu"],["bpbi9k9","201","Glenrothes Queensway - Milnathort - Kinross","08:20","NoSun"],["b1guhw7u","395","Leven Bus Station 2 - Anstruther Waid Community Campus","07:50","MF"],["b9nm7wa","747","Halbeath P&R - Edinburgh Airport","00:20",""],["b7sm8c6","787","Edinburgh Airport - Halbeath - Kinross - Cupar - St Andrews","00:45",""],["b1goxw7t","815","Crieff - Comrie - St Fillans","08:25","MF"],["b1pccxt4","857","Blairgowrie - Meigle","08:00","MF"]];
const firstDepartureById=new Map(firstDepartureRows.map(r=>[r[0],r]));
const firstDepartureByCode=new Map();
firstDepartureRows.forEach(r=>{const code=r[1].toUpperCase();if(!firstDepartureByCode.has(code))firstDepartureByCode.set(code,[]);firstDepartureByCode.get(code).push(r);});
function timetableFirst(s){
 let found=firstDepartureById.get(s.id);
 if(!found){
  const options=firstDepartureByCode.get(String(s.code||'').toUpperCase().trim())||[];
  if(options.length===1)found=options[0];
  else{
   const normalise=t=>String(t||'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
   const route=normalise(s.route);
   const exact=options.filter(r=>normalise(r[2])===route);
   if(exact.length===1)found=exact[0];
   else{
    const a=route.split(' ').slice(0,2).join(' ');
    const same=options.filter(r=>a&&normalise(r[2]).startsWith(a));
    if(same.length===1)found=same[0];
   }
  }
 }
 if(!found)return {text:'First bus not verified',valid:false};
 const first=found[3],flag=found[4];
 if(first==='TBD')return {text:'No current timetable located',valid:false};
 if(first==='24h')return {text:'Runs 24 hours',valid:true};
 if(!/^\d{2}:\d{2}$/.test(first))return {text:'First bus not verified',valid:false};
 const days={NoSun:'Mon–Sat',MF:'Mon–Fri',Sun:'Sunday',Sat:'Saturday',MonThu:'Mon–Thu',TueThu:'Tue & Thu',NoSat:'Not Saturdays'}[flag]||'';
 const extra=flag==='Sun07:40'?' · Sunday 07:40':flag==='Sun22:17'?' · Sunday 22:17':'';
 return {text:'First bus '+first+(days?' · '+days:'')+extra,valid:true};
}
// Individual timetable URLs from Stagecoach East Scotland's published route index.
// Matched to the stable service ID, not only the route number (which may repeat by area).
// Empty URL means no timetable has been located, never fabricate a route link.
const timetableLinks=new Map([["b1l131tj","https://bustimes.org/services/1-east-baldridge-or-townhill-fife-leisure-park"],["b5peres","https://bustimes.org/services/1-perth-letham-tulloch"],["b4orfws","https://bustimes.org/services/1a-east-baldridge-or-townhill-fife-leisure-park"],["b1qmo05o","https://bustimes.org/services/1a-perth-letham-tulloch"],["b15gy5qi","https://bustimes.org/services/2-east-baldridge-or-townhill-fife-leisure-park"],["b1slm4av","https://bustimes.org/services/2-perth-letham-tulloch"],["b1iivzpb","https://bustimes.org/services/2a-east-baldridge-or-townhill-fife-leisure-park"],["be2ktaf","https://bustimes.org/services/2a-perth-letham-tulloch"],["b7zn6yo","https://bustimes.org/services/3-townhill-duloch-park"],["b15te0z7","https://bustimes.org/services/3-perth-scone-old-scone"],["bhhu8f2","https://bustimes.org/services/3a-perth-scone-old-scone"],["b4rmcgz","https://bustimes.org/services/4-dunfermline-blairhall"],["b1swh4sv","https://bustimes.org/services/4-perth-bertha-park"],["b1pklwmq","https://bustimes.org/services/4a-dunfermline-blairhall"],["b1mi4w4t","https://bustimes.org/services/4b-dunfermline-blairhall-or-steelend"],["b1062tdq","https://bustimes.org/services/4c-dunfermline-blairhall-or-steelend"],["b10faasi","https://bustimes.org/services/5-perth-craigie-and-moncrieffe"],["b134a7xr","https://bustimes.org/services/6-steelend-or-dunfermline-crombie-or-rosyth"],["bnl5bb2","https://bustimes.org/services/6-perth-craigie-and-moncrieffe"],["b1jddyoe","https://bustimes.org/services/6a-steelend-or-dunfermline-crombie-or-rosyth"],["bnkudmn","https://bustimes.org/services/7-dunfermline-leven"],["b10irq09","https://bustimes.org/services/7-scone-pr-hillend"],["b11eh1ic","https://bustimes.org/services/7a-dunfermline-bus-station-leven-bus-station"],["b16rru10","https://bustimes.org/services/7a-scone-pr-hillend"],["bheb6m3","https://bustimes.org/services/7b-kelty-dalgety-bay"],["bzz92sd","https://bustimes.org/services/7b-scone-pr-hillend"],["b16rsq5b","https://bustimes.org/services/7c-scone-pr-hillend"],["b1fuj1fr","https://bustimes.org/services/7c-kelty-dalgety-bay-or-north-queensferry"],["b1hst4l0","https://bustimes.org/services/7d-kelty-dalgety-bay"],["bqpcb44","https://bustimes.org/services/x7-aberdeen-perth-pri"],["b1euvqkz","https://bustimes.org/services/8-dunfermline-culross-or-alloa"],["b1vpm6l0","https://bustimes.org/services/8-perth-mill-street-c-perth-mill-street-c"],["b1khx9vt","https://bustimes.org/services/8a-dunfermline-alloa-or-falkirk"],["bfdz2gm","https://bustimes.org/services/8-perth-mill-street-hillend"],["b611i2v","https://bustimes.org/services/9-north-muirton-perth-city-centre"],["bjtdj84","https://bustimes.org/services/11-perth-kinnoull-hill"],["bswjygt","https://bustimes.org/services/11a-perth-kinnoull-hill"],["bhayp37","https://bustimes.org/services/11s-perth-kinnoull-hill"],["b1shipon","https://bustimes.org/services/12-gannochy-or-mrh-viewlands"],["b1k0aiym","https://bustimes.org/services/13-perth-huntingtower-park"],["b1vc2jlk","https://bustimes.org/services/13a-perth-huntingtower-park"],["btqf2vi","https://bustimes.org/services/14-perth-pitcairngreen"],["bmvt0ll","https://bustimes.org/services/14a-kirkcaldy-bus-station-dunnikier-estate"],["bami81t","https://bustimes.org/services/14a-perth-pitcairngreen"],["bcxrrv","https://bustimes.org/services/15-perth-stirling-or-st-fillans"],["b1lscvxq","https://bustimes.org/services/15a-perth-stirling-or-st-fillans"],["b1mk2q2s","https://bustimes.org/services/16-dundee-perth"],["b1yw6i2e","https://bustimes.org/services/16b-dundee-perth"],["b1pxihjp","https://bustimes.org/services/17-perth-auchterarder"],["by1nfbl","https://bustimes.org/services/19-rosyth-ballingry"],["b176pxdu","https://bustimes.org/services/20-dundee-kirriemuir-or-edzell"],["b1l82abg","https://bustimes.org/services/20c-dundee-kirriemuir-or-edzell"],["b1y89485","https://bustimes.org/services/21-dundee-kirriemuir-or-edzell"],["b1ocwxuj","https://bustimes.org/services/21a-dundee-kirriemuir-or-edzell"],["b1ccrokz","https://bustimes.org/services/21b-dundee-kirriemuir-or-edzell"],["b1umyamf","https://bustimes.org/services/21d-dundee-kirriemuir-or-edzell"],["b1bf78gi","https://bustimes.org/services/22-dundee-bus-station-kirriemuir-square"],["babkb8p","https://bustimes.org/services/22d-dundee-bus-station-kirriemuir-square"],["b7glq3n","https://bustimes.org/services/x22-dunfermline-bus-station-stirling-bus-station"],["b1apx714","https://bustimes.org/services/23-perth-aberfeldy-or-pitlochry"],["b1xg98ev","https://bustimes.org/services/23a-perth-aberfeldy-or-pitlochry"],["b1c3soii","https://bustimes.org/services/23x-perth-aberfeldy-or-pitlochry"],["b16xrp19","https://bustimes.org/services/24-ballinluig-pitlochry"],["b6484gn","https://bustimes.org/services/x24-glasgow-st-andrews"],["b1kxphal","https://bustimes.org/services/x24-glasgow-st-andrews"],["b1coc22u","https://bustimes.org/services/27-forfar-east-high-street-arbroath-bus-station"],["b1xwipk3","https://bustimes.org/services/27-perth-aberfeldy-or-pitlochry"],["buc1uca","https://bustimes.org/services/27b-forfar-east-high-street-arbroath-bus-station"],["b12bc03l","https://bustimes.org/services/27x-perth-aberfeldy-or-pitlochry"],["b8hi110","https://bustimes.org/services/x27-glasgow-st-andrews-or-dundee"],["b1m8lmrx","https://bustimes.org/services/28-queen-margaret-hospital-falkirk-bus-station"],["b1bbnggo","https://bustimes.org/services/30-arbroath-bus-station-montrose-stracathro-hospit"],["b1snaorg","https://bustimes.org/services/30a-arbroath-stracathro"],["bfwul7u","https://bustimes.org/services/30b-arbroath-bus-station-montrose-stracathro-hospi"],["b16bvjzr","https://bustimes.org/services/30c-arbroath-bus-station-montrose-stracathro-hospi"],["b18vtwd6","https://bustimes.org/services/32-kirkcaldy-glenrothes"],["bvuvboj","https://bustimes.org/services/32a-kirkcaldy-glenrothes"],["b1y91inf","https://bustimes.org/services/33-arbroath-bus-station-montrose-stracathro-hospit"],["b1l9n26s","https://bustimes.org/services/33-kirkcaldy-dunfermline"],["b1b3zknr","https://bustimes.org/services/33a-kirkcaldy-dunfermline"],["b1dhhap8","https://bustimes.org/services/34-kirkcaldy-bus-station-kirkcaldy-retail-park"],["bojmql6","https://bustimes.org/services/34-perth-spittalfield-or-blairgowrie"],["b1btzj3f","https://bustimes.org/services/34a-kirkcaldy-bus-station-kirkcaldy-retail-park"],["b1mewbwj","https://bustimes.org/services/34a-perth-spittalfield-or-blairgowrie"],["b8703um","https://bustimes.org/services/34b-kirkcaldy-bus-station-7-kirkcaldy-bus-station"],["bg06wha","https://bustimes.org/services/34c-perth-spittalfield-or-blairgowrie"],["b1e7rejo","https://bustimes.org/services/35-kirkcaldy-glen-bruar"],["b1twxkqx","https://bustimes.org/services/35a-kirkcaldy-bus-station-8-chapel-glen-bruar-plac"],["bctjzah","https://bustimes.org/services/36-glenrothes-bus-station-perth-bus-station"],["bphegz5","https://bustimes.org/services/37-kirkcaldy-bus-station-glenrothes-bus-station"],["b4ubhu4","https://bustimes.org/services/37a-kirkcaldy-bus-station-glenrothes-bus-station"],["b1tnmrr5","https://bustimes.org/services/38-glenrothes-bus-station-stenton"],["b8l6ynp","https://bustimes.org/services/39-kirkcaldy-glenrothes-newcastle"],["buf7qsp","https://bustimes.org/services/39a-kirkcaldy-leslie"],["bq5t7ky","https://bustimes.org/services/39b-kirkcaldy-bus-station-12-leslie-allan-street"],["brr01mk","https://bustimes.org/services/40-arbroath-bus-station-montrose-stracathro-hospit"],["b1karrcq","https://bustimes.org/services/40-glenrothes-bus-station-glenrothes-asda"],["b1qycmmj","https://bustimes.org/services/41-kirkcaldy-or-leven-cupar"],["bw0q9ij","https://bustimes.org/services/41a-kirkcaldy-or-leven-cupar"],["b1aoj8yx","https://bustimes.org/services/41b-kirkcaldy-or-leven-cupar"],["b1bz83l7","https://bustimes.org/services/42-hospitalfield-arbroath-bus-station"],["bid8dlu","https://bustimes.org/services/42-st-andrews-bus-station-dundee-city-centre"],["b1qwemqn","https://bustimes.org/services/43-leven-glenrothes"],["b1yoh4qg","https://bustimes.org/services/43a-leven-glenrothes-whitehill"],["byuugyr","https://bustimes.org/services/44-leven-glenrothes-whitehill"],["bl0v9ew","https://bustimes.org/services/44a-leven-glenrothes-whitehill"],["b18dk4ni","https://bustimes.org/services/44b-leven-glenrothes-whitehill"],["b1kqpv5o","https://bustimes.org/services/46-kirkcaldy-bus-station-leven-bus-station"],["br563wp","https://bustimes.org/services/47-hillside-ferryden-5"],["baefvip","https://bustimes.org/services/47a-hillhead-of-hedderwick-montrose-academy"],["b98x550","https://bustimes.org/services/47a-leven-bus-station-cameron-bridge-muiredge-roun"],["bkimvzy","https://bustimes.org/services/47b-craigo-ferryden"],["b19d5sn3","https://bustimes.org/services/48-leven-bus-station-leven-bus-station-via-kennowa"],["b1o6ulko","https://bustimes.org/services/49-leven-mountfleurie"],["b1r5b4ki","https://bustimes.org/services/51-abernyte-perth-pri"],["b190y6ly","https://bustimes.org/services/x51-dunfermline-bus-station-livingston-bus-termina"],["b1jwghux","https://bustimes.org/services/52-montrose-town-service"],["bqaqfav","https://bustimes.org/services/x55-edinburgh-dunfermline-or-perth"],["b1o82xbi","https://bustimes.org/services/56-perth-halbeath"],["biku3mp","https://bustimes.org/services/56a-perth-halbeath"],["b1n458bo","https://bustimes.org/services/56b-perth-halbeath"],["bkpbm4c","https://bustimes.org/services/57-dundee-perth"],["bxa77wr","https://bustimes.org/services/57a-dundee-perth-3"],["b1i256jb","https://bustimes.org/services/57u-blairgowrie-wellmeadow-perth-bus-station"],["b11gysk9","https://bustimes.org/services/x57-edinburgh-dundee"],["b12lvi3x","https://bustimes.org/services/58-blairgowrie-perth"],["b1943rlo","https://bustimes.org/services/58a-blairgowrie-perth"],["brllg5n","https://bustimes.org/services/x58-edinburgh-leven-or-st-andrews"],["b1xnxgtm","https://bustimes.org/services/59-dundee-blairgowrie"],["b1uzhbxb","https://bustimes.org/services/59-dundee-blairgowrie-4"],["b174zaw3","https://bustimes.org/services/x59-edinburgh-st-andrews"],["bq5mmt4","https://bustimes.org/services/x59a-edinburgh-dundee-or-st-andrews"],["b1e22fvz","https://bustimes.org/services/60-blairgowrie-wellmeadow-aberfeldy-chapel-street"],["bf89ncb","https://bustimes.org/services/x61-edinburgh-dundee-or-st-andrews"],["b1xc01hk","https://bustimes.org/services/63-blairgowrie-wellmeadow-blairgowrie-wellmeadow"],["bwftpm8","https://bustimes.org/services/65-perth-newburgh"],["b10m58uh","https://bustimes.org/services/70-inveralmond-ind-est-inveralmond-ind-est"],["bi7xhu","https://bustimes.org/services/71-blairgowrie-ardblair-medical-centre-spittal-of"],["b1p3aamp","https://bustimes.org/services/72-arbroath-bus-station-dundee-ninewells-hospital"],["b1v15qod","https://bustimes.org/services/73-arbroath-ninewells-hospital"],["b1uq45sl",""],["b1ximkzz","https://bustimes.org/services/74-carnoustie-westhaven-park-dundee-ninewells-hosp"],["bz5uj5j","https://bustimes.org/services/74b-carnoustie-westhaven-park-dundee-ninewells-hos"],["b5thbxm","https://bustimes.org/services/75-arbroath-bus-station-arbroath-bus-station-via-k"],["b4s45nt","https://bustimes.org/services/75-arbroath-bus-station-arbroath-bus-station-via-k"],["bpwz62i","https://bustimes.org/services/76-arbroath-bus-station-arbroath-bus-station-via-c"],["bn5vdil","https://bustimes.org/services/76a-arbroath-bus-station-arbroath-bus-station-via"],["bxnwgrg","https://bustimes.org/services/81-parkneuk-glenrothes"],["bj8dsmj","https://bustimes.org/services/81a-dunfermline-glenrothes"],["b1d99a1d","https://bustimes.org/services/82-dunfermline-bus-station-13-dunfermline-bus-stat"],["b4cm4fo","https://bustimes.org/services/82a-dunfermline-bus-station-13-dunfermline-bus-sta"],["b1jb4w06","https://bustimes.org/services/83-dunfermline-dalgety-bay"],["bkahtja","https://bustimes.org/services/83-old-struan-aberfeldy"],["bo46wfs","https://bustimes.org/services/87-dunfermline-north-queensferry-2"],["b1h6q9zh","https://bustimes.org/services/88-kincardine-high-street-rosyth-hilton-road-via-i"],["b1a3mu0","https://bustimes.org/services/88a-kincardine-high-street-rosyth-hilton-road-via"],["b17lwx6g","https://bustimes.org/services/90-st-andrews-bus-station-bogward"],["b2ve97r","https://bustimes.org/services/90a-st-andrews-bus-station-bogward"],["b3svnfq","https://bustimes.org/services/90b-st-andrews-bus-station-bogward"],["b1y2n1b1","https://bustimes.org/services/90c-st-andrews-bus-station-bogward"],["b7lfmv3","https://bustimes.org/services/91-st-andrews-bus-station-bogward"],["b19fsbli","https://bustimes.org/services/91a-st-andrews-bus-station-bogward"],["b1l7wjb2","https://bustimes.org/services/95-leven-bus-station-anstruther-harbour"],["b1s6wwjk","https://bustimes.org/services/99-st-andrews-bus-station-dundee-city-centre"],["b1r0ckof","https://bustimes.org/services/99s-st-andrews-bus-station-dundee-bus-station"],["bpbi9k9","https://bustimes.org/services/201-glenrothes-bus-depot-kinross-ross-street"],["b1guhw7u","https://bustimes.org/services/395-leven-st-andrews"],["b9nm7wa","https://bustimes.org/services/747-halbeath-pr-edinburgh-airport-2"],["b7sm8c6","https://bustimes.org/services/787-edinburgh-airport-st-andrews-via-halbeath-park"],["b1goxw7t","https://bustimes.org/services/815-perth-st-fillans-or-stirling"],["b1pccxt4","https://bustimes.org/services/857-blairgowrie-meigle"]]);
function timetableUrl(s){
 const url=timetableLinks.get(s.id);
 if(url!==undefined)return url;
 const options=firstDepartureRows.filter(r=>r[1]===s.code&&r[2]===s.route);
 if(options.length===1)return timetableLinks.get(options[0][0])||'';
 return '';
}
// Expose only the exact, route-specific links already used by Service Coverage.
window.InspectorCoverageTimetableUrl=timetableUrl;
window.InspectorCoverageFirstDeparture=timetableFirst;
// Scheduled departures by operating day from the route-specific Bus Times
// timetables for 7–13 December 2026. A matching after-midnight departure already
// counted on the previous evening is counted once. Counts include both directions.
const operatingPatterns=new Map([
 ["b1qmo05o", [["Back shift only", "Few runs (Sun)"], [["Mon–Sat", "5 departures, 18:20–22:20"], ["Sun", "4 departures at 18:20, 19:20, 20:20, 21:20"]]]], // 1A
 ["be2ktaf", [["Back shift only", "Few runs (Sun)"], [["Mon–Sat", "5 departures, 18:50–22:50"], ["Sun", "4 departures at 18:50, 19:50, 20:50, 21:50"]]]], // 2A
 ["b15te0z7", [["No Sun service", "Few runs"], [["Mon–Fri", "4 departures at 08:55, 10:55, 12:55, 14:41"], ["Sat", "4 departures at 08:55, 10:55, 12:55, 14:55"], ["Sun", "No service"]]]], // 3
 ["bhhu8f2", [["No Sun service", "Few runs"], [["Mon–Sat", "3 departures at 09:55, 11:55, 13:55"], ["Sun", "No service"]]]], // 3A
 ["b1mi4w4t", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "9 departures, 18:45–22:14"], ["Sun", "28 departures, 08:45–22:14"]]]], // 4B
 ["b1062tdq", [["Back shift only (Mon–Sat)", "Few runs (Mon–Sat)"], [["Mon–Sat", "4 departures at 22:15, 23:13, 23:15, 00:13 next day"], ["Sun", "7 departures, 08:01–00:13 next day"]]]], // 4C
 ["b1jddyoe", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "6 departures, 19:06–23:55"], ["Sun", "17 departures, 08:50–23:55"]]]], // 6A
 ["b11eh1ic", [["Back shift only (Sat)"], [["Mon–Fri", "10 departures, 05:15–23:15"], ["Sat", "9 departures, 18:15–23:15"], ["Sun", "29 departures, 07:15–22:15"]]]], // 7A
 ["bzz92sd", [["No Sun service", "Back shift only (Mon–Fri)"], [["Mon–Thu", "5 departures, 18:00–20:00"], ["Fri", "8 departures, 18:00–23:00"], ["Sat", "13 departures, 06:39–23:00"], ["Sun", "No service"]]]], // 7B
 ["b16rsq5b", [["Sun only"], [["Mon–Sat", "No service"], ["Sun", "17 departures, 10:00–18:00"]]]], // 7C
 ["b1hst4l0", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "12 departures, 18:45–00:15 next day"], ["Sun", "33 departures, 07:40–23:48"]]]], // 7D
 ["bfdz2gm", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "3 departures at 08:15, 15:20, 15:48"], ["Sat–Sun", "No service"]]]], // 8S
 ["bswjygt", [["Sun only", "Few runs"], [["Mon–Sat", "No service"], ["Sun", "4 departures at 11:45, 13:45, 15:45, 17:45"]]]], // 11A
 ["bhayp37", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "2 departures at 07:49, 15:48"], ["Sat–Sun", "No service"]]]], // 11S
 ["b1vc2jlk", [["No Sun service", "Morning only", "Few runs"], [["Mon–Sat", "1 departure at 09:15"], ["Sun", "No service"]]]], // 13A
 ["bmvt0ll", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "6 departures, 18:40–23:40"], ["Sun", "17 departures, 07:54–23:40"]]]], // 14A
 ["b1yw6i2e", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "7 departures, 18:35–22:45"], ["Sun", "15 departures, 06:37–20:22"]]]], // 16B
 ["b1pxihjp", [["Few runs (Sun)"], [["Mon–Sat", "23 departures, 06:47–22:50"], ["Sun", "4 departures at 12:21, 15:05, 15:56, 17:15"]]]], // 17
 ["b1l82abg", [["Sun only"], [["Mon–Sat", "No service"], ["Sun", "6 departures, 11:00–16:22"]]]], // 20C
 ["b1ccrokz", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "2 departures at 07:20, 15:28"], ["Sat–Sun", "No service"]]]], // 21B
 ["b1umyamf", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "2 departures at 08:05, 16:00"], ["Sat–Sun", "No service"]]]], // 21D
 ["b1bf78gi", [["No Sun service", "Few runs (Sat)"], [["Mon–Fri", "5 departures, 08:45–17:45"], ["Sat", "2 departures at 07:34, 17:45"], ["Sun", "No service"]]]], // 22
 ["babkb8p", [["Mon–Fri only", "Morning only", "Few runs"], [["Mon–Fri", "1 departure at 07:33"], ["Sat–Sun", "No service"]]]], // 22D
 ["b1apx714", [["Few runs (Sun)"], [["Mon–Fri", "7 departures, 05:45–23:02"], ["Sat", "9 departures, 06:00–20:45"], ["Sun", "2 departures at 09:40, 19:10"]]]], // 23
 ["b1xg98ev", [["Sat only", "Back shift only", "Few runs"], [["Mon–Fri, Sun", "No service"], ["Sat", "1 departure at 22:45"]]]], // 23A
 ["b1c3soii", [["Sat night timetable", "After midnight only", "Few runs"], [["Mon–Fri, Sun", "No service"], ["Sat", "1 departure at 00:14 next day"]]]], // 23X
 ["b1kxphal", [["Back shift only", "Few runs"], [["Mon–Sat", "2 departures at 21:00, 22:00"], ["Sun", "3 departures at 20:00, 21:00, 22:00"]]]], // X24A
 ["b1xwipk3", [["Sat only", "Few runs"], [["Mon–Fri, Sun", "No service"], ["Sat", "3 departures at 06:25, 18:25, 19:15"]]]], // 27
 ["buc1uca", [["Mon–Thu only", "Few runs"], [["Mon–Thu", "1 departure at 15:55"], ["Fri–Sun", "No service"]]]], // 27B
 ["b12bc03l", [["No Sun service", "Back shift only (Sat)", "Few runs"], [["Mon–Fri", "2 departures at 06:00, 19:15"], ["Sat", "1 departure at 19:28"], ["Sun", "No service"]]]], // 27X
 ["b1snaorg", [["Morning only (Sun)", "Few runs (Sun)"], [["Mon–Sat", "7 departures, 07:07–21:45"], ["Sun", "1 departure at 07:15"]]]], // 30A
 ["bfwul7u", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "5 departures, 18:45–22:45"], ["Sun", "14 departures, 09:00–21:10"]]]], // 30B
 ["b16bvjzr", [["Mon–Fri only", "Short operating window"], [["Mon–Fri", "6 departures, 14:15–16:18"], ["Sat–Sun", "No service"]]]], // 30C
 ["bvuvboj", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "12 departures, 18:15–23:40"], ["Sun", "34 departures, 07:15–23:40"]]]], // 32A
 ["b1y91inf", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "2 departures at 07:51, 16:30"], ["Sat–Sun", "No service"]]]], // 33
 ["b1b3zknr", [["Back shift only"], [["Mon–Sat", "7 departures, 18:35–23:20"], ["Sun", "5 departures, 18:35–23:20"]]]], // 33A
 ["bojmql6", [["Few runs (Sun)"], [["Mon–Fri", "25 departures, 06:09–21:05"], ["Sat", "15 departures, 06:09–21:05"], ["Sun", "2 departures at 08:23, 20:39"]]]], // 34
 ["b8703um", [["Mon–Fri only", "Morning only", "Few runs"], [["Mon–Fri", "2 departures at 07:45, 08:15"], ["Sat–Sun", "No service"]]]], // 34B
 ["bg06wha", [["Sun only"], [["Mon–Sat", "No service"], ["Sun", "12 departures, 08:50–19:40"]]]], // 34C
 ["b1twxkqx", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "13 departures, 17:50–23:50"], ["Sun", "31 departures, 08:50–23:50"]]]], // 35A
 ["bctjzah", [["No Sat service", "Morning only (Mon–Fri)", "Few runs (Mon–Fri)"], [["Mon–Fri", "1 departure at 07:02"], ["Sat", "No service"], ["Sun", "10 departures, 09:29–18:15"]]]], // 36
 ["b8l6ynp", [["Few runs (Sun)"], [["Mon–Fri", "55 departures, 05:40–00:37 next day"], ["Sat", "55 departures, 06:10–00:37 next day"], ["Sun", "4 departures at 07:25, 23:05, 00:10 next day, 00:37 next day"]]]], // 39
 ["bq5t7ky", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "8 departures, 19:04–23:04"], ["Sun", "31 departures, 08:04–23:04"]]]], // 39B
 ["b1qycmmj", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "9 departures, 19:32–23:32"], ["Sun", "30 departures, 09:07–23:37"]]]], // 41
 ["bw0q9ij", [["Back shift only", "Few runs"], [["Mon–Sat", "1 departure at 22:45"], ["Sun", "1 departure at 22:17"]]]], // 41A
 ["b1aoj8yx", [["Back shift only (Mon–Sat)", "Morning only (Sun)", "Few runs"], [["Mon–Sat", "1 departure at 18:55"], ["Sun", "1 departure at 08:24"]]]], // 41B
 ["b1bz83l7", [["Sun only", "Few runs"], [["Mon–Sat", "No service"], ["Sun", "2 departures at 10:15, 12:07"]]]], // 42
 ["bl0v9ew", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "13 departures, 18:38–00:38 next day"], ["Sun", "32 departures, 08:55–00:38 next day"]]]], // 44A
 ["b18dk4ni", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "2 departures at 07:57, 16:35"], ["Sat–Sun", "No service"]]]], // 44B
 ["baefvip", [["Mon–Fri only", "Few runs"], [["Mon–Thu", "2 departures at 07:53, 16:00"], ["Fri", "2 departures at 07:53, 13:40"], ["Sat–Sun", "No service"]]]], // 47A
 ["b98x550", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "10 departures, 19:58–00:15 next day"], ["Sun", "37 departures, 00:17–00:15 next day"]]]], // 47A
 ["bkimvzy", [["Mon–Fri only", "Few runs"], [["Mon–Thu", "2 departures at 08:18, 16:00"], ["Fri", "2 departures at 08:18, 13:25"], ["Sat–Sun", "No service"]]]], // 47B
 ["b1r5b4ki", [["Tue, Thu only", "Few runs"], [["Mon, Wed, Fri–Sun", "No service"], ["Tue, Thu", "3 departures at 09:22, 12:21, 14:15"]]]], // 51
 ["biku3mp", [["No Sun service", "Back shift only", "Few runs"], [["Mon–Sat", "4 departures at 19:40, 21:35, 22:06, 22:35"], ["Sun", "No service"]]]], // 56A
 ["b1n458bo", [["Sun only"], [["Mon–Sat", "No service"], ["Sun", "10 departures, 08:56–18:05"]]]], // 56B
 ["b1i256jb", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "2 departures at 07:41, 16:35"], ["Sat–Sun", "No service"]]]], // 57U
 ["b1943rlo", [["No Sun service", "Few runs"], [["Mon–Fri", "4 departures at 07:45, 11:45, 15:37, 17:40"], ["Sat", "4 departures at 07:45, 11:55, 15:55, 17:45"], ["Sun", "No service"]]]], // 58A
 ["b1uzhbxb", [["No Sun service", "Back shift only"], [["Mon–Sat", "7 departures, 20:00–23:55"], ["Sun", "No service"]]]], // 59
 ["b1e22fvz", [["Tue, Thu only", "Few runs"], [["Mon, Wed, Fri–Sun", "No service"], ["Tue, Thu", "4 departures at 10:55, 11:35, 13:55, 14:35"]]]], // 60
 ["b10m58uh", [["No Sun service", "Morning only", "Few runs"], [["Mon–Fri", "3 departures at 04:58, 05:58, 06:40"], ["Sat", "2 departures at 04:58, 05:58"], ["Sun", "No service"]]]], // 70
 ["bz5uj5j", [["Back shift only", "Few runs (Mon–Sat)"], [["Mon–Sat", "4 departures at 19:05, 19:41, 20:18, 20:54"], ["Sun", "6 departures, 18:27–21:14"]]]], // 74B
 ["b4s45nt", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "6 departures, 18:18–23:28"], ["Sun", "7 departures, 12:50–18:50"]]]], // 75A
 ["bxnwgrg", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "6 departures, 18:45–23:45"], ["Sun", "16 departures, 08:45–23:45"]]]], // 81
 ["bj8dsmj", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "5 departures, 19:15–23:15"], ["Sun", "16 departures, 08:15–23:15"]]]], // 81A
 ["b1d99a1d", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "6 departures, 18:30–23:30"], ["Sun", "16 departures, 08:39–23:30"]]]], // 82
 ["b4cm4fo", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "5 departures, 19:00–23:00"], ["Sun", "15 departures, 09:00–23:00"]]]], // 82A
 ["b1jb4w06", [["Back shift only (Mon–Sat)"], [["Mon–Sat", "10 departures, 18:51–23:00"], ["Sun", "31 departures, 08:35–23:00"]]]], // 83
 ["bkahtja", [["Sun only"], [["Mon–Sat", "No service"], ["Sun", "6 departures, 11:03–18:10"]]]], // 83
 ["b1r0ckof", [["No Fri service", "After midnight only", "Few runs"], [["Mon–Tue, Thu", "2 departures at 00:30 next day, 01:15 next day"], ["Wed", "4 departures at 00:30 next day, 01:15 next day, 02:00 next day, 02:45 next day"], ["Fri", "No service"], ["Sat–Sun", "2 departures at 00:30, 01:15"]]]], // 99S
 ["b1guhw7u", [["Mon–Fri only", "Few runs"], [["Mon–Thu", "4 departures at 07:50, 08:04, 15:40, 15:40"], ["Fri", "4 departures at 07:50, 08:04, 13:20, 13:20"], ["Sat–Sun", "No service"]]]], // 395
 ["b1goxw7t", [["Mon–Fri only", "Few runs"], [["Mon–Fri", "2 departures at 08:25, 15:50"], ["Sat–Sun", "No service"]]]], // 815
 ["b1pccxt4", [["Mon–Fri only", "Few runs"], [["Mon–Thu", "2 departures at 08:00, 15:40"], ["Fri", "2 departures at 08:00, 12:50"], ["Sat–Sun", "No service"]]]], // 857
]);
window.InspectorCoverageOperatingPattern=service=>{
 const pattern=operatingPatterns.get(service.id);
 return pattern?{markers:pattern[0],departures:pattern[1]}:null;
};
function sortCoverage(a,b){
 const byCode=String(a.code).localeCompare(String(b.code),undefined,{numeric:true})||String(a.route||'').localeCompare(String(b.route||''));
 if(sortOrder==='service')return byCode;
 // Oldest first starts with never-checked services, then the oldest recorded checks.
 // Newest first keeps unchecked services at the bottom.
 if(a.checked!==b.checked)return sortOrder==='oldest'?(a.checked?1:-1):(a.checked?-1:1);
 if(!a.checked)return byCode;
 const stamp=s=>String(s.item?.date||'')+'T'+String(s.item?.time||'00:00');
 const comparison=stamp(a).localeCompare(stamp(b));
 return (sortOrder==='oldest'?comparison:-comparison)||byCode;
}
function editBox(s){
 const item=s.override&&s.override.status!=='AUTO'?s.override:(s.item||s.original);
 const state=s.override&&s.override.status!=='AUTO'?s.override.status:(s.original?'CHECKED':'NOT_CHECKED');
 const inspector=item?.inspector||((typeof getInspector==='function')?getInspector():'');
 return '<form class="sctEdit" data-sct-form="'+esc(s.id)+'"><label>Status<select class="field" name="status"><option value="CHECKED" '+(state==='CHECKED'?'selected':'')+'>Checked</option><option value="NOT_CHECKED" '+(state==='NOT_CHECKED'?'selected':'')+'>Not checked</option><option value="AUTO">Return to automatic tracking</option></select></label><label>Inspector<input name="inspector" class="field" value="'+esc(inspector)+'"></label><label>Date checked<input name="date" type="date" class="field" value="'+esc(item?.date||today())+'"></label><label>Time checked<input name="time" type="time" class="field" value="'+esc(item?.time||clock())+'"></label><div class="sctActions"><button class="btn" type="submit">SAVE CHANGES</button><button class="btn danger" type="button" data-sct-cancel>CANCEL</button></div><div class="small">Amendments are shared; the original inspection record is unchanged.</div></form>';
}
function render(){
 const list=$('coverageList'),summary=$('coverageSummary');if(!list||!summary)return;
 const all=M.status(M.defs(),$('sctFrom')?.value||'',$('sctTo')?.value||'');
 const inArea=all.filter(s=>areaFilter==='all'||(areaFilter==='fife'?M.fifeService(s):M.strathtayService(s)));
 const checked=inArea.filter(x=>x.checked).length;
 summary.innerHTML='<div class="coverageStat"><b>'+inArea.length+'</b>Total services</div><div class="coverageStat"><b>'+checked+'</b>Checked</div><div class="coverageStat"><b>'+(inArea.length-checked)+'</b>Still to check</div>';
 const entries=inArea.filter(s=>filter==='all'||(filter==='checked'?s.checked:!s.checked)).sort(sortCoverage);
 if($('sctCount'))$('sctCount').textContent=entries.length+' service'+(entries.length===1?'':'s')+' shown';
 document.querySelectorAll('[data-sct-filter]').forEach(b=>{b.classList.toggle('active',b.dataset.sctFilter===filter);b.setAttribute('aria-pressed',String(b.dataset.sctFilter===filter));});
 document.querySelectorAll('[data-sct-area]').forEach(b=>{b.classList.toggle('active',b.dataset.sctArea===areaFilter);b.setAttribute('aria-pressed',String(b.dataset.sctArea===areaFilter));});
 list.innerHTML=entries.map(s=>{
  const item=s.item,manually=s.override&&s.override.status!=='AUTO';
  const combined=item&&item.recordedService&&String(item.recordedService).toUpperCase().replace(/[^A-Z0-9]/g,'')!==String(s.code).toUpperCase().replace(/[^A-Z0-9]/g,'')?' • Recorded as '+esc(item.recordedService):'';
  const detail=item?esc(item.date)+' '+esc(item.time||'')+' • '+esc(item.inspector||'Inspector not recorded')+' • '+esc(item.kind||'Inspection')+combined+(manually?' • Manually amended':''):'No check recorded for selected dates'+(manually?' • Manually marked not checked':'');
  return '<article class="sctCard '+(s.checked?'isChecked':'isPending')+'"><div class="sctMain"><div class="sctInfo"><div class="sctTitle">'+esc(s.code)+' <span class="sctLimited" title="First scheduled journey for this service, not a stop-specific time">'+esc(timetableFirst(s).text)+'</span>'+' <span class="sctState">'+(s.checked?'Checked':'Not checked')+'</span></div><div class="sctRoute">'+esc(s.route||'')+'</div><div class="sctTimetable">'+(timetableUrl(s)?'<a class="sctTimetableLink" href="'+esc(timetableUrl(s))+'" target="_top" aria-label="View '+esc(s.code)+' timetable in this window">VIEW TIMETABLE ↗</a>':'<span class="sctNoTimetable">No current timetable link</span>')+'</div><div class="sctDetail">'+detail+'</div></div><button type="button" class="btn" data-sct-edit="'+esc(s.id)+'">AMEND</button></div>'+(editing===s.id?editBox(s):'')+'</article>';
 }).join('')||'<div class="small">No services match this view.</div>';
}
async function refresh(){
 if(refreshing)return refreshing;
 if($('sctStatus'))$('sctStatus').textContent='Refreshing shared records…';
 refreshing=(async()=>{
  const names=['Inspections','Timing Checks','Early Running','Services'];
  const results=await Promise.allSettled(names.map(fetchCloudSheet));
  const ok=results.filter(r=>r.status==='fulfilled').length;lastRefresh=Date.now();
  if($('sctStatus'))$('sctStatus').textContent=ok===names.length?'Shared checks updated.':ok+' of '+names.length+' sources updated; some data may be delayed.';
  render();
 })().catch(e=>{if($('sctStatus'))$('sctStatus').textContent='Could not refresh all shared records.';console.warn(e);}).finally(()=>{refreshing=null;});
 return refreshing;
}
async function save(e){
 e.preventDefault();const form=e.target,service=M.defs().find(s=>s.id===form.dataset.sctForm);if(!service)return;
 const status=form.elements.namedItem('status').value,inspector=form.elements.namedItem('inspector').value.trim(),date=form.elements.namedItem('date').value,time=form.elements.namedItem('time').value;
 if(status==='CHECKED'&&(!inspector||!date||!time)){alert('Enter inspector, date and time for a checked service.');return;}
 const by=typeof getInspector==='function'?getInspector():'';if(!by){alert('Log in as an inspector first.');return;}
 const op='sct'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
 // "cov:" rows have blank service codes, so Service Directory ignores them.
 const row=[new Date().toISOString(),'COVERAGE','cov:'+service.id,'',status,date,time,inspector,by,op];
 const button=form.querySelector('[type=submit]'),label=$('sctStatus');
 button.disabled=true;button.textContent='SAVING…';if(label)label.textContent='Submitting amendment to shared records…';
 try{
  await cloudAppend('Services',row);editing='';render();
  if(label)label.textContent='Amendment submitted. Checking shared copy…';
  await new Promise(resolve=>setTimeout(resolve,650));
  await fetchCloudSheet('Services');
  const verified=M.rows('Services').some(r=>String(r[9]||'')===op);
  if(label)label.textContent=verified?'Amendment saved and confirmed across devices.':'Amendment submitted but not confirmed across devices. Use Refresh to verify.';
  render();
 }catch(err){
  console.warn('Coverage amendment not confirmed',err);
  if(label)label.textContent='Could not confirm the shared amendment. Refresh before trying again.';
  if(button){button.disabled=false;button.textContent='SAVE CHANGES';}
 }
}
function start(){
 if(!$('coverage')||!$('coverageList')||$('sctControls'))return false;
 const section=$('coverage');
 section.querySelector('.filterBar')?.remove();$('toggleServiceEditBtn')?.remove();$('serviceEditPanel')?.remove();
 const box=document.createElement('div');box.id='sctControls';box.className='panel';
 box.innerHTML='<div class="sctAreaFilters" role="group" aria-label="Service area"><button class="btn" type="button" data-sct-area="all">ALL AREAS</button><button class="btn" type="button" data-sct-area="fife">FIFE &amp; SURROUNDING</button><button class="btn" type="button" data-sct-area="strathtay">STRATHTAY &amp; PERTH</button></div><div class="sctFilters"><button class="btn active" type="button" data-sct-filter="all">ALL SERVICES</button><button class="btn" type="button" data-sct-filter="checked">CHECKED</button><button class="btn" type="button" data-sct-filter="pending">NOT CHECKED</button></div><div class="sctDateFilters"><label>Checked from<input class="field" id="sctFrom" type="date"></label><label>Checked until<input class="field" id="sctTo" type="date"></label><label>Order services<select class="field" id="sctSort"><option value="recent">Most recently checked</option><option value="oldest">Least recently checked</option><option value="service">Service number</option></select></label></div><div class="sctFooter"><span class="small" id="sctCount"></span><button class="btn" type="button" id="sctRefresh">REFRESH SHARED CHECKS</button></div><div class="small" role="status" id="sctStatus">First departures are indicative, not stop-specific. Use VIEW TIMETABLE for current days, directions and stops. Times and route links are display-only; inspection records remain separate.</div>';
 // Preserve the legacy search input for compatibility with older scripts, but remove it from the UI.
 const search=$('coverageSearch');
 if(search){search.value='';search.hidden=true;search.setAttribute('aria-hidden','true');search.style.display='none';search.insertAdjacentElement('afterend',box);}
 else section.insertBefore(box,$('coverageList'));
 // A direct in-app shortcut, accessible to every inspector from the Check Sheet.
 const checkSheet=$('checksheet');
 if(checkSheet&&!$('sctChecksheetQuickLink')){
  const link=document.createElement('button');
  link.id='sctChecksheetQuickLink';link.type='button';link.className='btn sctQuickLink';
  link.dataset.open='coverage';link.textContent='🗺 SERVICE COVERAGE';
  const chooser=$('checkTypeChooser'),heading=checkSheet.querySelector('h2');
  if(chooser)chooser.insertAdjacentElement('afterend',link);
  else if(heading)heading.insertAdjacentElement('afterend',link);
  else checkSheet.insertBefore(link,checkSheet.firstChild);
 }
 section.querySelectorAll('[data-sct-area]').forEach(b=>b.addEventListener('click',()=>{areaFilter=b.dataset.sctArea;try{localStorage.setItem(coverageAreaKey,areaFilter);}catch(err){}render();}));
 section.querySelectorAll('[data-sct-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.sctFilter;render();}));
 ['sctFrom','sctTo'].forEach(id=>$(id).addEventListener('change',render));
 $('sctSort').value=sortOrder;
 $('sctSort').addEventListener('change',e=>{
  sortOrder=['recent','oldest','service'].includes(e.target.value)?e.target.value:'recent';
  try{localStorage.setItem(coverageSortKey,sortOrder);}catch(err){}
  render();
 });
 $('sctRefresh').addEventListener('click',refresh);
 section.addEventListener('click',e=>{const b=e.target.closest('[data-sct-edit]');if(b){editing=editing===b.dataset.sctEdit?'':b.dataset.sctEdit;render();}if(e.target.closest('[data-sct-cancel]')){editing='';render();}});
 section.addEventListener('submit',e=>{if(e.target.matches('[data-sct-form]'))save(e);});
 window.renderCoverage=render;
 applyInspectorCoverageDefaults();
 setTimeout(refresh,400);
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-open="coverage"]')){
   applyInspectorCoverageDefaults();
   setTimeout(refresh,200);
  }
 });
 document.addEventListener('inspector-hub-login-change',applyInspectorCoverageDefaults);
 window.addEventListener('storage',e=>{if(e.key==='activeInspector')applyInspectorCoverageDefaults();});
 setInterval(()=>{if(section.classList.contains('active')&&Date.now()-lastRefresh>55000)refresh();},60000);
 return true;
}
const style=document.createElement('style');
style.textContent='#sctControls .sctAreaFilters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px}#sctControls .sctAreaFilters .btn{min-height:44px;font-size:12px;white-space:normal;line-height:1.25}#sctControls .sctAreaFilters .active{background:#eea83e;color:#091c2b;font-weight:900}.sctQuickLink{display:inline-flex;align-items:center;justify-content:center;margin:8px 0 12px;min-height:44px;font-size:13px;font-weight:900}#coverageSearch{display:none!important}#sctControls .sctFilters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#sctControls .sctFilters .active{background:#eea83e;color:#091c2b}#sctControls .sctDateFilters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}#sctControls label,.sctEdit label{display:block;font-size:12px;font-weight:800;color:#c6d6e1}#sctControls label .field,.sctEdit label .field{display:block;box-sizing:border-box;width:100%;min-width:0;margin-top:5px}#sctControls .sctFooter{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px;flex-wrap:wrap}.sctCard{padding:13px;margin:9px 0;background:#102b40;border-left:6px solid #b46a68;border-radius:12px}.sctCard.isChecked{border-left-color:#459679}.sctMain{display:flex;align-items:center;justify-content:space-between;gap:10px}.sctInfo{min-width:0;flex:1}.sctTitle{font-size:18px;font-weight:900}.sctTimetable{margin-top:6px}.sctTimetableLink{display:inline-flex;align-items:center;min-height:32px;padding:4px 9px;border-radius:7px;border:1px solid #427a9a;background:#163c55;color:#ecf8ff;font-size:11px;font-weight:900;text-decoration:none}.sctTimetableLink:hover,.sctTimetableLink:focus-visible{background:#276180;text-decoration:underline}.sctNoTimetable{font-size:11px;color:#e4c894}.sctLimited{display:inline-block;vertical-align:middle;font-size:11px;font-weight:800;border:1px solid #b5a477;border-radius:6px;padding:2px 6px;color:#e8d49e;white-space:normal;line-height:1.4}.sctState{font-size:11px;font-weight:800;color:#c9d6e0;margin-left:6px}.sctRoute{font-size:13px;overflow-wrap:anywhere}.sctDetail{margin-top:5px;font-size:12px;color:#bed0da;overflow-wrap:anywhere}.sctEdit{margin-top:12px;padding-top:12px;border-top:1px solid #386077;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.sctEdit .sctActions,.sctEdit .small{grid-column:1/-1}.sctActions{display:flex;gap:9px;flex-wrap:wrap}@media(max-width:620px){#sctControls .sctAreaFilters{grid-template-columns:repeat(2,minmax(0,1fr))}#sctControls .sctAreaFilters button:first-child{grid-column:1/-1}#sctControls .sctDateFilters,.sctEdit{grid-template-columns:1fr}#sctControls .sctFilters{grid-template-columns:repeat(2,minmax(0,1fr))}#sctControls .sctFilters button,.sctMain button,.sctActions button{min-height:44px}}';
document.head.appendChild(style);
let count=0;const timer=setInterval(()=>{if(start()||++count>80)clearInterval(timer);},200);
})();