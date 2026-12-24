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
  const exposed = card => !card.hidden && !card.closest("[hidden]");
  function layout(stage) {
    if (!stage.isConnected || !stage.getClientRects().length) return;
    const mobile = matchMedia("(max-width:900px)").matches;
    const touchTablet=matchMedia("(pointer:coarse) and (hover:none)").matches;
    set(stage, {
      "display":"grid","position":"relative","inset":"auto","transform":"none","translate":"none",
      "grid-auto-flow":"row","grid-template-rows":"none","grid-auto-rows":"max-content","grid-auto-columns":"auto",
      "align-content":"start","align-items":"start","justify-items":"start","justify-content":"start",
      "width":"100%","min-width":"0px","max-width":"100%","box-sizing":"border-box",
      "min-height":"0px","overflow-x":"hidden","overflow-y":"auto","padding":mobile?"8px 4px 24px":"8px 4px 24px"
    });
    // Use the actual usable stage, not window width; on a narrow screen the
    // grid deliberately drops to one column instead of clipping neighboring cards.
    const css = getComputedStyle(stage);
    const available = Math.max(1, stage.clientWidth - parseFloat(css.paddingLeft||0) - parseFloat(css.paddingRight||0));
    // Use one space budget rather than guessing physical hardware. Large cards
    // need room for three 467px tiles and a 900px featured row plus a normal
    // row beneath it. If either dimension is constrained, automatically use
    // the compact footprint (including a 1920×1080 laptop/monitor).
    const viewport=window.visualViewport;
    const viewportHeight=viewport&&Math.abs(viewport.scale-1)<.01?viewport.height:window.innerHeight;
    const host=stage.closest("#createdServerMessages,#loungeVoiceCallView")||stage.parentElement;
    const roomHeight=Math.max(0,viewportHeight-Math.max(0,host?.getBoundingClientRect().top||0)-8);
    const small=mobile||available<340;
    const wide=!small&&!touchTablet&&available>=3*467+2*12&&roomHeight>=900+293+12;
    const laptop=!mobile&&!wide&&!touchTablet;
    const normalWidth=small?165:wide?467:180;
    const normalHeight=wide?293:normalWidth;
    const gap=mobile?8:laptop?Math.max(1,Math.round(available*.01)):12;
    // Featured media fills the actual stage content width on every device,
    // even when fixed compact grid tracks leave trailing space. Prefer 16:9
    // height and reserve a normal row where the viewport permits; scroll if
    // more participants are present. Large stage retains the accepted 900px.
    const featuredHeight=wide?900:Math.max(1,Math.min(Math.round(available*9/16),Math.max(220,Math.round(roomHeight-normalHeight-gap-16))));
    const size=small?"small":wide?"large":"compact";if(stage.dataset.voiceSize!==size)stage.dataset.voiceSize=size;
    set(stage,{"gap":gap+"px"});
    const cols = Math.max(1,Math.floor((available+gap)/(normalWidth+gap)));
    set(stage, {"grid-template-columns":laptop?"repeat("+cols+", "+Math.min(normalWidth,available)+"px)":"repeat("+cols+", minmax(0px, 1fr))"});
    for (const layer of stage.querySelectorAll(":scope > "+LEGACY_LAYER)) {
      // Live screen publishers now insert directly into the stage; the old
      // media container is not a second tile unless it actually has visible media.
      const nested = [...layer.querySelectorAll(".remote-video-screen")].some(exposed);
      if (!nested) set(layer,{"display":"none"});
      else set(layer,{"display":"contents","position":"static"});
    }
    const cards = [...stage.children].filter(card=>card.matches(CARD));
    for (const card of cards) {
      if (card.hidden) { set(card,{"display":"none"}); continue; }
      const expanded = card.classList.contains("dl-media-expanded") || card.classList.contains("dl-screen-share-expanded");
      const w = (expanded ? available : Math.min(normalWidth,available))+"px";
      const h = expanded ? small ? "auto" : featuredHeight+"px" : normalHeight+"px";
      set(card,{
        "display":"flex","position":"relative","inset":"auto","top":"auto","right":"auto","bottom":"auto","left":"auto",
        "transform":"none","translate":"none","float":"none","clear":"none","box-sizing":"border-box",
        "grid-column":expanded?"1 / -1":"auto","grid-row":"auto",
        "width":w,"min-width":"0px","max-width":expanded?"none":"100%","height":h,
        "min-height":expanded&&small?"0px":h,"max-height":expanded&&small?"none":h,
        "aspect-ratio":expanded&&small?"16 / 9":"auto","flex":"0 0 auto",
        "order":expanded?"-100":card.classList.contains("dl-card-pinned")?"-1":"0",
        "align-self":"start","justify-self":expanded?"stretch":"start","margin":"0px","overflow":"hidden"
      });
    }
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      for (const [stage, item] of stages) {
        if (!stage.isConnected) { item.stop(); stages.delete(stage); }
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
    stages.set(stage,{stop:()=>{observer.disconnect();resize.disconnect();}});
    schedule();
  }
  const discover = () => document.querySelectorAll(STAGE).forEach(observe);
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