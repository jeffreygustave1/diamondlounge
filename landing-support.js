(() => {
  const backdrop=document.getElementById("landingSupportBackdrop");
  const panel=document.getElementById("landingSupportPanel");
  const openButton=document.getElementById("landingSupportOpen");
  const closeButton=document.getElementById("landingSupportClose");
  const messagesEl=document.getElementById("landingSupportMessages");
  const topics=document.getElementById("landingSupportTopics");
  const form=document.getElementById("landingSupportForm");
  const input=document.getElementById("landingSupportInput");
  if(!panel||!backdrop||!openButton||!messagesEl||!form||!input)return;
  const endpoint="https://diamond-support-ai.jeffreygustave1.workers.dev/diamondchat";
  const history=[];
  let branches;function branchManager(){return branches ||= window.DiamondLoungeConversationBranches?.create(messagesEl,{getState:()=>history,setState:state=>{history.splice(0,history.length,...state);},isBusy:()=>busy});}
  let busy=false,started=false,previousFocus=null;
  const composer=window.DiamondLoungeComposer?.mount({form,draft:input,visibilityHost:backdrop,idPrefix:"loungePublic",canSend:()=>!busy,status:document.getElementById("landingSupportComposerStatus")});
  function addMessage(text,role="assistant",options={}){
    const row=document.createElement("div");row.className="landing-support-message-row"+(role==="user"?" user":"");
    const bubble=document.createElement("div");bubble.className="landing-support-message";if(role==="user"||!window.DiamondMessageRenderer)bubble.textContent=text;else window.DiamondMessageRenderer.render(bubble,String(text));
    const stack=document.createElement("div");stack.className=role==="user"?"landing-support-user-stack":"landing-support-assistant-stack";stack.append(bubble);row.append(stack);
    messagesEl.appendChild(row);if(role==="assistant"&&options.actions!==false)window.DiamondMessageActions?.attach(stack,{text,role:"assistant",row,dialogHost:panel,onRegenerate:options.onRegenerate});messagesEl.scrollTop=messagesEl.scrollHeight;return row;
  }
  function start(){
    if(started)return;started=true;
    addMessage("Welcome to Diamond Lounge. I'm Diamond 💎. I can help with signing in, creating an account, password resets, and getting started. What can I help you with?");
  }
  function positionPanel(){
    if(!openButton||!panel)return;
    // On touch layouts the card remains anchored to the viewport, not a scrolling header.
    if(window.matchMedia("(max-width:900px)").matches){
      const vv=window.visualViewport;const available=vv&&Math.abs(vv.scale-1)<.01?vv.height:window.innerHeight;
      Object.assign(panel.style,{position:"fixed",left:"12px",right:"12px",top:"max(12px, env(safe-area-inset-top))",bottom:"auto",width:"auto",height:"min(560px, calc(100dvh - 24px))",maxHeight:Math.max(180,available-24)+"px"});
      return;
    }
    panel.style.height="";
    const rect=openButton.getBoundingClientRect();
    const margin=12;
    const width=Math.min(390,window.innerWidth-margin*2);
    const left=Math.max(margin,Math.min(rect.left,window.innerWidth-width-margin));
    let top=rect.bottom+8;
    const available=window.innerHeight-top-margin;
    if(available<260)top=Math.max(margin,rect.top-Math.min(560,window.innerHeight-margin*2)-8);
    panel.style.position="fixed";
    panel.style.right="auto";
    panel.style.bottom="auto";
    panel.style.left=left+"px";
    panel.style.top=top+"px";
    panel.style.width=width+"px";
    panel.style.maxHeight="calc(100dvh - "+(top+margin)+"px)";
  }
  function configureMessageActions(){window.DiamondMessageActions?.hideScrollbars(messagesEl);}
  configureMessageActions();document.addEventListener("DOMContentLoaded",configureMessageActions,{once:true});
  function open(){
    previousFocus=document.activeElement;backdrop.hidden=false;positionPanel();start();panel.focus({preventScroll:true});
  }
  function close(){
    composer?.stop();backdrop.hidden=true;if(previousFocus&&previousFocus.focus)previousFocus.focus({preventScroll:true});
  }
  async function send(value){
    value=String(value||"").trim();if(!value||busy)return;
    const priorState=history.map(m=>({...m}));const row=addMessage(value,"user");
    window.DiamondMessageActions?.attach(row.firstElementChild,{text:value,role:"user",row,dialogHost:panel,editMode:"branch",onEdit:async revised=>{
      if(busy||!row.isConnected)throw new Error("Wait for Diamond to finish first.");
      const text=String(revised||"").trim();if(!text||text.length>1500)throw new Error("Enter a message of 1–1500 characters.");
      if(!branchManager())throw new Error("Version history is not available yet.");
      await branches.fork(row,priorState,()=>send(text));
    },onStatus:text=>{panel.dataset.messageActionStatus=text;}});
    history.push({role:"user",content:value});input.value="";
    const spokenTurn=composer?.captureReply();busy=true;input.disabled=true;
    const waiting=addMessage("Diamond is here with you…","assistant",{actions:false});
    try{
      const prior=history.slice(-8,-1).map(m=>({role:m.role,content:m.content.slice(0,1200)}));
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:value.slice(0,1500),history:prior,surface:"public-home",client_time:{captured_at:new Date().toISOString(),time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone||""}})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||("DiamondChat returned HTTP "+response.status));
      if(data.assistant!=="DiamondChat"||data.engine!=="diamond-core"||!data.version||!String(data.answer||"").trim())throw new Error("Could not verify the shared DiamondChat response.");
      panel.dataset.diamondchatEngine=data.engine;panel.dataset.diamondchatVersion=data.version;
      waiting.remove();
      const reply=String(data.answer);
      addMessage(reply,"assistant",{onRegenerate:async()=>{if(!branchManager())throw Error("Version history is unavailable.");await branches.fork(row,priorState,()=>send(value));}});history.push({role:"assistant",content:reply});if(!backdrop.hidden)composer?.speakReply(reply,spokenTurn);return true;
    }catch(error){
      waiting.remove();addMessage("I'm having trouble connecting right now. Please try again in a moment. "+String(error.message||""));return false;
    }finally{busy=false;input.disabled=false;if(!backdrop.hidden)input.focus({preventScroll:true});}
  }
  openButton.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();open();});
  // Delegated fallback keeps the launcher working if homepage scripts re-render the header.
  document.addEventListener("click",e=>{const trigger=e.target&&e.target.closest?e.target.closest("#landingSupportOpen"):null;if(trigger&&backdrop.hidden){e.preventDefault();open();}});
  window.addEventListener("resize",()=>{if(!backdrop.hidden)positionPanel();});
  window.visualViewport?.addEventListener("resize",()=>{if(!backdrop.hidden)positionPanel();});
  window.addEventListener("scroll",()=>{if(!backdrop.hidden)positionPanel();},true);
  closeButton?.addEventListener("click",close);
  // Dismiss on the completed outside click, not pointerdown, so the overlay
  // still intercepts the complete gesture and underlying page controls never activate.
  backdrop.addEventListener("pointerdown",e=>{if(!panel.contains(e.target))e.stopPropagation();});
  backdrop.addEventListener("click",e=>{if(backdrop.hidden||e.composedPath().includes(panel))return;e.preventDefault();e.stopImmediatePropagation();close();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!backdrop.hidden){if(composer?.menuOpen()){e.preventDefault();composer.closeMenu();}else close();}});
  form.addEventListener("submit",e=>{e.preventDefault();send(input.value);});
  topics?.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>send(b.textContent)));
})();