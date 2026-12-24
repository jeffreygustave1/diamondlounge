/* One camera-picker interaction for server voice controls, including dynamically
 * rendered created rooms and mobile toolbar. Opening it never captures video. */
export function mountCameraPicker({getState,devices,choose,status}) {
    const selector='#cameraToggleBtn,[data-voice-action="camera"],[data-mobile-voice-menu="camera"]';
    let hold=null, suppress=null, active=null, generation=0;
    const match=e=>e.target.closest?.(selector);
    const cancel=()=>{if(hold)clearTimeout(hold.timer);hold=null;};
    function close(restore=true){
        generation++;
        const menu=active;active=null;
        if(!menu)return;
        const trigger=menu._diamondTrigger;
        trigger?.setAttribute("aria-expanded","false");
        menu.remove();
        if(restore&&trigger?.isConnected)trigger.focus({preventScroll:true});
    }
    async function open(trigger){
        if(!getState().connected)return;
        close(false);const seq=++generation;
        const menu=document.createElement("section");menu.id="diamondCameraDeviceMenu";menu.className="dl-camera-chooser";menu._diamondTrigger=trigger;
        menu.setAttribute("role","dialog");menu.setAttribute("aria-label","Choose camera");
        trigger.setAttribute("aria-expanded","true");trigger.setAttribute("aria-haspopup","dialog");trigger.setAttribute("aria-controls",menu.id);
        const title=document.createElement("strong");title.textContent="Choose camera";
        const note=document.createElement("p");note.textContent=getState().cameraOn?"Switch your active camera":"Choose a camera, then tap Camera to turn it on.";
        const controls=document.createElement("div");controls.setAttribute("role","group");controls.setAttribute("aria-label","Available cameras");
        const done=document.createElement("button");done.type="button";done.textContent="Close";done.addEventListener("click",()=>close());
        menu.append(title,note,controls,done);document.body.append(menu);active=menu;
        const position=()=>{const rect=trigger.getBoundingClientRect(), width=menu.offsetWidth;
        menu.style.top="";menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+"px";
        menu.style.bottom=Math.max(8,innerHeight-rect.top+8)+"px";
        if(menu.getBoundingClientRect().top<8){menu.style.bottom="";menu.style.top=Math.max(8,Math.min(rect.bottom+8,innerHeight-menu.offsetHeight-8))+"px";}};position();
        done.focus({preventScroll:true});
        try {
            const touch=matchMedia("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
            const items=await devices(touch);
            if(seq!==generation||active!==menu)return;
            for(const item of items){
                const button=document.createElement("button");button.type="button";button.textContent=item.label;
                button.addEventListener("click",async()=>{
                    if(!getState().connected){close();return;}
                    for(const b of controls.querySelectorAll("button"))b.disabled=true;
                    try{await choose(item);close();}catch(error){note.textContent=error.message||"Camera selection failed. Your current camera has not been stopped.";for(const b of controls.querySelectorAll("button"))b.disabled=false;}
                });
                controls.append(button);
            }
            position();
        } catch(error){if(active===menu)note.textContent="Camera devices could not be listed. Allow device access with the Camera button, then try again.";}
    }
    document.addEventListener("pointerdown",e=>{
        const trigger=match(e);
        if(active&&!active.contains(e.target)&&trigger!==active._diamondTrigger)close(false);
        cancel();
        if(!trigger||e.pointerType==="mouse"||!e.isPrimary||!getState().connected)return;
        hold={trigger,id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
            suppress={trigger,until:Date.now()+1200};
            void open(trigger);
            cancel();
        },500)};
    },true);
    document.addEventListener("pointermove",e=>{if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>10)cancel();},true);
    document.addEventListener("pointerup",cancel,true);document.addEventListener("pointercancel",cancel,true);
    document.addEventListener("contextmenu",e=>{const trigger=match(e);if(!trigger||!getState().connected)return;e.preventDefault();e.stopImmediatePropagation();cancel();if(e.pointerType!=="mouse")suppress={trigger,until:Date.now()+1000};if(active?._diamondTrigger!==trigger)void open(trigger);},true);
    document.addEventListener("click",e=>{const trigger=match(e);if(!trigger)return;if(suppress?.trigger===trigger&&Date.now()<suppress.until&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();suppress=null;}},true);
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&active){e.preventDefault();e.stopImmediatePropagation();close();return;}const trigger=match(e);if(trigger&&getState().connected&&(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10"))){e.preventDefault();e.stopImmediatePropagation();void open(trigger);}},true);
    window.addEventListener("diamond-voice-state",()=>{if(!getState().connected)close(false);});
    document.addEventListener("visibilitychange",()=>{cancel();if(document.hidden)close(false);});
    window.addEventListener("resize",()=>close(false));
    return {close};
}
