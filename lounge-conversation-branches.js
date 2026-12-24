/* In-memory version history for Lounge's embedded conversation surfaces.
 * Keep original DOM nodes (including controls) and the host's bounded message
 * history. No branch is persisted or shared outside the active page.
 */
(() => {
 const copy=state=>structuredClone(state);
 function create(container,{getState,setState,isBusy}){
  let versions=[null],active=0,locked=false;
  const nav=document.createElement("nav");nav.className="dl-conversation-versions";nav.hidden=true;nav.setAttribute("aria-label","Conversation versions");
  nav.style.cssText="display:none;flex:0 0 auto;align-items:center;justify-content:center;gap:8px;padding:3px 8px;color:inherit;font:11px system-ui,sans-serif";
  const previous=document.createElement("button"),next=document.createElement("button"),label=document.createElement("span");
  for(const [button,text,aria] of [[previous,"‹","Previous conversation version"],[next,"›","Next conversation version"]]){button.type="button";button.textContent=text;button.setAttribute("aria-label",aria);button.style.cssText="background:transparent;color:inherit;min-width:36px;min-height:28px;border:1px solid currentColor;border-radius:7px;cursor:pointer";}
  nav.append(previous,label,next);container.before(nav);
  const snapshot=()=>({nodes:[...container.childNodes],state:copy(getState()),scrollTop:container.scrollTop});
  function restore(version){container.replaceChildren(...version.nodes);setState(copy(version.state));container.scrollTop=version.scrollTop;}
  function render(){nav.hidden=versions.length<2;nav.style.display=nav.hidden?"none":"flex";label.textContent="Version "+(active+1)+" / "+versions.length;previous.disabled=locked||active===0;next.disabled=locked||active===versions.length-1;}
  function switchTo(index){if(locked||isBusy()||index<0||index>=versions.length||index===active)return;versions[active]=snapshot();active=index;restore(versions[index]);render();}
  previous.onclick=()=>switchTo(active-1);next.onclick=()=>switchTo(active+1);
  render();
  return {
   async fork(row,beforeState,regenerate){
    if(locked||isBusy()||!row.isConnected)throw Error("Wait for Diamond to finish first.");
    const original=snapshot(),index=original.nodes.indexOf(row);
    if(index<0)throw Error("This message is no longer in the active conversation.");
    versions[active]=original;locked=true;render();
    try{
     container.replaceChildren(...original.nodes.slice(0,index));setState(copy(beforeState));
     const ok=await regenerate();
     if(ok!==true)throw Error("Diamond could not regenerate. Your original conversation is unchanged.");
     versions.push(snapshot());active=versions.length-1;
    }catch(error){restore(original);throw error;}
    finally{locked=false;render();}
   },
   reset(){versions=[null];active=0;locked=false;render();}
  };
 }
 window.DiamondLoungeConversationBranches=Object.freeze({create});
})();