/* Mobile-only voice controls. A real safe-area handle reveals controls; idle
 * hiding never interrupts a focused menu, button or scrolling gesture. */
(() => {
 function mount(call,panel,menu,{idleMs=5000}={}){
  if(!call||!panel||!menu||call.dataset.chromeMounted)return;
  call.dataset.chromeMounted="1";panel.id ||= "dl-mobile-voice-panel-"+(call.querySelector(".created-server-voice-stage")?.id||"active");
  const reveal=document.createElement("button");reveal.type="button";reveal.className="dl-mobile-voice-reveal";reveal.textContent="Show voice controls";reveal.setAttribute("aria-label","Show voice controls");reveal.setAttribute("aria-controls",panel.id);reveal.setAttribute("aria-expanded","false");reveal.hidden=true;call.append(reveal);
  let timer=null,gesture=null;const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
  const refresh=()=>window.DiamondVoiceStageLayout?.refresh(call.querySelector(".created-server-voice-stage"));
  const screenMenu=()=>{for(const id of ["diamondScreenShareMenu","diamondCameraDeviceMenu"]){const node=document.getElementById(id);if(node&&(panel.contains(node._diamondTrigger)||menu.contains(node._diamondTrigger)))return node;}return null;};
  const focused=()=>panel.contains(document.activeElement)||menu.contains(document.activeElement)||Boolean(screenMenu()?.contains(document.activeElement));
  const voiceDialog=()=>document.querySelector("#serverFeatureDialog:is([data-dialog-type=\"voice-settings\"],[data-dialog-type=\"voice-activities\"])");
  const menuOpen=()=>!menu.hidden||Boolean(screenMenu())||Boolean(voiceDialog());
  function arm(){clear();if(menuOpen()||focused()||document.hidden||!call.isConnected)return;timer=setTimeout(hide,idleMs);}
  function hide(){if(menuOpen()||focused()||!call.isConnected){arm();return;}call.classList.add("dl-auto-hide-ui");panel.inert=true;panel.setAttribute("aria-hidden","true");reveal.hidden=false;refresh();}
  function show(focus=false){clear();call.classList.remove("dl-auto-hide-ui");panel.inert=false;panel.removeAttribute("aria-hidden");reveal.hidden=true;if(focus)panel.querySelector("button:not([disabled])")?.focus({preventScroll:true});refresh();arm();}
  reveal.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();show(event.detail===0);});
  panel.addEventListener("pointerdown",()=>{if(!panel.inert)arm();},{passive:true});
  panel.addEventListener("focusin",clear);
  panel.addEventListener("focusout",()=>setTimeout(arm,0));
  menu.addEventListener("focusin",clear);menu.addEventListener("focusout",()=>setTimeout(arm,0));
  new MutationObserver(()=>{if(!menu.hidden){show();clear();}else arm();}).observe(menu,{attributes:true,attributeFilter:["hidden"]});
  call.addEventListener("pointerdown",e=>{if(e.target.closest("button,a,input,textarea,select,.dl-card-menu,video,iframe,.dl-mobile-voice-panel,.dl-mobile-voice-reveal"))return;gesture={x:e.clientX,y:e.clientY,id:e.pointerId};},{passive:true});
  call.addEventListener("pointerup",e=>{if(!gesture||gesture.id!==e.pointerId)return;const moved=Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>10;gesture=null;if(!moved){if(call.classList.contains("dl-auto-hide-ui"))show();else arm();}},{passive:true});
  call.addEventListener("pointercancel",()=>gesture=null,{passive:true});
  const cleanup=new MutationObserver(()=>{if(!call.isConnected){clear();cleanup.disconnect();}else if(screenMenu()||voiceDialog()){show();clear();}else if(!timer&&!menuOpen())arm();});
  cleanup.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["data-dialog-type"]});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)clear();else if(call.isConnected)show();});
  show();
 }
 window.DiamondMobileVoiceChrome=Object.freeze({mount});
})();