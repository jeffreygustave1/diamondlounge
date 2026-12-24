/* One-time bridge from Lounge's existing authenticated/guest host forms to
 * DiamondChat's centrally hosted composer. The host retains its own transport,
 * consent, local commands and reply history; no composer UI is duplicated. */
(() => {
 const mounted=new WeakMap();
 function mount({form,draft,visibilityHost,idPrefix,canSend=()=>true,status,stopWake=()=>{},hostActions=[],onAction,isActionAllowed}){
  if(!form||!draft)return null;
  if(mounted.has(form))return mounted.get(form);
  const send=()=>{if(canSend()&&!draft.disabled&&draft.value.trim())form.requestSubmit();};
  const slot=form.querySelector("[data-lounge-composer-slot]");
  let shared=null;
  try{
   if(window.DiamondComposer?.mount&&slot){
    shared=window.DiamondComposer.mount({container:slot,draft,idPrefix,onSend:send,canSend:()=>canSend()&&!draft.disabled,
     isMember:()=>false,allowModes:false,allowVoice:true,allowScreen:false,stopWake,status,hostActions,onAction,isActionAllowed});
    if(!shared)throw Error("Shared composer unavailable");
    shared.refs?.talk?.addEventListener("click",stopWake,{capture:true});
    visibilityHost?.addEventListener("pointerdown",event=>{if(!slot.contains(event.target))shared.close?.();},{capture:true});
    form.dataset.diamondComposer="canonical";
   }
  }catch(error){console.warn("Shared Diamond composer could not mount",error?.message);}
  if(!shared){
   // Keep text usable if the shared asset could not load. This fallback is
   // never installed alongside the canonical keyboard implementation.
   form.dataset.diamondComposer="text-fallback";
   draft.addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){event.preventDefault();send();}});
  }
  const stop=()=>{shared?.reset?.();shared?.close?.();};
  const observe=visibilityHost&&new MutationObserver(()=>{if(visibilityHost.hidden)stop();});
  observe?.observe(visibilityHost,{attributes:true,attributeFilter:["hidden"]});
  const api={stop,menuOpen:()=>Boolean(shared?.refs?.menu&&!shared.refs.menu.hidden),closeMenu:()=>shared?.close?.(true),captureReply:()=>shared?.captureReply?.()??null,speakReply:(text,token)=>Boolean(shared?.speakReply?.(text,token)),refresh:()=>(shared?.refreshAccess?.(),shared?.refreshActions?.())};
  mounted.set(form,api);return api;
 }
 window.DiamondLoungeComposer=Object.freeze({mount});
})();