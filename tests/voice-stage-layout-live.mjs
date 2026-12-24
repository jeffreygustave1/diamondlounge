import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev";
let html, script, layout;
for(let i=0;i<30;i++){
 try{
  [html,script,layout]=await Promise.all(["/dashboard?layoutcheck="+Date.now(),"/script.js?v=346","/voice-stage-layout.js?v=3"].map(url=>fetch(root+url,{cache:"no-store"}).then(r=>r.text())));
  if(html.includes("script.js?v=346")&&html.includes("voice-stage-layout.js?v=3")&&html.includes("voice-dock-fix.css?v=22")&&script.includes("if (serverView && !serverView.hidden)")&&layout.includes("const STAGE"))break;
 }catch{}
 if(i===29)throw Error("Production layout release not available");
 await new Promise(r=>setTimeout(r,4000));
}
const layoutSource=script.slice(script.indexOf("const createdServerPanel ="),script.indexOf('window.addEventListener("resize", syncCreatedServerPanelLayout);')+"window.addEventListener(\"resize\", syncCreatedServerPanelLayout);".length);
assert.ok(layoutSource.includes("syncCreatedServerPanelLayout"));
const sanitized=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<head>/i,'<head><base href="'+root+'/">');
// Fetch the production CSS directly so about:blank fixture requests cannot
// be blocked by the browser's cross-origin isolation or local route policy.
const cssLinks=[...sanitized.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>new URL(m[1],root+"/")).filter(u=>u.origin===root);
const deployedCss=await Promise.all(cssLinks.map(async u=>{const r=await fetch(u);assert.ok(r.ok,u.href);return r.text();}));
const browser=await chromium.launch();
const cases=[{width:1920,height:1080,card:[467,293]},{width:1366,height:768,card:[180,180]},{width:1440,height:900,card:[180,180]},{width:1536,height:864,card:[467,293]},{width:390,height:844,card:[165,165]},{width:820,height:1180,card:[165,165]},{width:1024,height:768,card:[180,180]},{width:1024,height:768,card:[180,180],tablet:true}];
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
 await page.evaluate(()=>{
  document.querySelector(".dashboard").classList.remove("mobile-nav-open");
  const host=document.querySelector("#createdServerMessages");
  host.classList.add("is-voice-call-view");
  const call=document.createElement("div");call.className="created-server-voice-call";
  const stage=document.createElement("div");stage.id="createdServerVoiceStage";stage.className="created-server-voice-stage created-server-voice-stage-mobile";
  const layer=document.createElement("div");layer.className="created-server-voice-remote-media";stage.append(layer);
  for(const [i,classes] of ["created-server-voice-tile","created-server-voice-tile dl-watch-voice-tile","created-server-voice-tile dl-watch-voice-tile dl-watch-source-activity","remote-video-screen created-server-screen-share-tile","created-server-voice-tile dl-social-stage-tile","created-server-voice-tile"].entries()){
   const card=document.createElement("article");card.className=classes;card.dataset.fixtureCard=i;
   const label=document.createElement("div");label.textContent="Synthetic card "+i;card.append(label);
   // Emulate stale/contradictory legacy geometry from media modules.
   card.style.cssText="position:absolute!important;inset:0!important;grid-area:1/1!important;width:300px!important;height:220px!important;";stage.append(card);
  }
  call.append(stage);host.replaceChildren(call);
 });
 await page.addScriptTag({content:layout});
 const measure=()=>page.evaluate(()=>[...document.querySelectorAll("[data-fixture-card]")].map(e=>{let r=e.getBoundingClientRect();return {id:e.dataset.fixtureCard,x:r.x,y:r.y,w:r.width,h:r.height,position:getComputedStyle(e).position};}));
 const verify=(boxes,expanded=false)=>{
  assert.equal(boxes.length,6);for(let i=0;i<boxes.length;i++){
   const a=boxes[i];assert.equal(a.position,"relative");
   assert.ok(a.w>0&&a.h>0,JSON.stringify(a));
   if(!expanded||i!==2){assert.ok(Math.abs(a.w-viewport.card[0])<=.5,JSON.stringify(a));assert.ok(Math.abs(a.h-viewport.card[1])<=.5,JSON.stringify(a));}
   for(let j=i+1;j<boxes.length;j++){const b=boxes[j];assert.ok(a.x+a.w<=b.x+.5||b.x+b.w<=a.x+.5||a.y+a.h<=b.y+.5||b.y+b.h<=a.y+.5,"overlap at "+viewport.width+": "+JSON.stringify([a,b]));}
  }
 };
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="0"]').style.position==="relative");
 let boxes=await measure();verify(boxes);console.log("Normal cards",viewport.width,JSON.stringify(boxes));
 if(!mobile&&viewport.width<=1440&&!viewport.tablet){const geo=await page.locator("#createdServerVoiceStage").evaluate(stage=>{const c=getComputedStyle(stage);return {gap:parseFloat(c.columnGap),available:stage.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)};});assert.ok(Math.abs(geo.gap-geo.available*.01)<=1);assert.ok(Math.abs(boxes[1].x-boxes[0].x-boxes[0].w-geo.gap)<=.5);const other=boxes.find(b=>b.y>boxes[0].y);if(other)assert.ok(Math.abs(other.y-boxes[0].y-boxes[0].h-geo.gap)<=.5);console.log("Laptop exact 1% card spacing",viewport.width,JSON.stringify(geo));}
 await page.locator('[data-fixture-card="2"]').evaluate(el=>el.classList.add("dl-media-expanded"));
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="2"]').style.gridColumn==="1 / -1");
 boxes=await measure();verify(boxes,true);assert.ok(boxes[2].y+boxes[2].h<=Math.min(...boxes.filter((_,i)=>i!==2).map(x=>x.y))+.5);
 if(viewport.width>=1441)assert.equal(boxes[2].h,900);
 if(!mobile&&viewport.width<=1440){assert.equal(boxes[2].h,300);assert.ok(boxes[2].w<=420);}
 console.log("Expanded cards",viewport.width,JSON.stringify(boxes));
 await page.locator('[data-fixture-card="2"]').evaluate(el=>el.classList.remove("dl-media-expanded"));
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="2"]').style.gridColumn==="auto");
 verify(await measure());
 // Simulate a late shared activity and removal while a card is expanded.
 await page.locator("#createdServerVoiceStage").evaluate(stage=>{const el=document.createElement("article");el.className="created-server-voice-tile dl-watch-voice-tile dl-watch-source-activity";el.dataset.fixtureCard="6";el.style.cssText="position:absolute!important;grid-area:1/1!important;inset:0!important;";stage.append(el);});
 await page.waitForFunction(()=>document.querySelector('[data-fixture-card="6"]').style.position==="relative");
 let all=await measure();for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i],b=all[j];assert.ok(a.x+a.w<=b.x+.5||b.x+b.w<=a.x+.5||a.y+a.h<=b.y+.5||b.y+b.h<=a.y+.5);}
 await page.locator('[data-fixture-card="6"]').evaluate(el=>el.remove());
 if(viewport.width===1920){await page.getByRole("combobox",{name:"Voice card layout"}).selectOption("compact");await page.waitForFunction(()=>document.querySelector('[data-fixture-card="0"]').getBoundingClientRect().width===180);const compact=await measure();assert.ok(compact.every(x=>x.w===180&&x.h===180));assert.ok(Math.abs(compact[1].x-compact[0].x-180-(await page.locator("#createdServerVoiceStage").evaluate(el=>parseFloat(getComputedStyle(el).columnGap))))<=.5);await page.getByRole("combobox",{name:"Voice card layout"}).selectOption("auto");await page.waitForFunction(()=>document.querySelector('[data-fixture-card="0"]').getBoundingClientRect().width===467);console.log("High-resolution laptop compact selector and return to automatic verified");}
 await page.close();
}
}finally{await browser.close();}
