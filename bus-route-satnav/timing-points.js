/* BusTimes timing status: PTP = principal timing point, OTH = other stop.
 * GPS-derived actual times are evidence for review, not a disciplinary finding. */
(function(root){
'use strict';
function timingStatus(call){const s=String(call?.timing_status||'').toUpperCase();return s==='PTP'?'point':s==='OTH'?'ordinary':'unknown';}
function stamp(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)?Date.parse(value):NaN;}
function stopCode(value){return String(typeof value==='string'?value:value?.atco_code||value?.stop?.atco_code||value?.stop_ref||'').toUpperCase();}
function eligible(s){return timingStatus(s)==='point'&&s.pick_up!==false&&!['notstopping','cancelled','canceled','skipped'].includes(String(s.call_condition||'').toLowerCase())&&!!s.aimed_departure_time;}
function nextIndex(rows,v){const prev=stopCode(v?.progress?.prev_stop||v?.stops?.[0]),next=stopCode(v?.progress?.next_stop||v?.stops?.[1]);if(!next)return -1;const matches=[];for(let i=0;i<rows.length;i++)if(stopCode(rows[i].stop)===next&&(!prev||i>0&&stopCode(rows[i-1].stop)===prev))matches.push(i);return matches.length===1?matches[0]:-1;}
function metres(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===2&&b.length===2&&a.every(Number.isFinite)&&b.every(Number.isFinite)?111320*Math.hypot((a[0]-b[0])*Math.cos((a[1]+b[1])*Math.PI/360),a[1]-b[1]):NaN;}
function label(s){return String(s?.stop?.name||stopCode(s?.stop)||'Timing point');}
function assess(detail,v,now=Date.now()){
 const trip=detail?.trip,rows=trip?.times,observed=stamp(v?.datetime);const none={kind:'unknown',next:null,report:null};
 if(!trip?.id||!Array.isArray(rows)||!Number.isFinite(observed)||observed>now+60000||now-observed>180000)return none;
 const next=nextIndex(rows,v);let upcoming=null,report=null;
 for(let i=0;i<rows.length;i++){
  const s=rows[i];if(!eligible(s))continue;
  const due=stamp(s.aimed_departure_time),actual=stamp(s.actual_departure_time),expected=stamp(s.expected_departure_time);
  if(!Number.isFinite(due))continue;
  // The feed can record the last GPS fix at a stop as a departure.
  // Require a downstream call or route-progress evidence plus distance from that stop.
  const downstream=next>i||rows.slice(i+1).some(t=>{const x=stamp(t.actual_arrival_time||t.actual_departure_time);return Number.isFinite(x)&&x>=actual&&x<=now;});
  if(Number.isFinite(actual)&&actual<=now&&now-actual<=600000&&actual<due&&downstream&&metres(v.coordinates,s.stop?.location)>100){
   if(!report||actual>report.actual)report={name:label(s),scheduled:due,actual,seconds:(due-actual)/1000,code:stopCode(s.stop)};
  }
  if(!upcoming&&next>=0&&i>=next&&!Number.isFinite(actual))upcoming={name:label(s),scheduled:due,expected:Number.isFinite(expected)&&expected>=now-30000?expected:null,code:stopCode(s.stop),nextStop:i===next};
 }
 const risk=upcoming&&upcoming.expected!==null&&upcoming.expected<upcoming.scheduled;
 return {kind:report?'reported-early':risk?'early-risk':upcoming?'timing-point-ahead':'unknown',next:upcoming,report};
}
function earlyLabel(seconds){return seconds>=60?Math.floor(seconds/60)+' min '+Math.floor(seconds%60)+' sec':Math.floor(seconds)+' sec';}
root.RouteHubTiming={timingStatus,eligible,assess,earlyLabel};
})(typeof window==='undefined'?globalThis:window);
