import {auth} from "./firebase.js";
const button=document.getElementById("diamondAssistantButton"),panel=document.getElementById("diamondAssistantPanel"),closeButton=document.getElementById("diamondAssistantClose"),listenButton=document.getElementById("diamondAssistantListen"),speechToggleButton=document.getElementById("diamondAssistantStopTalking"),statusNode=document.getElementById("diamondAssistantStatus"),textForm=document.getElementById("diamondAssistantTextForm"),textInput=document.getElementById("diamondAssistantText"),wakeWordToggle=document.getElementById("diamondAssistantWakeWord"),languageSelect=document.getElementById("diamondAssistantLanguage"),frame=document.getElementById("diamondAssistantListeningFrame"),chat=document.getElementById("diamondAssistantConversation");
let composer=null,attachmentMenu=null;
let branches;function branchManager(){return branches ||= window.DiamondLoungeConversationBranches?.create(chat,{getState:()=>({history,sharedChatHistory}),setState:state=>{history=state.history;sharedChatHistory=state.sharedChatHistory;pendingDM=null;},isBusy:()=>busy});}
const AI_ENDPOINT="https://diamond-support-ai.jeffreygustave1.workers.dev";
const DIAMONDCHAT_ENDPOINT=AI_ENDPOINT+"/diamondchat";
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
let recognition=null,listening=false,mode="push",wakeArmed=false,busy=false,speechEnabled=false,history=[],sharedChatHistory=[],availableVoices=[],selectedVoiceURI=localStorage.getItem("diamondAssistantVoiceURI")||"";
function updateFrame(active){if(!frame)return;if(!active){frame.hidden=true;return;}const a=document.querySelector(".servers")?.getBoundingClientRect(),b=document.getElementById("communitySidebar")?.getBoundingClientRect(),m=document.querySelector(".dashboard > main")?.getBoundingClientRect(),left=a?.left??0,right=b?.width?b.left:m?.right??innerWidth;Object.assign(frame.style,{left:Math.max(2,left+3)+"px",top:"5px",width:Math.max(0,right-left-6)+"px",height:Math.max(0,innerHeight-10)+"px"});frame.hidden=false;}
function setStatus(message,active=listening){if(statusNode){statusNode.textContent=message;statusNode.classList.toggle("is-active",active);}button?.classList.toggle("is-listening",active);if(listenButton){listenButton.textContent=active?"Stop listening":"Start listening";listenButton.setAttribute("aria-pressed",String(active));listenButton.disabled=busy;}updateFrame(active);}
const assistantBackgroundLockStyle=document.createElement("style");
assistantBackgroundLockStyle.textContent=`
html.dl-assistant-background-locked,
body.dl-assistant-background-locked{overscroll-behavior:none!important;touch-action:auto!important;}
body.dl-assistant-background-locked>:not(#diamondAssistantPanel):not(#diamondAssistantTouchShield),
body.dl-assistant-background-locked>:not(#diamondAssistantPanel):not(#diamondAssistantTouchShield) *{
 pointer-events:none!important;
 touch-action:none!important;
 user-select:none!important;
}
body.dl-assistant-background-locked>#diamondAssistantPanel{pointer-events:auto!important;overscroll-behavior:contain!important;}
body.dl-assistant-background-locked>#diamondAssistantTouchShield{display:block!important;pointer-events:auto!important;}
`;
(document.head||document.documentElement).appendChild(assistantBackgroundLockStyle);
const assistantBackgroundLocks=new Map();let assistantScrollLockSnapshot=null,assistantBodyObserver=null,assistantPreviousFocus=null;
function inertBackgroundElement(element){
 if(!(element instanceof HTMLElement)||element===panel||element.id==="diamondAssistantTouchShield")return;
 if(!assistantBackgroundLocks.has(element))assistantBackgroundLocks.set(element,element.inert);
 element.inert=true;
}
function setAssistantBackgroundLocked(locked){
 if(locked){
  document.documentElement.classList.add("dl-assistant-background-locked");
  document.body.classList.add("dl-assistant-background-locked");
  // DIAMOND is portaled directly under body. Native inert on every other body
  // child makes the entire dashboard non-interactive without disabling DIAMOND.
  Array.from(document.body.children).forEach(inertBackgroundElement);
  panel?.removeAttribute("inert");
  if(!assistantBodyObserver){
   assistantBodyObserver=new MutationObserver(records=>{
    for(const record of records)record.addedNodes.forEach(inertBackgroundElement);
   });
   assistantBodyObserver.observe(document.body,{childList:true});
  }
  if(!assistantScrollLockSnapshot){
   assistantScrollLockSnapshot={htmlOverflow:document.documentElement.style.overflow,bodyOverflow:document.body.style.overflow,x:window.scrollX,y:window.scrollY};
   document.documentElement.style.overflow="hidden";
   document.body.style.overflow="hidden";
  }
 }else{
  assistantBodyObserver?.disconnect();
  assistantBodyObserver=null;
  assistantBackgroundLocks.forEach((wasInert,element)=>{
   if(element.isConnected)element.inert=wasInert;
  });
  assistantBackgroundLocks.clear();
  document.documentElement.classList.remove("dl-assistant-background-locked");
  document.body.classList.remove("dl-assistant-background-locked");
  if(assistantScrollLockSnapshot){
   document.documentElement.style.overflow=assistantScrollLockSnapshot.htmlOverflow;
   document.body.style.overflow=assistantScrollLockSnapshot.bodyOverflow;
   const {x,y}=assistantScrollLockSnapshot;
   assistantScrollLockSnapshot=null;
   if(window.scrollX!==x||window.scrollY!==y)window.scrollTo(x,y);
  }
 }
}
function visibleFocusable(element){return element instanceof HTMLElement&&!element.hidden&&!element.closest("[inert]")&&element.getClientRects().length>0&&!element.matches(":disabled")&&getComputedStyle(element).visibility!=="hidden";}
function assistantFocusable(){
 return [...(panel?.querySelectorAll('button,input,textarea,select,a[href],summary,[tabindex]:not([tabindex="-1"])')||[])].filter(visibleFocusable).filter(el=>el.tabIndex>=0);
}
function focusAssistant(element){try{(element||panel)?.focus({preventScroll:true});}catch{}}
function openPanel(){
 if(!panel||!panel.hidden)return;
 assistantPreviousFocus=visibleFocusable(document.activeElement)&&document.activeElement!==document.body?document.activeElement:null;
 panel.hidden=false;setAssistantBackgroundLocked(true);button?.setAttribute("aria-expanded","true");
 positionPanel();syncAssistantTouchShield();composer?.refresh();attachmentMenu?.refreshActions?.();
 // Avoid opening the keyboard on phones; focus the close control first.
 focusAssistant(closeButton||assistantFocusable()[0]);
}
window.openDiamondAssistant = openPanel;
// Portal the assistant out of the dashboard stacking context. On iOS, a fixed child
// inside a transformed/isolated app shell can sit underneath page hit targets.
if(panel && panel.parentElement!==document.body)document.body.appendChild(panel);
// One canonical options menu owns every assistant tool. Selected host
// content replaces the conversation only while open; no duplicate toolbar.
const toolPane=document.getElementById("diamondAssistantToolPane");
const toolTitle=document.getElementById("diamondAssistantToolTitle");
const toolClose=document.getElementById("diamondAssistantToolClose");
const toolContents=toolPane?.querySelector(".dl-ai-assistant-tools-scroll");
const modePicker=panel?.querySelector(".dl-ai-mode-picker");
const toolList=[{id:"user-studio",label:"User Studio"},{id:"voice-studio",label:"Voice Studio"},{id:"voice-shop",label:"AI Voice Shop"},{id:"ai-settings",label:"AI Settings"},{id:"try-saying",label:"Try saying"},{id:"indicator-shop",label:"AI indicator light shop"}];
const toolAllowed=id=>Boolean(panel&&!panel.hidden&&toolContents?.querySelector('[data-assistant-tool="'+id+'"]'));
if(toolPane&&chat){
 chat.insertAdjacentElement("afterend",toolPane);
 const settings=toolContents?.querySelector('[data-assistant-tool="ai-settings"]');
 if(modePicker&&settings)settings.append(modePicker);
}
function openAssistantTool(id){
 if(!toolAllowed(id))return;
 const selected=toolList.find(item=>item.id===id);if(!selected)return;
 toolContents.querySelectorAll("[data-assistant-tool]").forEach(el=>{el.hidden=el.dataset.assistantTool!==id;el.open=!el.hidden;});
 toolTitle.textContent=selected.label;toolPane.hidden=false;chat.hidden=true;
 toolContents.scrollTop=0;focusAssistant(toolClose);
}
function closeAssistantTool(restore=true){
 if(!toolPane||toolPane.hidden)return;
 toolPane.hidden=true;chat.hidden=false;
 if(restore)focusAssistant(textForm.querySelector(".diamond-composer-launcher"));
}
toolClose?.addEventListener("click",()=>closeAssistantTool());
const assistantTouchShield=document.createElement("div");
assistantTouchShield.id="diamondAssistantTouchShield";
assistantTouchShield.setAttribute("aria-hidden","true");
Object.assign(assistantTouchShield.style,{position:"fixed",inset:"0",zIndex:"1000000",display:"none",background:"rgba(0,0,0,0.001)",pointerEvents:"none",touchAction:"none",userSelect:"none"});
document.body.appendChild(assistantTouchShield);
function syncAssistantTouchShield(){
  const open=!!panel&&!panel.hidden;
  // Capture hit-testing outside the dialog, while its native scrolling and
  // disclosure controls remain interactive above the shield.
  assistantTouchShield.style.display=open?"block":"none";
  assistantTouchShield.style.pointerEvents=open?"auto":"none";
  assistantTouchShield.style.zIndex="1000000";
  if(panel&&open){
   panel.style.zIndex="1000001";
   panel.style.pointerEvents="auto";
   panel.style.position="fixed";
  }
 }
 if(panel){["pointerdown","pointerup","touchstart","touchmove","touchend","touchcancel","wheel","click","dblclick","contextmenu","keydown","keyup"].forEach(type=>panel.addEventListener(type,event=>event.stopPropagation()));}
