/* Shared canonical Watchdog, with one member-only collector for both Lounge
 * assistant entry points. Actual member status is checked against live auth. */
import { WATCHDOG_MARKER as MARKER, createReviewedReportQueue } from "./watchdog-review.mjs";
export function mountLoungeWatchdog({auth,subscribe,host=window}){
 const doc=host.document,view=doc.getElementById("supportBotView"),supportInput=doc.getElementById("supportBotInput");
 const supportButton=doc.getElementById("loungeSupportWatchdog"),radialButton=doc.getElementById("loungeAssistantWatchdog");
 let memberUid="",monitor=null;
 function activeUid(){const user=auth.currentUser;return user&&!user.isAnonymous?String(user.uid):""}
 const queue=createReviewedReportQueue({getUid:activeUid});
 const consumeReviewedReport=message=>queue.consume(message);
 host.DiamondLoungeWatchdog=Object.freeze({consumeReviewedReport,version:()=>host.DiamondWatchdog?.version||null});
 const eligible=()=>!!memberUid&&activeUid()===memberUid;
 if(!supportButton||!view||!host.DiamondWatchdog?.mount)return null;
 const restoreFocus=()=>{if(!view.hidden){supportInput?.focus({preventScroll:true});return;}doc.getElementById("mainServerButton")?.focus({preventScroll:true});};
 memberUid=activeUid();
 monitor=host.DiamondWatchdog.mount({
  launchButton:supportButton,compact:false,defaultDisplayMode:"stacked",hideWhenUnavailable:true,isMember:eligible,
  reviewLabel:"Review with Diamond",restoreFocus,
  onReviewReport:text=>{
   const uid=activeUid();if(!uid||uid!==memberUid||!supportInput)return;
   if(!queue.prepare(text))return;
   // Only the person who just reviewed the report may stage it in the
   // canonical Support conversation. Nothing is submitted automatically.
   if(view.hidden){host.openDiamondSupportConversation?.();if(view.hidden){queue.clear();return;}}
   const existing=supportInput.value.replace(MARKER,"").trim();
   supportInput.value=MARKER+" "+(existing||"Please diagnose my Diamond Lounge Watchdog report.");
   supportInput.dispatchEvent(new Event("input",{bubbles:true}));supportInput.focus();
  }
 });
 if(radialButton&&monitor?.addLauncher){
  monitor.addLauncher(radialButton,{compact:false,hideWhenUnavailable:true,
   beforeOpen:()=>{if(!eligible())return false;return host.closeDiamondAssistantForWatchdog?.()!==false;},restoreFocus});
 }
 subscribe(user=>{
   const next=user&&!user.isAnonymous?String(user.uid):"";
   if(next!==memberUid){queue.clear();memberUid="";monitor?.syncEligibility();memberUid=next;}
   monitor?.syncEligibility();
 });
 supportInput?.addEventListener("input",()=>{if(!supportInput.value.includes(MARKER))queue.clear()});
 host.addEventListener("pagehide",()=>queue.clear());
 return monitor;
}
