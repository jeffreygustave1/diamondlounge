/* One-use member-reviewed report queue, no network access. */
export const WATCHDOG_MARKER="[Watchdog report attached]";
export function createReviewedReportQueue({getUid,now=Date.now}={}){
 let pending=null;
 const clear=()=>{pending=null;};
 function prepare(text){
  const uid=getUid?.()||"";if(!uid||typeof text!=="string")return false;
  let parsed;try{parsed=JSON.parse(text)}catch{return false}
  if(parsed?.schema!=="diamond-watchdog-local-v1"||!Array.isArray(parsed.recent_events))return false;
  // The canonical collector's report is already allow-listed. Preserve valid JSON within
  // the support service's bounded limit, dropping oldest events if necessary.
  const report={...parsed,recent_events:parsed.recent_events.slice(-80)};
  report.included_event_count=report.recent_events.length;
  let compact=JSON.stringify(report);
  while(compact.length>5900&&report.recent_events.length){report.recent_events.shift();report.included_event_count=report.recent_events.length;compact=JSON.stringify(report)}
  if(compact.length>5900)return false;
  pending={uid,at:now(),text:compact};return true;
 }
 function consume(message){
  const report=pending;clear();const uid=getUid?.()||"";
  if(!report||!uid||uid!==report.uid||!String(message||"").includes(WATCHDOG_MARKER)||now()-report.at>10*60*1000)return "";
  return report.text;
 }
 return Object.freeze({prepare,consume,clear});
}
