/* The server voice stage is the sole owner of outer card geometry.
 * Member, camera, screen, Watch (including activity cards) and social cards
 * share one in-flow grid. Legacy media modules can continue managing their
 * own player controls and streams without deciding neighboring card positions.
 */
(() => {
  const STAGE = "#loungeVoiceStage,#createdServerVoiceStage";
  const CARD = ".created-server-voice-tile,.created-server-screen-share-tile,.dl-watch-voice-tile,.remote-video-screen,.dl-social-stage-tile";
  const LEGACY_LAYER = ".created-server-voice-remote-media";
  const stages = new Map();
  let queued = false;
  // Remove the former device override; geometry now follows available space only.
  try{localStorage.removeItem("diamond-lounge-voice-card-layout");}catch{}
  const set = (element, declarations) => {
    for (const [property, value] of Object.entries(declarations)) {
      if (element.style.getPropertyValue(property) !== value || element.style.getPropertyPriority(property) !== "important")
        element.style.setProperty(property, value, "important");
    }
  };
  function setHost(record,element,declarations){if(!record||!element)return;let saved=record.hostStyles.get(element);if(!saved){saved=new Map();record.hostStyles.set(element,saved);}for(const k of Object.keys(declarations))if(!saved.has(k))saved.set(k,[element.style.getPropertyValue(k),element.style.getPropertyPriority(k)]);set(element,declarations);}
  function restoreHost(record){for(const [element,saved] of record.hostStyles){for(const [key,[value,priority]] of saved){if(value)element.style.setProperty(key,value,priority);else element.style.removeProperty(key);}}record.hostStyles.clear();}
  const exposed = card => !card.hidden && !card.closest("[hidden]");
  // One internal card contract. A Watch/social title gets its own in-flow row;
  // camera/member identity and screen captions intentionally overlay media, but
  // text, controls, and tags remain non-overlapping inside their own region.
  function layoutCardInternals(card,expanded){
    const header=card.querySelector(":scope > .dl-watch-voice-title"),screen=card.querySelector(":scope > .dl-watch-video-screen");
    if(header&&screen){
      const social=card.classList.contains("dl-social-stage-tile"),row=expanded?"32px":"26px";
      set(card,{"flex-direction":"column",padding:"0px",gap:"0px"});
      set(header,{position:"relative",inset:"auto",transform:"none",translate:"none",display:social?"grid":"flex","align-items":"center","justify-content":"flex-start","flex":"0 0 auto",width:"100%","min-width":"0px","max-width":"100%","height":"auto","min-height":row,"box-sizing":"border-box",margin:"0",padding:"3px 5px",gap:"4px",overflow:"hidden","z-index":"2",visibility:"visible",opacity:"1"});
      if(social)set(header,{"grid-template-columns":"auto minmax(0,1fr) auto","grid-template-rows":"auto auto","align-content":"center"});
      const brand=header.querySelector(":scope > span"),name=header.querySelector(":scope > strong"),owner=header.querySelector(":scope > small:not(.dl-watch-scope-note)"),stop=header.querySelector(":scope > .dl-social-stage-stop"),expand=header.querySelector(":scope > .dl-watch-expand-button"),scope=header.querySelector(":scope > .dl-watch-scope-note");
      if(brand)set(brand,{position:"static",inset:"auto",transform:"none",translate:"none",flex:"0 0 auto",margin:"0",padding:"0","line-height":"1.2","font-size":"12px","white-space":"nowrap",...(social?{"grid-column":"1","grid-row":"1"}:{})});
      if(name)set(name,{position:"static",inset:"auto",transform:"none",translate:"none",flex:"1 1 auto","min-width":"0",width:"auto","max-width":"100%",height:"auto",margin:"0","font-size":expanded?"14px":"12px","line-height":"1.25","white-space":"nowrap",overflow:"hidden","text-overflow":"ellipsis","letter-spacing":"normal",visibility:"visible",opacity:"1",...(social?{"grid-column":"2","grid-row":"1"}:{})});
      if(owner)set(owner,{display:"block",position:"static",inset:"auto",transform:"none",translate:"none","grid-column":"2 / -1","grid-row":"2","min-width":"0",width:"auto",height:"auto",margin:"0","font-size":"10px","line-height":"1.25","white-space":"nowrap",overflow:"hidden","text-overflow":"ellipsis"});
      if(stop)set(stop,{position:"static",inset:"auto",transform:"none",translate:"none","grid-column":"3","grid-row":"1",margin:"0",padding:"3px 5px","font-size":"10px","line-height":"1.2","white-space":"nowrap","min-width":"0","max-width":"90px",overflow:"hidden","text-overflow":"ellipsis"});
      if(expand)set(expand,{position:"static",inset:"auto",transform:"none",translate:"none",flex:"0 0 auto",margin:"0","min-width":"22px",width:"22px","min-height":"22px",height:"22px",padding:"0"});
      if(scope)set(scope,{position:"absolute",inset:"auto",width:"1px",height:"1px","min-width":"0",overflow:"hidden","clip-path":"inset(50%)","white-space":"nowrap","pointer-events":"none"});
      set(screen,{position:"relative",inset:"auto",transform:"none",translate:"none",display:"flex","flex":"1 1 0%",width:"100%",height:"0px","min-width":"0px","min-height":"0px","max-height":"none",overflow:"hidden","box-sizing":"border-box",margin:"0",padding:"0",gap:"0",background:"#101114","z-index":"1"});
      if(social){for(const media of screen.querySelectorAll(":scope > iframe,:scope > video"))set(media,{position:"absolute",inset:"0",transform:"none",translate:"none",width:"100%",height:"100%","object-fit":"contain",border:"0"});}
    }else{
      const footer=card.querySelector(":scope > .created-server-voice-tile-footer"),caption=card.querySelector(":scope > figcaption");
      if(footer){
        // The bottom-centered identity remains an intentional overlay on
        // avatar/video. Its children now occupy distinct flow rows.
        set(footer,{position:"absolute",inset:"auto",left:"50%",bottom:"4px",transform:"translateX(-50%)",translate:"none",display:"flex","flex-direction":"column","align-items":"center","justify-content":"flex-end",width:"calc(100% - 52px)","max-width":"calc(100% - 52px)","min-width":"0","max-height":"calc(100% - 12px)",overflow:"auto",margin:"0",padding:"0",gap:"2px","z-index":"4"});
        const id=footer.querySelector(".created-server-voice-identity"),stack=footer.querySelector(".created-server-voice-identity-stack"),name=footer.querySelector(".created-server-voice-name-pill"),tags=footer.querySelector(".created-server-voice-tags"),badges=footer.querySelector(".created-server-voice-badges"),indicators=footer.querySelector(".created-server-voice-indicators");
        if(id)set(id,{position:"static",inset:"auto",display:"flex","flex-direction":"column","align-items":"center",width:"100%","min-width":"0",gap:"2px",margin:"0",padding:"0"});
        if(stack)set(stack,{position:"static",inset:"auto",display:"flex","flex-direction":"column","align-items":"center",width:"100%","min-width":"0",gap:"2px"});
        if(name)set(name,{position:"static",inset:"auto",transform:"none",translate:"none",display:"block","max-width":"100%","min-width":"0",width:"auto",margin:"0","white-space":"nowrap",overflow:"hidden","text-overflow":"ellipsis","text-align":"center","line-height":"1.25"});
        if(tags)set(tags,{position:"static",inset:"auto",transform:"none",display:"flex","flex-wrap":"wrap","justify-content":"center","max-width":"100%","min-width":"0",width:"100%",gap:"2px","overflow-wrap":"anywhere"});
        for(const group of [badges,indicators])if(group)set(group,{position:"static",inset:"auto",transform:"none",display:"flex","flex-wrap":"wrap","justify-content":"center","max-width":"100%","min-width":"0",gap:"2px"});
      }
      if(caption)set(caption,{position:"absolute",inset:"auto",left:"7px",bottom:"7px",transform:"none",translate:"none",width:"max-content","max-width":"calc(100% - 54px)","min-width":"0","white-space":"nowrap",overflow:"hidden","text-overflow":"ellipsis","z-index":"3"});
    }
  }
  function layout(stage) {
    const record=stages.get(stage);
    if (!stage.isConnected || !stage.getClientRects().length) {if(record)restoreHost(record);return;}
    const mobile = matchMedia("(max-width:900px)").matches;
    const touchTablet=matchMedia("(pointer:coarse) and (hover:none)").matches;
    const call=stage.closest(".created-server-voice-call");
    const host=stage.closest("#createdServerMessages,#loungeVoiceCallView")||call?.parentElement;
    // Scope these flow overrides to the mounted voice call; they are restored
    // when the call is hidden/removed so text channel scrolling is untouched.
    const flow={"display":"flex","flex-direction":"column","justify-content":"flex-start","align-items":"stretch","min-height":"0px","max-height":"none","overflow":"hidden","flex":"1 1 0%"};
    setHost(record,host,flow);setHost(record,call,{...flow,"width":"100%","min-width":"0px"});
    set(stage, {
      "display":"grid","position":"relative","inset":"auto","transform":"none","translate":"none",
      "grid-auto-flow":"row","grid-template-rows":"none","grid-auto-rows":"max-content","grid-auto-columns":"auto",
      "align-content":"start","align-items":"start","justify-items":"center","justify-content":"center",
      "width":"100%","min-width":"0px","max-width":"100%","box-sizing":"border-box",
      "min-height":"0px","overflow-x":"hidden","overflow-y":"auto","padding":mobile?"8px 4px 24px":"8px 4px 24px"
    });
    // Use the actual usable stage, not window width; on a narrow screen the
    // grid deliberately drops to one column instead of clipping neighboring cards.
    const css = getComputedStyle(stage);
    const available = Math.max(1, stage.clientWidth - parseFloat(css.paddingLeft||0) - parseFloat(css.paddingRight||0));
    // Use the actual stage and screen class: compact laptop stays square,
    // wide desktop gets larger normal cards without requiring a hypothetical
    // 900px expanded tile and normal row to fit simultaneously.
    const viewport=window.visualViewport;
    const viewportHeight=viewport&&Math.abs(viewport.scale-1)<.01?viewport.height:window.innerHeight;
    const stageTop=Math.max(0,stage.getBoundingClientRect().top,host?.getBoundingClientRect().top||0);
    let bottom=viewportHeight-8;
    const mobileDock=call?.classList.contains("dl-auto-hide-ui")?call.querySelector(".dl-mobile-voice-reveal:not([hidden])"):call?.querySelector(".dl-mobile-voice-panel");
    if(mobile&&mobileDock&&mobileDock.getClientRects().length){const dock=mobileDock.getBoundingClientRect();if(dock.top>stageTop+100&&dock.bottom<=viewportHeight+12)bottom=Math.min(bottom,dock.top-8);}
    const inlineControls=call?[...call.children].filter(el=>el!==stage&&!el.hidden&&el.getClientRects().length&&!["absolute","fixed"].includes(getComputedStyle(el).position)).reduce((sum,el)=>sum+el.getBoundingClientRect().height,0):0;
    const roomHeight=Math.max(120,Math.round(bottom-stageTop-inlineControls));
    set(stage,{"height":roomHeight+"px","max-height":roomHeight+"px","flex":"0 0 auto","align-self":"stretch"});
    const small=mobile||available<340;
    const wide=!small&&!touchTablet&&window.innerWidth>=1441&&viewportHeight>=1200&&roomHeight>=900&&available>=700;
    const laptop=!mobile&&!wide&&!touchTablet;
    const gap=mobile?8:laptop?Math.max(1,Math.round(available*.01)):12;
    const mobileWidth=available>=288?Math.min(165,Math.floor((available-gap)/2)):Math.min(165,available);
    const normalWidth=Math.min(available,small?mobileWidth:wide?Math.min(467,Math.floor((available-2*gap)/3)):180);
    const normalHeight=wide?Math.max(180,Math.round(normalWidth*293/467)):normalWidth;
    const cards = [...stage.children].filter(card=>card.matches(CARD));
    const expanded=card=>card.classList.contains("dl-media-expanded")||card.classList.contains("dl-screen-share-expanded");
    const visible=cards.filter(card=>!card.hidden), featured=visible.filter(expanded);
    const normalCards=visible.filter(card=>!expanded(card)).sort((a,b)=>Number(b.classList.contains("dl-card-pinned"))-Number(a.classList.contains("dl-card-pinned")));
    if(stage.dataset.voiceCardCount!==String(visible.length))stage.dataset.voiceCardCount=String(visible.length);
    const reserve=normalCards.length?normalHeight+gap:0;
    const fitHeight=Math.max(120,Math.round(roomHeight-reserve-32));
    const featuredHeight=Math.min(wide?900:mobile?Math.max(120,Math.round(available*9/16)):520,fitHeight);
    const size=small?"small":wide?"large":"compact";if(stage.dataset.voiceSize!==size)stage.dataset.voiceSize=size;
    set(stage,{"gap":gap+"px"});
    const maxCols=Math.min(mobile?2:Infinity,Math.max(1,Math.floor((available+gap)/(normalWidth+gap))));
    const cols=Math.min(maxCols,Math.max(1,normalCards.length));
    const rows=Math.ceil(normalCards.length/cols);
    const groupHeight=rows?rows*normalHeight+(rows-1)*gap:0;
    set(stage,{"align-content":!featured.length&&groupHeight<=roomHeight-32?"center":"start",
      "grid-template-columns":"repeat("+(cols*2)+", "+Math.max(1,(normalWidth-gap)/2)+"px)"});
    // Two subtracks per tile allow every partial row to be centered exactly.
    // Featured rows retain the full content width and occupy the top.
    const placement=new Map();
    featured.forEach((card,i)=>placement.set(card,{column:"1 / -1",row:String(i+1)}));
    normalCards.forEach((card,i)=>{const row=Math.floor(i/cols),count=Math.min(cols,normalCards.length-row*cols),column=cols-count+2*(i%cols)+1;placement.set(card,{column:column+" / span 2",row:String(featured.length+row+1)});});
    for (const layer of stage.querySelectorAll(":scope > "+LEGACY_LAYER)) {
      // Live screen publishers now insert directly into the stage; the old
      // media container is not a second tile unless it actually has visible media.
      const nested = [...layer.querySelectorAll(".remote-video-screen")].some(exposed);
      if (!nested) set(layer,{"display":"none"});
      else set(layer,{"display":"contents","position":"static"});
    }
    for (const card of cards) {
      if (card.hidden) { set(card,{"display":"none"}); continue; }
      const expanded = card.classList.contains("dl-media-expanded") || card.classList.contains("dl-screen-share-expanded");
      const w = (expanded ? available : normalWidth)+"px";
      const h = (expanded ? featuredHeight : normalHeight)+"px";
      set(card,{
        "display":"flex","position":"relative","inset":"auto","top":"auto","right":"auto","bottom":"auto","left":"auto",
        "transform":"none","translate":"none","float":"none","clear":"none","box-sizing":"border-box",
        "grid-column":placement.get(card)?.column||"auto","grid-row":placement.get(card)?.row||"auto",
        "width":w,"min-width":"0px","max-width":expanded?"none":"100%","height":h,
        "min-height":h,"max-height":h,
        "aspect-ratio":"auto","flex":"0 0 auto",
        "order":expanded?"-100":card.classList.contains("dl-card-pinned")?"-1":"0",
        "align-self":"start","justify-self":"center","margin":"0px","overflow":"hidden"
      });
      layoutCardInternals(card,expanded);
    }
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      for (const [stage, item] of stages) {
        if (!stage.isConnected) { restoreHost(item);item.stop(); stages.delete(stage); }
        else layout(stage);
      }
    });
  }
  function observe(stage) {
    if (stages.has(stage)) return;
    const observer = new MutationObserver(records => {
      if (records.some(r => r.type === "childList" || r.target === stage || r.target.parentElement === stage ||
          r.attributeName === "hidden" && r.target.closest(LEGACY_LAYER))) schedule();
    });
    observer.observe(stage,{childList:true,subtree:true,attributes:true,attributeFilter:["style","hidden","class"]});
    const resize = new ResizeObserver(schedule); resize.observe(stage);
    stages.set(stage,{hostStyles:new Map(),stop:()=>{observer.disconnect();resize.disconnect();}});
    schedule();
  }
  const discover = () => {document.querySelectorAll(STAGE).forEach(observe);if(stages.size)schedule();};
  new MutationObserver(discover).observe(document.body,{childList:true,subtree:true});
  window.addEventListener("diamond-voice-stage", e=>{if(e.detail?.stage?.matches(STAGE))observe(e.detail.stage);});
  window.addEventListener("diamond-media-expanded-change",schedule);
  window.addEventListener("diamond-screen-share-layout",schedule);
  window.addEventListener("resize",schedule,{passive:true});
  // A stage can be parked/hidden during navigation and restored without remounting.
  document.addEventListener("visibilitychange",schedule);
  window.DiamondVoiceStageLayout=Object.freeze({owns:stage=>Boolean(stage?.matches?.(STAGE)),refresh:stage=>{if(stage?.matches?.(STAGE))observe(stage);schedule();}});
  discover();
})();