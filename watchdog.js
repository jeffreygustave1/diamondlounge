/* Diamond Lounge adapter — the DiamondChat canonical Watchdog owns collection and UI. */
import { auth } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import { WATCHDOG_MARKER as MARKER, createReviewedReportQueue } from "./watchdog-review.mjs";
const view=document.getElementById("supportBotView");
const header=view?.querySelector(".support-bot-header");
const supportInput=document.getElementById("supportBotInput");
let memberUid="";
let monitor=null;
function activeUid(){const user=auth.currentUser;return user&&!user.isAnonymous?String(user.uid):""}
const queue=createReviewedReportQueue({getUid:activeUid});
const consumeReviewedReport=message=>queue.consume(message);
window.DiamondLoungeWatchdog=Object.freeze({consumeReviewedReport,version:()=>window.DiamondWatchdog?.version||null});
if(header&&view){
  const badge=document.createElement("button");
  badge.type="button";badge.setAttribute("aria-label","Open Diamond Watchdog diagnostics");
  badge.textContent="DIAMOND WATCHDOG";
  badge.style.cssText="z-index:20;border:0;background:transparent;color:#dcecff;display:flex;align-items:center;gap:3px;position:absolute;right:10px;top:42px;transform:none;width:auto!important;max-width:none;overflow:visible;min-height:32px!important;white-space:nowrap;flex-shrink:0;padding:0!important;font:11px system-ui;cursor:pointer";
  header.style.position="relative";header.appendChild(badge);
  const sync=()=>{badge.style.display=view.hidden?"none":"flex"};
  sync();new MutationObserver(sync).observe(view,{attributes:true,attributeFilter:["hidden"]});
  memberUid=activeUid();
  if(window.DiamondWatchdog?.mount){
    monitor=window.DiamondWatchdog.mount({
      launchButton:badge,
      isMember:()=>!!memberUid&&activeUid()===memberUid,
      reviewLabel:"Review in Diamond Support",
      onSignIn:()=>location.assign("/login.html"),
      onReviewReport:text=>{
        const uid=activeUid();if(!uid||uid!==memberUid||!supportInput)return;
        if(!queue.prepare(text))return;
        const existing=supportInput.value.replace(MARKER,"").trim();
        supportInput.value=MARKER+" "+(existing||"Please diagnose my Diamond Lounge Watchdog report.");
        supportInput.dispatchEvent(new Event("input",{bubbles:true}));
        supportInput.focus();
      }
    });
    onAuthStateChanged(auth,user=>{
      const next=user&&!user.isAnonymous?String(user.uid):"";
      if(next!==memberUid){queue.clear();memberUid="";monitor?.syncEligibility();memberUid=next}
      monitor?.syncEligibility();
    });
    supportInput?.addEventListener("input",()=>{if(!supportInput.value.includes(MARKER))queue.clear()});
    window.addEventListener("pagehide",()=>{queue.clear()});
  }else{badge.onclick=()=>window.alert("Diamond Watchdog could not load. Refresh to try again.");}
}
