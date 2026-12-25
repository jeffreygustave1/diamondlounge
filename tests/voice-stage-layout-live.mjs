import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev";
let html, script, layout, watch;
for(let i=0;i<30;i++){
 try{
  [html,script,layout,watch]=await Promise.all(["/dashboard?layoutcheck="+Date.now(),"/script.js?v=355","/voice-stage-layout.js?v=12","/watch-feature-youtube-v1.js?layout=14"].map(url=>fetch(root+url,{cache:"no-store"}).then(r=>r.text())));
  if(html.includes("script.js?v=355")&&html.includes("voice-stage-layout.js?v=12")&&html.includes("watch-feature-youtube-v1.js?layout=14")&&html.includes("voice-dock-fix.css?v=34")&&script.includes("if (serverView && !serverView.hidden)")&&layout.includes("layoutCardInternals")&&watch.includes("One title belongs in the header"))break;
 }catch{}
 if(i===29)throw Error("Production layout release not available");
 await new Promise(r=>setTimeout(r,4000));
}
const layoutSource=script.slice(script.indexOf("const createdServerPanel ="),script.indexOf('window.addEventListener("resize", syncCreatedServerPanelLayout);')+"window.addEventListener(\"resize\", syncCreatedServerPanelLayout);".length);
assert.ok(layoutSource.includes("syncCreatedServerPanelLayout"));
const sanitized=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<head>/i,'<head><base href="'+root+'/">');
// Fetch the production CSS directly so about:blank fixture requests cannot
// be blocked by the browser's cross-origin isolation or local route policy.
const cssLinks=[...sanitized.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>new URL(m[1],root+"/")).filter(u=>u.origin===root||u.origin==="https://diamondchat.pages.dev");
const deployedCss=await Promise.all(cssLinks.map(async u=>{const r=await fetch(u);assert.ok(r.ok,u.href);return r.text();}));
const browser=await chromium.launch();
const cases=[{width:1920,height:1080,card:[180,180]},{width:2560,height:1440,card:[467,293]},{width:1366,height:768,card:[180,180]},{width:1440,height:900,card:[180,180]},{width:1536,height:864,card:[180,180]},{width:390,height:844,card:[165,165]},{width:820,height:1180,card:[165,165]},{width:1024,height:768,card:[180,180]},{width:1024,height:768,card:[180,180],tablet:true}];
try{
for(const viewport of cases){
 const mobile=viewport.width<=900;
 const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height},isMobile:mobile||Boolean(viewport.tablet),hasTouch:mobile||Boolean(viewport.tablet)});
 // Keep this a static fixture. Real deployed HTML and CSS, no auth, database,
 // media stream, external iframe or production server creation.
 await page.route("**/*",route=>{const r=route.request();return r.resourceType()==="stylesheet"&&r.url().startsWith(root)?route.continue():route.abort();});
 await page.setContent(sanitized,{waitUntil:"load"});
 for(const css of deployedCss)await page.addStyleTag({content:css});
 await page.evaluate(({source,mobile})=>{
   document.querySelectorAll(".dashboard > main > section").forEach(x=>x.hidden=true);
   document.querySelector("#serverView").hidden=false;
   document.querySelector("#channelsSidebar").hidden=false;
   document.querySelectorAll("#channelsSidebar > :scope > section").forEach(x=>x.hidden=true);
   const sidebar=document.querySelector("#channelsSidebar");
   for(const child of sidebar.children){if(child.id!=="profileCard")child.hidden=true;}
   document.querySelector("#communitySidebar").hidden=true;
   if(mobile)document.querySelector(".dashboard").classList.add("mobile-nav-open");
   new Function("const serverView=document.querySelector('#serverView');\n"+source+"\nsyncCreatedServerPanelLayout();")();
 },{source:layoutSource,mobile});
 if(mobile)await page.waitForFunction(()=>{const r=document.querySelector("#mobileSidebar").getBoundingClientRect();return r.left>=-1&&r.right>200;},{},{timeout:5000});
 if(!mobile){
  const boxes=await page.evaluate(()=>{
   const r=e=>{let x=e.getBoundingClientRect();return [x.left,x.right,x.width];};
   return {rail:r(document.querySelector(".servers")),channel:r(document.querySelector("#channelsSidebar")),panel:r(document.querySelector(".created-server-channel-panel")),chat:r(document.querySelector(".created-server-chat")),members:getComputedStyle(document.querySelector("#communitySidebar")).display,panelParent:document.querySelector(".created-server-channel-panel").parentElement.id};
  });
  console.log("Column diagnostics",viewport.width,JSON.stringify(boxes),await page.evaluate(()=>({cssSheets:document.styleSheets.length,sidebar:getComputedStyle(document.querySelector("#channelsSidebar")).display,grid:getComputedStyle(document.querySelector(".dashboard")).gridTemplateColumns})));assert.equal(boxes.panelParent,"channelsSidebar");assert.ok(boxes.channel[2]>200,JSON.stringify(boxes));assert.ok(Math.abs(boxes.rail[1]-boxes.channel[0])<3,JSON.stringify(boxes));
  assert.ok(Math.abs(boxes.channel[1]-boxes.chat[0])<4,JSON.stringify(boxes));
  assert.equal(boxes.members,"none");
  console.log("Server columns",viewport.width,JSON.stringify(boxes));
 }
 await page.evaluate(()=>{const image=document.querySelector("#createdServerIdentityIcon");image.src="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="240"><rect width="800" height="240" fill="#906"/> </svg>');document.querySelector("#serverViewName").textContent="Synthetic created server with long image-backed title";});
 const banner=await page.evaluate(()=>{const h=document.querySelector(".created-server-identity"),i=document.querySelector("#createdServerIdentityIcon"),t=h.querySelector(".workspace-title"),m=document.querySelector("#createdServerMenuTrigger");const r=e=>{let b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom};};return {header:r(h),image:r(i),title:r(t),menu:r(m),fit:getComputedStyle(i).objectFit,overflow:getComputedStyle(h).overflow,iz:getComputedStyle(i).zIndex,tz:getComputedStyle(t).zIndex,hit:document.elementFromPoint(m.getBoundingClientRect().x+m.getBoundingClientRect().width/2,m.getBoundingClientRect().y+m.getBoundingClientRect().height/2)?.closest("summary")?.id};});
 console.log("Banner diagnostics",viewport.width,JSON.stringify(banner));assert.equal(banner.fit,"cover");assert.equal(banner.overflow,"hidden");assert.ok(Math.abs(banner.image.w-banner.header.w)<=2&&Math.abs(banner.image.h-banner.header.h)<=2,JSON.stringify(banner));assert.ok(banner.title.bottom<=banner.header.bottom+1&&banner.menu.y>=banner.header.bottom,JSON.stringify(banner));assert.ok(Number(banner.tz)>Number(banner.iz));assert.equal(banner.hit,"createdServerMenuTrigger");
 await page.locator("#createdServerMenuTrigger").click();assert.ok(await page.locator(".created-server-dropdown").evaluate(el=>el.open));await page.locator("#createdServerMenuTrigger").click();
 await page.locator("#createdServerIdentityIcon").evaluate(el=>el.src="/diamond-favicon.gif");assert.equal(await page.locator("#createdServerIdentityIcon").evaluate(el=>getComputedStyle(el).objectFit),"contain");console.log("Created-server banner clipped, readable and menu reachable",viewport.width,JSON.stringify(banner));
 await page.evaluate(({mobile})=>{
  document.querySelector(".dashboard").classList.remove("mobile-nav-open");
  const host=document.querySelector("#createdServerMessages");
  host.classList.add("is-voice-call-view");
  const call=document.createElement("div");call.className="created-server-voice-call";
  const stage=document.createElement("div");stage.id="createdServerVoiceStage";stage.className="created-server-voice-stage created-server-voice-stage-mobile";
  const layer=document.createElement("div");layer.className="created-server-voice-remote-media";stage.append(layer);
  for(const [i,classes] of ["created-server-voice-tile","created-server-voice-tile dl-watch-voice-tile","created-server-voice-tile dl-watch-voice-tile dl-watch-source-activity","remote-video-screen created-server-screen-share-tile","created-server-voice-tile dl-social-stage-tile","created-server-voice-tile"].entries()){
   const card=document.createElement("article");card.className=classes;card.dataset.fixtureCard=i;
   const label=document.createElement("div");label.textContent="Synthetic card "+i;card.append(label);if(i===2||i===3){const media=document.createElement("video");media.muted=true;card.append(media);}
   // Emulate stale/contradictory legacy geometry from media modules.
   card.style.cssText="position:absolute!important;inset:0!important;grid-area:1/1!important;width:300px!important;height:220px!important;";stage.append(card);
  }
  call.append(stage);if(mobile){const dock=document.createElement("div");dock.className="dl-mobile-voice-panel";dock.dataset.fixtureDock="1";dock.textContent="Synthetic voice controls";dock.style.setProperty("height","110px","important");call.append(dock);}host.replaceChildren(call);
 },{mobile});
 await page.addScriptTag({content:layout});
 const make=watch.slice(watch.indexOf("  function makeTile("),watch.indexOf("  function attachWatchLinkCardMenu("));const sizing=watch.slice(watch.indexOf("  function applyResponsiveWatchTileSizing("),watch.indexOf("  function syncResponsiveWatchTileSizing("));
 await page.addScriptTag({content:make+"\n"+sizing+"\nwindow.__watchOpens=0;function show(){window.__watchOpens++}window.__watchFixture={makeTile,applyResponsiveWatchTileSizing};"});
 await page.evaluate(()=>{
  const stage=document.querySelector("#createdServerVoiceStage");
  for(const i of [1,2]){
   const prior=stage.querySelector('[data-fixture-card="'+i+'"]'),{tile,screen}=window.__watchFixture.makeTile(i===1?"Your Watch Lounge":"Shared activity long title",i===1);tile.dataset.fixtureCard=i;if(i===2)tile.classList.add("dl-watch-source-activity");
   const player=document.createElement("div");player.className="dl-watch-player";
   if(i===1)player.innerHTML='<div class="dl-watch-empty"><span>◆</span><strong>YOUR WATCH LOUNGE</strong><small>Choose a video to get started</small></div>';
   else{const v=document.createElement("video");v.muted=true;player.append(v);}
   screen.append(player);prior.replaceWith(tile);window.__watchFixture.applyResponsiveWatchTileSizing(tile);
  }
  for(const i of [0,5]){const member=stage.querySelector('[data-fixture-card="'+i+'"]');member.replaceChildren();
   member.innerHTML='<div class="created-server-voice-avatar"></div><div class="created-server-voice-tile-footer"><div class="created-server-voice-identity"><div class="created-server-voice-identity-stack"><span class="created-server-voice-name-pill">Synthetic member name</span><div class="created-server-voice-tags"><span class="created-server-voice-badge">VOICE TAG</span><span class="created-server-voice-badge">STAR CITIZEN</span></div></div><div class="created-server-voice-badges"></div></div><div class="created-server-voice-indicators"></div></div>';
  }
  const screen=stage.querySelector('[data-fixture-card="3"]');screen.replaceChildren();screen.innerHTML='<video muted></video><figcaption>Screen sharing synthetic member with a long name</figcaption>';
  const social=stage.querySelector('[data-fixture-card="4"]');social.replaceChildren();social.innerHTML='<div class="dl-watch-voice-title"><span>◇</span><strong>Very long shared social post title</strong><small>Synthetic owner · Social app</small><button type="button" class="dl-social-stage-stop">Stop sharing</button></div><div class="dl-watch-video-screen dl-social-stage-screen"><a class="dl-social-stage-link">Open post ↗</a></div>';
  DiamondVoiceStageLayout.refresh(stage);
 });
 async function verifyInternals(){
  const data=await page.evaluate(()=>{
   const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};},stage=document.querySelector("#createdServerVoiceStage");
   const media=[...stage.querySelectorAll(":scope > [data-fixture-card]")].filter(c=>c.querySelector(":scope > .dl-watch-voice-title")).map(c=>{
    const header=c.querySelector(":scope > .dl-watch-voice-title"),screen=c.querySelector(":scope > .dl-watch-video-screen"),btn=screen.querySelector("[data-dl-watch-empty-open]"),name=header.querySelector("strong");
    return {id:c.dataset.fixtureCard,card:box(c),header:box(header),screen:box(screen),name:box(name),nameScroll:name.scrollWidth,nameClient:name.clientWidth,empty:btn?{button:box(btn),text:btn.textContent,count:btn.parentElement.childElementCount,visible:getComputedStyle(btn).display,background:getComputedStyle(btn.parentElement).backgroundColor}:null,children:[...header.children].filter(e=>!e.classList.contains("dl-watch-scope-note")&&getComputedStyle(e).display!=="none").map(box)};
   });
   const member=[...stage.querySelectorAll(":scope > [data-fixture-card]")].filter(c=>c.querySelector(".created-server-voice-tile-footer")).map(c=>({card:box(c),footer:box(c.querySelector(".created-server-voice-tile-footer")),name:box(c.querySelector(".created-server-voice-name-pill")),tags:box(c.querySelector(".created-server-voice-tags"))}));
   const c=stage.querySelector('[data-fixture-card="3"]');return {media,member,caption:{card:box(c),caption:box(c.querySelector("figcaption"))}};
  });
  const within=(a,b)=>a.x>=b.x-1&&a.y>=b.y-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;
  for(const item of data.media){assert.ok(within(item.header,item.card)&&within(item.screen,item.card)&&item.header.bottom<=item.screen.y+1&&item.screen.h>40,JSON.stringify(item));assert.ok(item.name.w>0&&within(item.name,item.header),JSON.stringify(item));for(let i=0;i<item.children.length;i++)for(let j=i+1;j<item.children.length;j++){const a=item.children[i],b=item.children[j];assert.ok(a.right<=b.x+1||b.right<=a.x+1||a.bottom<=b.y+1||b.bottom<=a.y+1,JSON.stringify(item));}if(item.empty){assert.ok(within(item.empty.button,item.screen)&&item.empty.button.h>20&&item.empty.visible==="block",JSON.stringify(item));assert.equal(item.empty.text,"Choose a video to get started");assert.equal(item.empty.count,1);assert.equal(item.empty.background,"rgb(16, 17, 20)");}}
  for(const item of data.member){assert.ok(within(item.footer,item.card)&&within(item.name,item.footer)&&within(item.tags,item.footer)&&item.name.bottom<=item.tags.y+1,JSON.stringify(item));}
  assert.ok(within(data.caption.caption,data.caption.card),JSON.stringify(data.caption));console.log("Distinct title/content rows and intentional member/caption overlays",viewport.width,viewport.height,JSON.stringify(data.media.map(x=>({id:x.id,headerHeight:x.header.h,screenHeight:x.screen.h,placeholder:x.empty?.button.h}))));
 }

 const measure=()=>page.evaluate(()=>[...document.querySelectorAll("[data-fixture-card]")].map(e=>{let r=e.getBoundingClientRect();return {id:e.dataset.fixtureCard,x:r.x,y:r.y,w:r.width,h:r.height,position:getComputedStyle(e).position};}));
 const verify=(boxes,expandedIndex=-1)=>{
  assert.equal(boxes.length,6);for(let i=0;i<boxes.length;i++){
   const a=boxes[i];assert.equal(a.position,"relative");
   assert.ok(a.w>0&&a.h>0,JSON.stringify(a));
   if(i!==expandedIndex){assert.ok(Math.abs(a.w-viewport.card[0])<=(viewport.width>=1441?2.5:.5),JSON.stringify({a,expected:viewport.card}));assert.ok(Math.abs(a.h-viewport.card[1])<=(viewport.width>=1441?2.5:.5),JSON.stringify(a));}
   for(let j=i+1;j<boxes.length;j++){const b=boxes[j];assert.ok(a.x+a.w<=b.x+.5||b.x+b.w<=a.x+.5||a.y+a.h<=b.y+.5||b.y+b.h<=a.y+.5,"overlap at "+viewport.width+": "+JSON.stringify([a,b]));}
  }
 };
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="0"]').style.position==="relative"&&[1,2,4].every(i=>{const h=document.querySelector('[data-fixture-card="'+i+'"] > .dl-watch-voice-title');return h?.style.display&&(h.getBoundingClientRect().height>0);}),undefined,{timeout:5000});
 // Verify uneven normal clusters center in both axes; exercise 1–4 cards.
 for(const count of [1,2,3,4]){
  await page.evaluate(count=>{const stage=document.querySelector("#createdServerVoiceStage");[...stage.querySelectorAll(":scope > [data-fixture-card]")].forEach((c,i)=>c.hidden=i>=count);DiamondVoiceStageLayout.refresh(stage);},count);
  await page.waitForFunction(count=>document.querySelector("#createdServerVoiceStage").dataset.voiceCardCount===String(count),count);
  const centered=await page.locator("#createdServerVoiceStage").evaluate(stage=>{const r=stage.getBoundingClientRect(),css=getComputedStyle(stage),p={left:parseFloat(css.paddingLeft),right:parseFloat(css.paddingRight),top:parseFloat(css.paddingTop),bottom:parseFloat(css.paddingBottom)},cards=[...stage.querySelectorAll(":scope > [data-fixture-card]:not([hidden])")].map(c=>{const b=c.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,h:b.height};});const rows=[];for(const b of cards){let row=rows.find(x=>Math.abs(x[0].y-b.y)<2);if(!row)rows.push(row=[]);row.push(b);}return {grid:css.gridTemplateColumns,justify:css.justifyContent,align:css.alignContent,stageCount:stage.dataset.voiceCardCount,inline:stage.style.gridTemplateColumns,positions:[...stage.children].map(c=>({hidden:c.hidden,display:getComputedStyle(c).display,col:c.style.gridColumn,row:c.style.gridRow})),center:(r.left+p.left+r.right-p.right)/2,centerY:(r.top+p.top+r.bottom-p.bottom)/2,rows:rows.map(row=>(Math.min(...row.map(b=>b.x))+Math.max(...row.map(b=>b.right)))/2),groupY:(Math.min(...cards.map(b=>b.y))+Math.max(...cards.map(b=>b.bottom)))/2,groupHeight:Math.max(...cards.map(b=>b.bottom))-Math.min(...cards.map(b=>b.y)),availableHeight:r.height-p.top-p.bottom};});
  assert.ok(centered.rows.every(x=>Math.abs(x-centered.center)<=2),JSON.stringify(centered));if(centered.groupHeight<=centered.availableHeight-2)assert.ok(Math.abs(centered.groupY-centered.centerY)<=2,JSON.stringify(centered));
  console.log("Centered normal cluster",viewport.width,count,JSON.stringify(centered));
 }
 await page.evaluate(()=>{const stage=document.querySelector("#createdServerVoiceStage");stage.querySelectorAll(":scope > [data-fixture-card]").forEach(c=>c.hidden=false);DiamondVoiceStageLayout.refresh(stage);});await page.waitForFunction(()=>document.querySelector("#createdServerVoiceStage").dataset.voiceCardCount==="6");
 const stageGeo=await page.locator("#createdServerVoiceStage").evaluate(stage=>{const c=getComputedStyle(stage);return {available:stage.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)};});
 if(viewport.width>=1441&&viewport.height>=1200&&!viewport.tablet){const w=Math.min(467,Math.max(220,Math.floor((stageGeo.available-24)/3)));viewport.card=[w,Math.max(180,Math.round(w*293/467))];}
 let boxes=await measure();verify(boxes);await verifyInternals();assert.equal(await page.locator("#createdServerVoiceStage").getAttribute("data-voice-size"),viewport.width>=1441&&viewport.height>=1200&&!viewport.tablet?"large":viewport.card[0]===165?"small":"compact");assert.equal(await page.getByRole("combobox",{name:"Voice card layout"}).count(),0);console.log("Automatic space-fit cards",viewport.width,viewport.height,JSON.stringify(boxes));
 if(!mobile&&viewport.card[0]===180&&!viewport.tablet){const geo=await page.locator("#createdServerVoiceStage").evaluate(stage=>{const c=getComputedStyle(stage);return {gap:parseFloat(c.columnGap),available:stage.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)};});assert.ok(Math.abs(geo.gap-geo.available*.01)<=1);assert.ok(Math.abs(boxes[1].x-boxes[0].x-boxes[0].w-geo.gap)<=.5);const other=boxes.find(b=>b.y>boxes[0].y);if(other)assert.ok(Math.abs(other.y-boxes[0].y-boxes[0].h-geo.gap)<=.5);console.log("Laptop exact 1% card spacing",viewport.width,JSON.stringify(geo));}
 await page.locator('[data-fixture-card="2"]').evaluate(el=>el.classList.add("dl-media-expanded"));
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="2"]').style.gridColumn==="1 / -1");
 boxes=await measure();verify(boxes,2);await verifyInternals();assert.ok(boxes[2].y+boxes[2].h<=Math.min(...boxes.filter((_,i)=>i!==2).map(x=>x.y))+.5);
 const featured=await page.locator("#createdServerVoiceStage").evaluate(stage=>{const c=getComputedStyle(stage),r=stage.getBoundingClientRect();const media=stage.querySelector(".dl-media-expanded video");const dock=document.querySelector("[data-fixture-dock]");return {available:stage.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight),height:stage.clientHeight,bottom:r.bottom,scrollWidth:stage.scrollWidth,clientWidth:stage.clientWidth,viewport:innerHeight,dockTop:dock?.getBoundingClientRect().top,mediaFit:media?getComputedStyle(media).objectFit:null};});
 assert.ok(Math.abs(boxes[2].w-featured.available)<=1,JSON.stringify(featured));assert.ok(featured.scrollWidth<=featured.clientWidth+1,JSON.stringify(featured));assert.equal(featured.mediaFit,"contain");assert.ok(Math.abs(featured.bottom-(featured.dockTop?featured.dockTop-8:featured.viewport-8))<=16,JSON.stringify(featured));const cap=viewport.height>=1200&&viewport.width>=1441&&!viewport.tablet?900:mobile?Math.max(120,Math.round(featured.available*9/16)):520;assert.ok(boxes[2].h<=cap+1&&boxes[2].h>=Math.min(cap,Math.max(120,featured.height-viewport.card[1]-55)),JSON.stringify(featured));console.log("Full-width full-height featured media",viewport.width,JSON.stringify(featured));
 console.log("Expanded cards",viewport.width,JSON.stringify(boxes));
 const viewportBounds=await page.evaluate(()=>({innerWidth,visualWidth:visualViewport?.width,scale:visualViewport?.scale,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,dashboardWidth:document.querySelector(".dashboard").getBoundingClientRect().width,cut:[...document.querySelectorAll(".dashboard > main,.created-server-chat-header,.created-server-identity,#createdServerVoiceStage")].map(e=>({name:e.id||e.className,width:e.scrollWidth,client:e.clientWidth}))}));assert.ok(viewportBounds.documentWidth<=viewport.width+1&&viewportBounds.bodyWidth<=viewport.width+1,JSON.stringify(viewportBounds));assert.equal(viewportBounds.scale,1);console.log("No root horizontal overflow or forced zoom",viewport.width,JSON.stringify(viewportBounds));
 // Simulate a late shared activity and removal while a card is expanded.
 await page.locator("#createdServerVoiceStage").evaluate(stage=>{const el=document.createElement("article");el.className="created-server-voice-tile dl-watch-voice-tile dl-watch-source-activity";el.dataset.fixtureCard="6";el.style.cssText="position:absolute!important;grid-area:1/1!important;inset:0!important;";stage.append(el);});
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="6"]').style.position==="relative");
 let all=await measure();for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i],b=all[j];assert.ok(a.x+a.w<=b.x+.5||b.x+b.w<=a.x+.5||a.y+a.h<=b.y+.5||b.y+b.h<=a.y+.5);}
 await page.locator('[data-fixture-card="6"]').evaluate(el=>el.remove());
 await page.locator('[data-fixture-card="2"]').evaluate(el=>el.classList.remove("dl-media-expanded"));
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="2"]').style.gridColumn!=="1 / -1");
 verify(await measure());
 // Each direct member, Watch, screen-share and social tile uses the same featured geometry.
 for(const index of [0,1,3,4,5]){
  const tile=page.locator('[data-fixture-card="'+index+'"]');
  await tile.evaluate(el=>el.classList.add("dl-media-expanded"));
  await page.waitForFunction(i=>document.querySelector('[data-fixture-card="'+i+'"]').style.gridColumn==="1 / -1",index);
  const expanded=await measure();verify(expanded,index);await verifyInternals();assert.ok(Math.abs(expanded[index].w-featured.available)<=1);
  await tile.evaluate(el=>el.classList.remove("dl-media-expanded"));
  await page.waitForFunction(i=>document.querySelector('[data-fixture-card="'+i+'"]').style.gridColumn!=="1 / -1",index);
 }
 // Exercise every visible native scroll surface without changing overflow rules.
 const scrollStyles=await page.evaluate(()=>[...document.querySelectorAll("*")].filter(el=>el.getClientRects().length&&((el.scrollHeight>el.clientHeight+2&&["auto","scroll"].includes(getComputedStyle(el).overflowY))||(el.scrollWidth>el.clientWidth+2&&["auto","scroll"].includes(getComputedStyle(el).overflowX)))).map(el=>({id:el.id||el.className,width:getComputedStyle(el).scrollbarWidth,pseudo:getComputedStyle(el,"::-webkit-scrollbar").display})));
 const knownStyles=await page.evaluate(()=>[...document.querySelectorAll("#channelsSidebar,#loungeSidebar,#dmSidebar,.created-server-channel-panel,.created-server-channel-tree,.created-server-messages,#createdServerVoiceStage,#supportBotChat,#diamondAssistantConversation")].map(el=>({id:el.id||el.className,width:getComputedStyle(el).scrollbarWidth,pseudo:getComputedStyle(el,"::-webkit-scrollbar").display})));for(const el of [...scrollStyles,...knownStyles]){assert.equal(el.width,"none",JSON.stringify(el));assert.equal(el.pseudo,"none",JSON.stringify(el));}
 await page.locator("#createdServerVoiceStage").evaluate(stage=>{for(let i=0;i<64;i++){const el=document.createElement("article");el.className="created-server-voice-tile";stage.append(el);}});
 await page.waitForFunction(()=>document.querySelector("#createdServerVoiceStage").dataset.voiceCardCount==="70");
 const target=await page.evaluate(()=>{let el=document.querySelector("#createdServerVoiceStage");while(el&&!(el.scrollHeight>el.clientHeight+20&&["auto","scroll"].includes(getComputedStyle(el).overflowY)))el=el.parentElement;if(!el)return null;el.id ||= "syntheticScrollTarget";el.tabIndex=0;el.scrollTop=0;const r=el.getBoundingClientRect();return {id:el.id,x:Math.max(8,Math.min(innerWidth-8,r.left+Math.min(r.width/2,50))),y:Math.max(8,Math.min(innerHeight-80,r.top+Math.min(r.height/2,180))),height:r.height,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight};});
 assert.ok(target,"No usable overflow scroll surface at "+viewport.width);
 const scrollTarget=page.locator("#"+target.id);
 assert.deepEqual(await scrollTarget.evaluate(el=>[getComputedStyle(el).scrollbarWidth,getComputedStyle(el,"::-webkit-scrollbar").display]),["none","none"]);
 if(mobile||viewport.tablet){const cdp=await page.context().newCDPSession(page);await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:target.x,y:target.y+50}]});for(let i=1;i<=5;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:target.x,y:target.y+50-i*14}]});await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}
 else{await page.mouse.move(target.x,target.y);await page.mouse.wheel(0,400);}
 await page.waitForFunction(id=>document.getElementById(id).scrollTop>0,target.id,{timeout:5000});
 await scrollTarget.evaluate(el=>{el.scrollTop=0;el.focus({preventScroll:true});});await page.keyboard.press("PageDown");await page.waitForFunction(id=>document.getElementById(id).scrollTop>0,target.id,{timeout:5000});
 console.log("Invisible scrollbars, wheel/touch and keyboard scroll verified",viewport.width,viewport.height,scrollStyles.length+knownStyles.length,target.id);
 // Private calls use their existing actual video stage; no camera or call.
 await page.evaluate(()=>{document.querySelector("#serverView").hidden=true;document.querySelector("#dmConversationView").hidden=false;document.body.classList.add("dm-mode");const stage=document.querySelector("#remoteVideoGrid"),videos=document.querySelector("#dmCallVideos");stage.hidden=false;stage.append(videos);videos.hidden=false;});
 const dm=await page.locator("#dmCallVideos").evaluate(el=>{const r=el.getBoundingClientRect(),cards=[...el.querySelectorAll("video")].map(v=>{const b=v.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom,fit:getComputedStyle(v).objectFit};});return {w:r.width,left:r.left,right:r.right,cards};});
 assert.ok(dm.w>0&&dm.cards.every(c=>c.w>0&&c.x>=dm.left-1&&c.right<=dm.right+1&&c.fit==="contain"),JSON.stringify(dm));const [a,b]=dm.cards;assert.ok(a.right<=b.x+1||a.bottom<=b.y+1,JSON.stringify(dm));if(Math.abs(a.y-b.y)<2)assert.ok(Math.abs((a.x+b.right)/2-(dm.left+dm.right)/2)<=3,JSON.stringify(dm));else assert.ok(dm.cards.every(c=>Math.abs(c.x+c.w/2-(dm.left+dm.right)/2)<=3),JSON.stringify(dm));if(!mobile&&viewport.width<=1440)assert.ok(Math.abs(a.w-180)<1,JSON.stringify(dm));if(mobile)assert.ok(Math.abs(a.w-165)<1&&Math.abs(a.h-165)<1,JSON.stringify(dm));console.log("Private call centered media",viewport.width,JSON.stringify(dm));
 await page.close();
}
}finally{await browser.close();}