// iOS can occasionally hit-test a stale underlying layer on the first tap.
// Guard document capture only for events whose target is outside the open assistant;
// controls and native disclosure summaries inside DIAMOND keep their first tap.
function blockOutsideAssistantEvent(event){if(!panel||panel.hidden||panel.contains(event.target))return;event.stopImmediatePropagation();if(event.type==="click"){if(event.cancelable)event.preventDefault();closePanel();return;}if(["wheel","touchmove","contextmenu","dblclick"].includes(event.type)&&event.cancelable)event.preventDefault();}
["pointerdown","pointerup","mousedown","mouseup","touchstart","touchend","touchmove","wheel","click","dblclick","contextmenu"].forEach(type=>{
 const options={capture:true,passive:false};
 window.addEventListener(type,blockOutsideAssistantEvent,options);
 document.addEventListener(type,blockOutsideAssistantEvent,options);
});
// Handle Escape/Tab at window capture so background menu and media handlers
// cannot act on the same keystroke. Leave normal text editing to the dialog.
window.addEventListener("keydown",event=>{
 if(!panel||panel.hidden)return;
 if(event.key==="Escape"){
  event.preventDefault();event.stopImmediatePropagation();if(attachmentMenu?.refs?.menu&&!attachmentMenu.refs.menu.hidden){attachmentMenu.close(true);return;}if(composer?.menuOpen()){composer.closeMenu();return;}if(toolPane&&!toolPane.hidden){closeAssistantTool();return;}stopListening();closePanel();return;
 }
 if(event.key==="Tab"){
  const targets=assistantFocusable(),first=targets[0],last=targets[targets.length-1],active=document.activeElement;
  if(!targets.length||!panel.contains(active)||(!event.shiftKey&&active===last)||(event.shiftKey&&active===first)){
   event.preventDefault();event.stopImmediatePropagation();focusAssistant(event.shiftKey?last:first);return;
  }
 }
 if(!panel.contains(event.target)){event.preventDefault();event.stopImmediatePropagation();}
},{capture:true});
document.addEventListener("focusin",event=>{
 if(!panel||panel.hidden||panel.contains(event.target))return;
 event.stopImmediatePropagation();focusAssistant(assistantFocusable()[0]||closeButton);
},{capture:true});
function closePanel(){
 if(!panel||panel.hidden)return;
 closeAssistantTool(false);attachmentMenu?.close();composer?.stop();panel.hidden=true;assistantTouchShield.style.display="none";assistantTouchShield.style.pointerEvents="none";
 setAssistantBackgroundLocked(false);button?.setAttribute("aria-expanded","false");
 const previous=assistantPreviousFocus;assistantPreviousFocus=null;
 // The quick-action launcher itself is hidden after its menu closes.
 const fallback=document.getElementById("mainServerButton");
 focusAssistant(visibleFocusable(previous)?previous:visibleFocusable(fallback)?fallback:null);
}
window.closeDiamondAssistantForWatchdog=()=>{if(!panel||panel.hidden)return true;if(listening)stopListening("Assistant voice paused for diagnostics.");if(speechEnabled)stopTalking();closePanel();return true;};
function positionPanel(){if(!panel||panel.hidden)return;if(window.matchMedia("(max-width: 900px)").matches){panel.style.left="0px";panel.style.top="0px";panel.style.right="0px";panel.style.bottom="0px";return;}if(!button)return;panel.style.right="";panel.style.bottom="";const r=button.getBoundingClientRect(),w=panel.getBoundingClientRect().width;panel.style.left=Math.min(Math.max(8,r.right+10),innerWidth-w-8)+"px";panel.style.top=Math.min(Math.max(8,r.top),innerHeight-panel.offsetHeight-8)+"px";}
function addLine(value,kind="reply",options={}){if(!chat)return;const p=document.createElement(kind==="user"?"p":"div");p.className="dl-ai-line "+(kind==="user"?"dl-ai-user":"dl-ai-reply");if(kind==="user"||!window.DiamondMessageRenderer)p.textContent=value;else window.DiamondMessageRenderer.render(p,String(value));const row=document.createElement("div");row.className=kind==="user"?"dl-ai-user-turn":"dl-ai-reply-turn";row.append(p);chat.append(row);if(kind!=="user")window.DiamondMessageActions?.attach(row,{text:String(value),role:"assistant",row,dialogHost:panel,onRegenerate:options.onRegenerate});chat.scrollTop=chat.scrollHeight;return row;}
function configureMessageActions(){window.DiamondMessageActions?.hideScrollbars(chat);}
configureMessageActions();document.addEventListener("DOMContentLoaded",configureMessageActions,{once:true});
function populateAssistantVoices(){
 if(!("speechSynthesis"in window))return;
 availableVoices=speechSynthesis.getVoices()||[];
 const select=document.getElementById("diamondAssistantVoiceSelect");if(!select)return;
 const previous=selectedVoiceURI;select.replaceChildren();
 const automatic=document.createElement("option");automatic.value="";automatic.textContent="Automatic · best available";select.append(automatic);
 availableVoices.forEach(voice=>{const option=document.createElement("option");option.value=voice.voiceURI;option.textContent=voice.name+" · "+voice.lang+(voice.default?" · system default":"");select.append(option);});
 if(previous&&availableVoices.some(v=>v.voiceURI===previous))select.value=previous;
 else{
  const preferred=availableVoices.find(v=>/siri|samantha|ava|jenny|aria|zira|susan|karen|moira|tessa|female/i.test(v.name)&&/^en/i.test(v.lang))
   ||availableVoices.find(v=>/^en/i.test(v.lang)&&/natural|enhanced|premium/i.test(v.name))
   ||availableVoices.find(v=>/^en/i.test(v.lang));
  selectedVoiceURI=preferred?.voiceURI||"";select.value=selectedVoiceURI;
  if(selectedVoiceURI)localStorage.setItem("diamondAssistantVoiceURI",selectedVoiceURI);
 }
 const note=document.getElementById("diamondAssistantVoiceAvailability");
 if(note)note.textContent=availableVoices.length?availableVoices.length+" system voices available on this device. Voice quality and options depend on your browser and operating system.":"No system voices have loaded yet. Try again after the page finishes loading.";
}
function speak(value){
 if(!speechEnabled||!("speechSynthesis"in window))return;
 speechSynthesis.cancel();
 const u=new SpeechSynthesisUtterance(value);u.lang=languageSelect?.value||"en-US";
 const chosen=availableVoices.find(v=>v.voiceURI===selectedVoiceURI);if(chosen){u.voice=chosen;u.lang=chosen.lang||u.lang;}
 u.rate=Number(document.getElementById("diamondAssistantVoiceRate")?.value||"0.98");
 u.pitch=Number(document.getElementById("diamondAssistantVoicePitch")?.value||"1.08");
 speechSynthesis.speak(u);
}
function stopTalking(){
 speechEnabled=false;
 if("speechSynthesis"in window)speechSynthesis.cancel();
 if(speechToggleButton){speechToggleButton.textContent="Start talking";speechToggleButton.title="Allow DIAMOND to speak again";speechToggleButton.setAttribute("aria-pressed","true");}
 setStatus("Voice replies are off. DIAMOND will stay silent until you choose Start talking.",false);
}
function startTalking(){
 speechEnabled=true;
 if(speechToggleButton){speechToggleButton.textContent="Stop talking";speechToggleButton.title="Immediately stop DIAMOND’s spoken responses";speechToggleButton.setAttribute("aria-pressed","false");}
 setStatus("Voice replies are on.",false);
}
function rememberMessage(role,content){history.push({role,content:String(content||"").slice(0,role==="assistant"?3500:1500)});history=history.slice(-20);}
function reply(value){rememberMessage("assistant",value);addLine(value);setStatus(value);speak(value);}
function setMode(next){mode=next;panel?.querySelectorAll("[data-assistant-mode]").forEach(x=>x.classList.toggle("is-selected",x.dataset.assistantMode===mode));setStatus(mode==="handsfree"?"Wake-word mode selected. Keep this tab open while listening.":mode==="text"?"Text mode selected. Type below.":"Push-to-talk selected. Start listening before speaking.");}
function minimizeCards(){const selectors=".dl-screen-share-expanded,.dl-card-focused,.dl-card-pinned,.dl-watch-card-expanded,.social-card-expanded";const cards=[...document.querySelectorAll(selectors)];let n=0;cards.forEach(card=>{const b=[...card.querySelectorAll("button[aria-label],button[title]")].find(x=>/minimize|collapse/i.test((x.getAttribute("aria-label")||"")+" "+x.title));if(b){b.click();n++;}else{card.classList.remove("dl-screen-share-expanded","dl-card-focused","dl-card-pinned","dl-watch-card-expanded","social-card-expanded");n++;}});return n;}
function expandScreen(){const el=document.querySelector("#remoteScreenStage video,#remoteScreenStage .screen-share-card,.remote-screen-stage video,.dl-screen-share-card,.created-server-screen-share-tile,.remote-video-screen,.created-server-voice-stage .screen-share-tile");if(!el)return false;const tile=el.closest(".dl-screen-share-tile,.screen-share-card,.remote-screen-tile,.voice-screen-card,.created-server-voice-stage")||el;const b=tile.querySelector('[aria-label*="Expand" i],[title*="Expand" i],.dl-screen-share-expand');if(b)b.click();else tile.classList.add("dl-screen-share-expanded");return true;}
async function askAI(text,turn){
 if(busy)return;const spokenTurn=composer?.captureReply();busy=true;setStatus("Diamond is thinking…");if(listenButton)listenButton.disabled=true;
 try{
  // Only normal DiamondChat dialogue reaches the shared engine. Local commands,
  // DM recipients, repair telemetry and support context stay with the Lounge.
  const message=String(text||"").trim().slice(0,4000);
  const response=await fetch(DIAMONDCHAT_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message,history:sharedChatHistory.slice(-8),client_time:{captured_at:new Date().toISOString(),time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone||""}})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"DiamondChat returned HTTP "+response.status);
  const answer=typeof data.answer==="string"?data.answer.trim():"";
  if(!answer||data.assistant!=="DiamondChat"||data.engine!=="diamond-core"||!data.version)throw new Error("Could not verify the shared DiamondChat response.");
  sharedChatHistory.push({role:"user",content:message},{role:"assistant",content:answer.slice(0,4000)});
  sharedChatHistory=sharedChatHistory.slice(-8);
  if(panel){panel.dataset.diamondchatEngine=data.engine;panel.dataset.diamondchatVersion=data.version;}
  rememberMessage("assistant",answer);addLine(answer,"reply",{onRegenerate:turn?async()=>{if(!branchManager())throw Error("Version history is unavailable.");await branches.fork(turn.row,{history:turn.priorHistory,sharedChatHistory:turn.priorSharedHistory},()=>handleInput(turn.original,{regenerate:true}));}:undefined});setStatus("");if(!panel?.hidden&&!composer?.speakReply(answer,spokenTurn))speak(answer);return true;
 }catch(e){reply("I’m having trouble connecting right now. "+(e.message||"Please try again in a moment."));return false;}
 finally{busy=false;if(listenButton)listenButton.disabled=listening;}
}
let pendingDM=null;
async function processCommand(raw,turn){let c=String(raw||"").trim().replace(/^(hey\s+)?diamond\b[, ]*/i,"").trim();if(!c)return;const n=c.toLowerCase().replace(/[.!?]+$/,"");
if(pendingDM){if(pendingDM.step==="recipient"){pendingDM.name=c;pendingDM.step="message";reply("What would you like me to say to "+c+"?");return;}if(pendingDM.step==="message"){pendingDM.text=c;pendingDM.step="confirm";reply("I’m ready to send this to "+pendingDM.name+": “"+c+"”. Say yes to send, or no to cancel.");return;}if(pendingDM.step==="confirm"){if(/^(yes|send|confirm|send it)$/i.test(n)){const p=pendingDM;pendingDM=null;setStatus("Finding member and sending…");let result;try{if(typeof window.diamondAssistantSendDM!=="function")throw new Error("The private-message service is not ready. Refresh Diamond Lounge and try again.");result=await window.diamondAssistantSendDM(p.name,p.text);}catch(error){console.error("DIAMOND DM command failed:",error);reply("I couldn't complete that private message. "+(error?.message||"Please try again."));return;}reply(result?.ok?("Message sent to "+result.name+"."):(result?.message||"I couldn't send that message. Nothing was sent."));return;}if(/^(no|cancel|stop)$/i.test(n)){pendingDM=null;reply("Cancelled. Nothing was sent.");return;}reply("Please say yes to send or no to cancel.");return;}}
if(/^(what time is it|time|tell me the time)$/.test(n)){reply("It’s "+new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(new Date())+".");return;}
if(/^(minimi[sz]e|collapse|hide) (all )?(the )?(cards|tiles)$/.test(n)){const count=minimizeCards();reply(count?"Done — minimized "+count+" expanded card(s).":"I don’t see any expanded cards.");return;}
if(/^(expand|open|enlarge) (the )?(screen|screen sharing|screen share)$/.test(n)){reply(expandScreen()?"Opening the shared screen.":"I don’t see an active screen share.");return;}
if(/^(send (a )?message|message someone|dm someone|send a dm)$/.test(n)){pendingDM={step:"recipient"};reply("Sure — who would you like to message?");return;}
const direct=c.match(/^(?:send (?:a )?message to|message)\s+(.+?)\s+(?:saying|that says)\s+(.+)$/i);if(direct){pendingDM={step:"confirm",name:direct[1],text:direct[2]};reply("I can send this to "+direct[1]+": “"+direct[2]+"”. Say yes to confirm or no to cancel.");return;}
const vol=c.match(/^(?:set )?(.+?)(?:'s)? volume to (\d{1,2})$/i);if(vol){const result=window.diamondAssistantSetVolume?.(vol[1],Number(vol[2]));reply(result||"Individual volume control isn't available for that member right now.");return;}
if(/^(help|commands|what can you do|show commands)$/.test(n)){reply("I can chat with you, answer questions, tell you the time, minimize expanded cards, expand a screen share, adjust a voice member’s volume when their control is available, and send a private message after you confirm the recipient and message. Try asking me anything.");return;}
if(/^(clear|erase) (the )?(assistant )?(conversation|chat)$/.test(n)){chat?.replaceChildren();history=[];sharedChatHistory=[];branches?.reset();reply("Conversation cleared. What would you like to talk about?");return;}
await askAI(c,turn);}
async function handleInput(value,{regenerate=false}={}){const text=String(value||"").trim();if(!text||busy)return;const priorHistory=history.map(m=>({...m})),priorSharedHistory=sharedChatHistory.map(m=>({...m}));const row=addLine(text,"user");
 window.DiamondMessageActions?.attach(row,{text,role:"user",row,dialogHost:panel,editMode:"branch",onEdit:async revised=>{if(busy||!row.isConnected)throw new Error("Wait for Diamond to finish first.");const nextText=String(revised||"").trim();if(!nextText||nextText.length>500)throw new Error("Enter a message of 1–500 characters.");if(!branchManager())throw new Error("Version history is not available yet.");pendingDM=null;await branches.fork(row,{history:priorHistory,sharedChatHistory:priorSharedHistory},()=>handleInput(nextText,{regenerate:true}));},onStatus:value=>{if(panel)panel.dataset.messageActionStatus=value;}});
 rememberMessage("user",text);
 // A revised turn is conversation only: never replay a voice or DM command that may have already executed.
 const turn={row,priorHistory,priorSharedHistory,original:text};if(regenerate)return await askAI(text,turn);return await processCommand(text,turn);
}
function stopListening(message="Listening stopped."){listening=false;wakeArmed=false;try{recognition?.stop();}catch{}setStatus(message,false);}
function startListening(){if(!SpeechRecognition){reply("Speech recognition isn’t supported in this browser. You can still chat with me in Text mode.");return;}if(listening)return;try{recognition=new SpeechRecognition();recognition.continuous=mode==="handsfree";recognition.interimResults=false;recognition.lang=languageSelect?.value||"en-US";recognition.onstart=()=>{listening=true;setStatus(mode==="handsfree"?"Listening for Hey DIAMOND…":"Listening. Speak now.",true);};recognition.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){if(!e.results[i].isFinal)continue;const heard=e.results[i][0].transcript.trim();if(!heard)continue;if(mode==="handsfree"&&wakeWordToggle?.checked){const match=heard.match(/hey\s+diamond\b[, ]*(.*)$/i);if(match){if(match[1].trim())handleInput(match[1].trim());else{wakeArmed=true;reply("I’m listening. What would you like?");}}else if(wakeArmed){wakeArmed=false;handleInput(heard);}}else{handleInput(heard);if(mode==="push")stopListening("I’m here when you need me.");}}};recognition.onerror=e=>{listening=false;setStatus(e.error==="not-allowed"?"Microphone permission is blocked. Allow it in browser site settings.":"I couldn’t hear that ("+e.error+"). Try again or use Text mode.",false);};recognition.onend=()=>{if(listening&&mode==="handsfree"){listening=false;setTimeout(()=>{if(!panel?.hidden&&mode==="handsfree")startListening();},400);}else{listening=false;button?.classList.remove("is-listening");if(frame)frame.hidden=true;if(listenButton){listenButton.textContent="Start listening";listenButton.setAttribute("aria-pressed","false");listenButton.disabled=busy;}}};recognition.start();}catch(e){setStatus("Could not start listening. Check microphone permission.");}}
composer=window.DiamondLoungeComposer?.mount({form:textForm,draft:textInput,visibilityHost:panel,idPrefix:"loungeAssistant",hostActions:toolList,onAction:openAssistantTool,isActionAllowed:toolAllowed,canSend:()=>!busy,status:document.getElementById("diamondAssistantComposerStatus"),stopWake:()=>{if(listening)stopListening("Foreground voice typing selected.");if(speechEnabled)stopTalking();}});
// The shared left plus exposes only actual Lounge media tools. It never
// starts capture or uploads a file until the user explicitly selects it.
const plusSlot=document.getElementById("diamondAssistantPlus");
const plusStatus=document.getElementById("diamondAssistantComposerStatus");
const memberMediaAccess=()=>Boolean(auth.currentUser?.uid&&auth.currentUser.isAnonymous===false&&!panel?.hidden&&!busy);
if(plusSlot&&window.DiamondComposer?.mountPlus){
 attachmentMenu=window.DiamondComposer.mountPlus({container:plusSlot,idPrefix:"lounge-ai-attach",
  actions:[{id:"media",label:"Choose image or video",description:"A selected image is analyzed; video stays local until you choose a frame."},{id:"camera-studio",label:"Open camera studio",description:"Open controls to start a local camera preview yourself."}],
  isActionAllowed:memberMediaAccess,onAction:id=>{
   if(!memberMediaAccess())return;
   openAssistantTool("user-studio");
   if(id==="media")document.getElementById("diamondAssistantImageUpload")?.click();
  },status:plusStatus});
 auth.onAuthStateChanged(()=>attachmentMenu?.refreshActions?.());
 panel?.addEventListener("pointerdown",event=>{if(!plusSlot.contains(event.target))attachmentMenu?.close();},{capture:true});
 plusSlot.addEventListener("click",event=>{
  if(event.target.closest("button")===attachmentMenu?.refs?.launcher&&!auth.currentUser?.uid){if(plusStatus)plusStatus.textContent="Sign in to use media attachments.";}
  else if(event.target.closest("button")===attachmentMenu?.refs?.launcher&&auth.currentUser?.isAnonymous){if(plusStatus)plusStatus.textContent="Media attachments from this menu are for member accounts.";}
 },{capture:true});
}
listenButton?.addEventListener("click",()=>composer?.stop(),{capture:true});speechToggleButton?.addEventListener("click",()=>composer?.stop(),{capture:true});
button?.addEventListener("click",()=>panel?.hidden?openPanel():closePanel());closeButton?.addEventListener("click",closePanel);panel?.querySelectorAll("[data-assistant-mode]").forEach(x=>x.addEventListener("click",()=>setMode(x.dataset.assistantMode)));listenButton?.addEventListener("click",()=>listening?stopListening():startListening());speechToggleButton?.addEventListener("click",()=>speechEnabled?stopTalking():startTalking());document.getElementById("diamondAssistantMicTest")?.addEventListener("click",async e=>{const b=e.currentTarget;b.disabled=true;try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});stream.getTracks().forEach(t=>t.stop());reply("Microphone permission is working. Start listening when ready.");}catch{reply("Microphone access is blocked or unavailable. Check browser site settings.");}finally{b.disabled=false;}});textForm?.addEventListener("submit",e=>{e.preventDefault();const v=textInput?.value.trim();if(!v)return;closeAssistantTool(false);textInput.value="";textInput?.blur();focusAssistant(panel);if(panel)panel.scrollTop=0;handleInput(v);});window.addEventListener("resize",()=>{if(listening)updateFrame(true);positionPanel();syncAssistantTouchShield();});window.addEventListener("scroll",positionPanel,true);panel?.querySelector('[data-assistant-mode="push"]')?.classList.add("is-selected");
if("speechSynthesis"in window){populateAssistantVoices();speechSynthesis.addEventListener?.("voiceschanged",populateAssistantVoices);}
document.getElementById("diamondAssistantVoiceSelect")?.addEventListener("change",e=>{selectedVoiceURI=e.target.value;localStorage.setItem("diamondAssistantVoiceURI",selectedVoiceURI);setStatus(selectedVoiceURI?"Voice selected.":"Automatic voice selected.");});
document.getElementById("diamondAssistantVoicePreview")?.addEventListener("click",()=>speak("Hello, I'm DIAMOND. How can I help you today?"));
["diamondAssistantVoiceRate","diamondAssistantVoicePitch"].forEach(id=>document.getElementById(id)?.addEventListener("input",e=>{const out=document.getElementById(id+"Value");if(out)out.textContent=Number(e.target.value).toFixed(2);}));
document.querySelectorAll("[data-ai-voice-preview]").forEach(b=>b.addEventListener("click",()=>{const kind=b.dataset.aiVoicePreview;const phrase=kind==="feminine"?"Hello, I'm DIAMOND. I'm here whenever you need me.":"Hello. I'm DIAMOND, your AI assistant. What can I help you with?";const list=availableVoices.filter(v=>/^en/i.test(v.lang));const pattern=kind==="feminine"?/siri|samantha|ava|jenny|aria|zira|susan|karen|moira|tessa|female/i:/david|mark|guy|daniel|male|james/i;const voice=list.find(v=>pattern.test(v.name));if(voice){const old=selectedVoiceURI;selectedVoiceURI=voice.voiceURI;speak(phrase);selectedVoiceURI=old;}else speak(phrase);}));
document.querySelectorAll("[data-ai-voice-buy]").forEach(b=>b.addEventListener("click",()=>{const note=document.getElementById("diamondAssistantVoiceShopStatus");if(typeof window.diamondAssistantPurchaseVoice==="function")window.diamondAssistantPurchaseVoice(b.dataset.aiVoiceBuy,b,note);else if(note)note.textContent="Secure voice-pack checkout is being connected."; }));
document.querySelectorAll("[data-ai-light]").forEach(x=>x.addEventListener("click",()=>{const s=document.getElementById("diamondAssistantLightStatus");if(x.dataset.aiLight==="green"){if(s)s.textContent="Current indicator: Green · Free";return;}if(s)s.textContent=x.dataset.aiLight.toUpperCase()+" is a premium preview. Checkout and entitlement verification are not connected yet."; }));


