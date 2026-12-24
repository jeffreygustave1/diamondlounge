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
  const LAYOUT_KEY="diamond-lounge-voice-card-layout";
  let sessionPreference="auto";
  function preference(){try{return localStorage.getItem(LAYOUT_KEY)||sessionPreference;}catch{return sessionPreference;}}
  function hasDesktopControls(){return matchMedia("(min-width:901px) and (pointer:fine)").matches;}
  function addLayoutControl(stage){
    const bar=document.createElement("label");bar.className="dl-voice-layout-switch";bar.style.cssText="flex:0 0 auto;align-self:flex-end;display:flex;align-items:center;gap:7px;padding:2px 5px;color:inherit;font:11px system-ui,sans-serif";
    bar.append(document.createTextNode("Voice layout"));
    const select=document.createElement("select");select.setAttribute("aria-label","Voice card layout");select.style.cssText="font:inherit;color:inherit;background:#191a1e;border:1px solid #ad945f;border-radius:7px;padding:4px 7px";
    for(const [value,label] of [["auto","Automatic"],["compact","Laptop compact"]]){const o=document.createElement("option");o.value=value;o.textContent=label;select.append(o);}select.value=preference();bar.append(select);stage.before(bar);
    select.addEventListener("change",()=>{sessionPreference=select.value;try{localStorage.setItem(LAYOUT_KEY,select.value);}catch{};for(const control of document.querySelectorAll(".dl-voice-layout-switch select"))control.value=select.value;schedule();});
    return {bar,select};
  }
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
    const controls=stages.get(stage)?.control;
    if(controls){controls.bar.hidden=!hasDesktopControls();controls.bar.style.display=controls.bar.hidden?"none":"flex";}
    const wide = matchMedia("(min-width:1441px)").matches && !(hasDesktopControls()&&preference()==="compact");
    // A landscape touch tablet keeps the existing tablet classification only
    // when the screen is a coarse-pointer slate, not a desktop touch laptop.
    const laptop = !mobile && !wide && !(matchMedia("(pointer:coarse) and (hover:none)").matches);
    const normalWidth = mobile ? 165 : wide ? 467 : 180;
    const normalHeight = mobile || !wide ? normalWidth : 293;
    let gap = mobile ? 8 : 12;
    set(stage, {
      "display":"grid","position":"relative","inset":"auto","transform":"none","translate":"none",
      "grid-auto-flow":"row","grid-template-rows":"none","grid-auto-rows":"max-content","grid-auto-columns":"auto",
      "align-content":"start","align-items":"start","justify-items":"start","justify-content":"start",
      "gap":gap+"px","width":"100%","min-width":"0px","max-width":"100%","box-sizing":"border-box",
      "min-height":"0px","overflow-x":"hidden","overflow-y":"auto","padding":mobile?"8px 4px 24px":"8px 4px 24px"
    });
    // Use the actual usable stage, not window width; on a narrow screen the
    // grid deliberately drops to one column instead of clipping neighboring cards.
    const css = getComputedStyle(stage);
    const available = Math.max(1, stage.clientWidth - parseFloat(css.paddingLeft||0) - parseFloat(css.paddingRight||0));
    if(laptop){gap=Math.max(1,Math.round(available*.01));set(stage,{"gap":gap+"px"});}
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
      const w = expanded ? (wide || mobile ? "100%" : laptop ? Math.min(420,available)+"px" : "min(100%, 420px)") : Math.min(normalWidth,available)+"px";
      const h = expanded ? mobile ? "auto" : wide ? "900px" : "300px" : normalHeight+"px";
      set(card,{
        "display":"flex","position":"relative","inset":"auto","top":"auto","right":"auto","bottom":"auto","left":"auto",
        "transform":"none","translate":"none","float":"none","clear":"none","box-sizing":"border-box",
        "grid-column":expanded?"1 / -1":"auto","grid-row":"auto",
        "width":w,"min-width":"0px","max-width":expanded&&laptop?"none":"100%","height":h,
        "min-height":expanded&&mobile?"0px":h,"max-height":expanded&&mobile?"none":h,
        "aspect-ratio":expanded&&mobile?"16 / 9":"auto","flex":"0 0 auto",
        "order":expanded?"-100":card.classList.contains("dl-card-pinned")?"-1":"0",
        "align-self":"start","justify-self":"start","margin":"0px","overflow":"hidden"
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
    const control=addLayoutControl(stage);
    stages.set(stage,{control,stop:()=>{observer.disconnect();resize.disconnect();control.bar.remove();}});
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