const visualStatus=document.getElementById("diamondAssistantVisualStatus");
const imagePrompt=document.getElementById("diamondAssistantImagePrompt");
const generateImageButton=document.getElementById("diamondAssistantGenerateImage");
const generateImageStatus=document.getElementById("diamondAssistantGenerateStatus");
const generatedImage=document.getElementById("diamondAssistantGeneratedImage");
const downloadGeneratedImage=document.getElementById("diamondAssistantDownloadImage");
function imageGenerationMessage(message){if(generateImageStatus)generateImageStatus.textContent=message;}
generateImageButton?.addEventListener("click",async()=>{
 const prompt=String(imagePrompt?.value||"").trim();
 if(!prompt){imageGenerationMessage("Describe the image first, then press Generate image.");imagePrompt?.focus();return;}
 if(busy){imageGenerationMessage("DIAMOND is finishing another request. Try again in a moment.");return;}
 busy=true;generateImageButton.disabled=true;imageGenerationMessage("Creating your image with the free FLUX model…");
 try{
  const response=await fetch(AI_ENDPOINT+"/generate-image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"Image generation is unavailable.");
  const imageUrl=String(data.image_url||"");
  if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(imageUrl))throw new Error("The image service returned an invalid image.");
  generatedImage.src=imageUrl;generatedImage.hidden=false;
  downloadGeneratedImage.href=imageUrl;downloadGeneratedImage.hidden=false;
  addLine("I created your image. You can view it above and save it to your device.");
  imageGenerationMessage("Image created. Save it before closing this panel if you want to keep a copy.");
 }catch(error){imageGenerationMessage("I couldn't create that image. "+(error.message||"Please try again.")+" No paid fallback was used.");}
 finally{busy=false;generateImageButton.disabled=false;if(listenButton)listenButton.disabled=listening;}
});
const cameraStart=document.getElementById("diamondAssistantCameraStart");
const cameraCapture=document.getElementById("diamondAssistantCameraCapture");
const cameraStop=document.getElementById("diamondAssistantCameraStop");
const cameraPreview=document.getElementById("diamondAssistantCameraPreview");
const videoPreview=document.getElementById("diamondAssistantVideoPreview");
const captureCanvas=document.getElementById("diamondAssistantCaptureCanvas");
const imageUpload=document.getElementById("diamondAssistantImageUpload");
const exportGifButton=document.getElementById("diamondAssistantExportGif");
const gifDownload=document.getElementById("diamondAssistantGifDownload");
const gifStatus=document.getElementById("diamondAssistantGifStatus");
let selectedVideoUrl=null;
function gifMessage(message){if(gifStatus)gifStatus.textContent=message;}
let visualStream=null;
function visualMessage(message){if(visualStatus)visualStatus.textContent=message;}
function stopVisualCamera(){
 if(visualStream)visualStream.getTracks().forEach(track=>track.stop());
 visualStream=null;
 if(cameraPreview){cameraPreview.pause();cameraPreview.srcObject=null;cameraPreview.hidden=true;}
 if(cameraStart)cameraStart.disabled=false;
 if(cameraCapture)cameraCapture.disabled=true;
 if(cameraStop)cameraStop.disabled=true;
 visualMessage("Camera is off. No video is being captured.");
}
async function sendVisualFrame(dataUrl,question){
 if(busy)return;
 if(!/^data:image\/(jpeg|png|webp);base64,/i.test(dataUrl)||dataUrl.length>1200000){reply("That image is too large or uses an unsupported format. Try a smaller JPEG, PNG, or WebP image.");return;}
 busy=true;setStatus("DIAMOND is examining the image…");
 try{
  const response=await fetch(AI_ENDPOINT+"/vision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({image:dataUrl,prompt:String(question||"Describe what you see and answer the user's question.").slice(0,700)})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"Visual analysis is unavailable.");
  const answer=String(data.reply||"I couldn't interpret that image.");
  rememberMessage("user","[Shared image] "+String(question||"What do you see?").slice(0,500));
  rememberMessage("assistant",answer);addLine(answer);setStatus("");speak(answer);
 }catch(error){reply("I couldn't analyze that image. "+(error.message||"Please try again."));}
 finally{busy=false;if(listenButton)listenButton.disabled=listening;}
}
cameraStart?.addEventListener("click",async()=>{
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw new Error("Camera access is not supported in this browser.");
  visualStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment",width:{ideal:1280},height:{ideal:720}},audio:false});
  cameraPreview.srcObject=visualStream;cameraPreview.hidden=false;
  await cameraPreview.play();cameraStart.disabled=true;cameraCapture.disabled=false;cameraStop.disabled=false;
  visualMessage("Camera is live locally. Press Ask about this frame to send one still image to DIAMOND.");
 }catch(error){stopVisualCamera();visualMessage(error.message||"Camera permission was denied.");}
});
cameraCapture?.addEventListener("click",()=>{
 if(!cameraPreview?.videoWidth||!captureCanvas)return;
 const scale=Math.min(1,960/cameraPreview.videoWidth);
 captureCanvas.width=Math.round(cameraPreview.videoWidth*scale);captureCanvas.height=Math.round(cameraPreview.videoHeight*scale);
 const ctx=captureCanvas.getContext("2d");ctx.drawImage(cameraPreview,0,0,captureCanvas.width,captureCanvas.height);
 sendVisualFrame(captureCanvas.toDataURL("image/jpeg",.78),"Describe this camera frame and help me with what I'm looking at.");
});
cameraStop?.addEventListener("click",stopVisualCamera);
imageUpload?.addEventListener("change",async()=>{
 const file=imageUpload.files?.[0];if(!file)return;
 try{
  if(file.type.startsWith("image/")){
   const img=new Image();const url=URL.createObjectURL(file);
   await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});
   const scale=Math.min(1,960/img.width);captureCanvas.width=Math.round(img.width*scale);captureCanvas.height=Math.round(img.height*scale);
   captureCanvas.getContext("2d").drawImage(img,0,0,captureCanvas.width,captureCanvas.height);URL.revokeObjectURL(url);
   await sendVisualFrame(captureCanvas.toDataURL("image/jpeg",.78),"Please analyze this image and answer what is visible.");
  }else if(file.type.startsWith("video/")){
   if(selectedVideoUrl)URL.revokeObjectURL(selectedVideoUrl);
   selectedVideoUrl=URL.createObjectURL(file);videoPreview.src=selectedVideoUrl;videoPreview.hidden=false;
   if(exportGifButton)exportGifButton.hidden=false;
   if(gifDownload){gifDownload.hidden=true;gifDownload.removeAttribute("href");}
   if(exportGifButton)exportGifButton.disabled=true;
   videoPreview.onloadedmetadata=()=>{
    if(exportGifButton)exportGifButton.disabled=!(Number.isFinite(videoPreview.duration)&&videoPreview.duration>0);
    gifMessage("Ready. Export up to 4 seconds from the current playhead position. Frames stay on this device.");
   };
   visualMessage("Video loaded locally. Play or pause at the moment you want DIAMOND to inspect, then use Capture video frame or export an animated GIF.");
   const captureVideoFrame=()=>{
    if(!videoPreview.videoWidth)return;
    const scale=Math.min(1,960/videoPreview.videoWidth);captureCanvas.width=Math.round(videoPreview.videoWidth*scale);captureCanvas.height=Math.round(videoPreview.videoHeight*scale);
    captureCanvas.getContext("2d").drawImage(videoPreview,0,0,captureCanvas.width,captureCanvas.height);
    sendVisualFrame(captureCanvas.toDataURL("image/jpeg",.78),"Analyze this selected frame from the user's video.");
   };
   let captureButton=document.getElementById("diamondAssistantVideoFrame");
   if(!captureButton){captureButton=document.createElement("button");captureButton.type="button";captureButton.id="diamondAssistantVideoFrame";captureButton.textContent="Ask about current video frame";videoPreview.insertAdjacentElement("afterend",captureButton);captureButton.addEventListener("click",captureVideoFrame);}
  }else throw new Error("Choose an image or video file.");
 }catch(error){reply("I couldn't open that media. "+(error.message||"Try another file."));}
 finally{imageUpload.value="";}
});
exportGifButton?.addEventListener("click",async()=>{
 if(!videoPreview?.src||!Number.isFinite(videoPreview.duration)||videoPreview.duration<=0){gifMessage("Choose a playable video first.");return;}
 if(typeof window.GIF!=="function"){gifMessage("The GIF encoder did not load. Refresh the page and try again.");return;}
 const video=videoPreview;
 const oldTime=video.currentTime;
 const wasPlaying=!video.paused;
 video.pause();
 exportGifButton.disabled=true;
 if(gifDownload){gifDownload.hidden=true;gifDownload.removeAttribute("href");}
 let encoder=null;
 try{
  const start=Math.min(oldTime,Math.max(0,video.duration-0.25));
  const clipDuration=Math.min(4,Math.max(0.25,video.duration-start));
  const delay=250;
  const frameCount=Math.max(2,Math.min(16,Math.ceil(clipDuration*1000/delay)));
  const scale=Math.min(1,480/video.videoWidth,360/video.videoHeight);
  const width=Math.max(1,Math.round(video.videoWidth*scale));
  const height=Math.max(1,Math.round(video.videoHeight*scale));
  const frameCanvas=document.createElement("canvas");
  frameCanvas.width=width;frameCanvas.height=height;
  const frameContext=frameCanvas.getContext("2d",{willReadFrequently:true});
  encoder=new window.GIF({workers:2,quality:12,width,height,repeat:0,workerScript:"/vendor/gif.worker.js"});
  for(let index=0;index<frameCount;index++){
   const target=Math.min(video.duration-0.04,start+index*delay/1000);
   if(Math.abs(video.currentTime-target)>0.035){
    await new Promise((resolve,reject)=>{
     const done=()=>{clearTimeout(timer);resolve();};
     const timer=setTimeout(()=>{video.removeEventListener("seeked",done);reject(new Error("The video could not seek to every frame."));},5000);
     video.addEventListener("seeked",done,{once:true});
     video.currentTime=target;
    });
   }
   frameContext.drawImage(video,0,0,width,height);
   encoder.addFrame(frameCanvas,{delay,copy:true});
   gifMessage("Preparing GIF frames… "+(index+1)+" of "+frameCount);
  }
  const blob=await new Promise((resolve,reject)=>{
   encoder.on("progress",value=>gifMessage("Encoding animated GIF… "+Math.round(value*100)+"%"));
   encoder.on("finished",resolve);
   encoder.on("abort",()=>reject(new Error("GIF export was cancelled.")));
   try{encoder.render();}catch(error){reject(error);}
  });
  const outputUrl=URL.createObjectURL(blob);
  if(gifDownload.dataset.objectUrl)URL.revokeObjectURL(gifDownload.dataset.objectUrl);
  gifDownload.href=outputUrl;gifDownload.dataset.objectUrl=outputUrl;gifDownload.hidden=false;
  gifMessage("Animated GIF ready. Save it to your device. Exported "+frameCount+" real video frames.");
 }catch(error){
  if(encoder?.abort)try{encoder.abort();}catch(_){}
  gifMessage("GIF export failed: "+(error.message||"Try a shorter or smaller video."));
 }finally{
  try{video.currentTime=oldTime;}catch(_){}
  if(wasPlaying)video.play().catch(()=>{});
  exportGifButton.disabled=false;
 }
});
window.addEventListener("pagehide",()=>{
 stopVisualCamera();
 if(selectedVideoUrl)URL.revokeObjectURL(selectedVideoUrl);
 if(gifDownload?.dataset.objectUrl)URL.revokeObjectURL(gifDownload.dataset.objectUrl);
});
