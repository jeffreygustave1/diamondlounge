import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev";
let html,adapter,queue,canonical,accountHeader,accountAdapter;
for(let i=0;i<30;i++){
 try{
  [html,adapter,queue,canonical,accountHeader,accountAdapter]=await Promise.all([root+"/dashboard?watchdog="+Date.now(),root+"/watchdog-lounge-mount.mjs",root+"/watchdog-review.mjs","https://diamondchat.pages.dev/diamond-watchdog.js","https://diamondchat.pages.dev/diamond-account-header.js",root+"/lounge-ai-account-header.js?v=1"].map(u=>fetch(u,{cache:"no-store"}).then(r=>r.text())));
  if(html.includes("lounge-ai-account-header.css?v=2")&&html.includes("lounge-ai-account-header.js?v=1")&&accountHeader.includes("DiamondAccountHeader")&&html.includes("voice-dock-fix.css?v=34")&&canonical.includes("display:inline-flex!important;flex:0 0 auto!important;flex-direction:row")&&html.includes("watchdog.js?v=27")&&html.includes("loungeSupportWatchdog")&&html.includes("loungeAssistantWatchdog")&&adapter.includes("monitor.addLauncher")&&canonical.includes("defaultDisplayMode"))break;
 }catch{}
 if(i===29)throw Error("Wait for canonical Watchdog release");
 await new Promise(r=>setTimeout(r,4000));
}
const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<head>/i,'<head><base href="'+root+'/">');
const cssLinks=[...markup.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>new URL(m[1],root+"/")).filter(u=>u.origin===root||u.origin==="https://diamondchat.pages.dev");
const css=await Promise.all(cssLinks.map(u=>fetch(u).then(r=>r.text())));
const browser=await chromium.launch();
try{
 for(const [width,height] of [[320,740],[390,844],[1366,768],[1920,1080]]){
  const mobile=width<=900;const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
  // Use exact live template and canonical production component, fake local auth only.
  // No real member account, Firebase, backend diagnostics, media, or external send.
  await page.route("**/*",route=>route.request().resourceType()==="image"&&route.request().url().startsWith("https://diamondchat.pages.dev/")?route.continue():route.abort());
  await page.setContent(markup,{waitUntil:"load"});for(const source of css)await page.addStyleTag({content:source});
  await page.addScriptTag({content:canonical});await page.addScriptTag({content:accountHeader});await page.evaluate(()=>{window.open=(url)=>{window.fixtureAccountUrl=url;}});await page.addScriptTag({content:accountAdapter});
  await page.addScriptTag({content:queue.replaceAll("export ","")+"\nconst MARKER=WATCHDOG_MARKER;\n"+adapter.replace(/^import .*?;\n/m,"").replaceAll("export ","")+"\nwindow.mountFixtureWatchdog=mountLoungeWatchdog;"});
  await page.evaluate(()=>{
   document.querySelectorAll(".dashboard > main > section").forEach(x=>x.hidden=true);
   const support=document.querySelector("#supportBotView");support.hidden=false;document.body.classList.add("dm-mode");
   window.fixtureAuth={currentUser:{uid:"synthetic-guest",isAnonymous:true}};window.fixtureSubmit=0;document.querySelector("#supportBotForm").addEventListener("submit",e=>{e.preventDefault();window.fixtureSubmit++});
   window.openDiamondSupportConversation=()=>{support.hidden=false};window.closeDiamondAssistantForWatchdog=()=>{document.querySelector("#diamondAssistantPanel").hidden=true;return true;};
   window.fixtureMonitor=window.mountFixtureWatchdog({auth:window.fixtureAuth,subscribe:cb=>{window.fixtureAuthCallback=cb;cb(window.fixtureAuth.currentUser);}});
  });
  const support=page.locator("#loungeSupportWatchdog"),radial=page.locator("#loungeAssistantWatchdog");const aiAccount=page.locator("#supportBotView").getByRole("button",{name:"Open guest account menu"});await aiAccount.click();await page.getByRole("dialog",{name:"DIAMOND account"}).getByRole("button",{name:"Sign in"}).click();assert.match(await page.evaluate(()=>window.fixtureAccountUrl),/diamondchat\.pages\.dev\/\?account=signin/);
  assert.ok(await support.isHidden());assert.ok(await radial.isHidden());assert.equal(await support.isDisabled(),true);
  await page.evaluate(()=>{window.fixtureAuth.currentUser={uid:"synthetic-member",isAnonymous:false};window.fixtureAuthCallback(window.fixtureAuth.currentUser);});
  await support.waitFor({state:"visible"});assert.ok(await aiAccount.isVisible());assert.ok(await support.evaluate(el=>el.classList.contains("dw-stacked")));assert.deepEqual(await support.locator(".dw-wordmark > span").allTextContents(),["DIAMOND","WATCHDOG"]);
  const viewportWidth=await page.evaluate(()=>visualViewport.width);const geometry=await support.evaluate(el=>{const header=el.closest("header").getBoundingClientRect(),r=el.getBoundingClientRect(),title=el.closest("header").querySelector(".chat-header-main").getBoundingClientRect();return {x:r.x,right:r.right,w:r.width,h:r.height,headerLeft:header.left,headerRight:header.right,headerBottom:header.bottom,buttonBottom:r.bottom,titleRight:title.right,src:el.querySelector("img")?.src};});
  console.log("Initial support geometry",width,JSON.stringify(geometry));
  assert.match(geometry.src,/diamond-watchdog\.gif/);assert.ok(geometry.w>=44&&geometry.w<=geometry.headerRight-geometry.headerLeft);assert.ok(geometry.right<=viewportWidth+1);assert.ok(geometry.right<=geometry.headerRight+1&&geometry.x>=geometry.titleRight-1,JSON.stringify(geometry));assert.ok(geometry.x>geometry.headerLeft+50,JSON.stringify(geometry));assert.ok(geometry.headerBottom-geometry.buttonBottom>=0&&geometry.headerBottom-geometry.buttonBottom<=16,JSON.stringify(geometry));
  async function layoutMode(button,mode){
   await page.evaluate(mode=>window.fixtureMonitor.setDisplayMode(mode),mode);
   const g=await button.evaluate(el=>{
    const mark=el.querySelector(".dw-wordmark"),parts=[...mark.children],r=x=>{const b=x.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom};};
    const header=el.closest("header"),identity=header.querySelector(".chat-header-main,[data-diamond-wordmark]");
    return {button:r(el),header:r(header),identity:r(identity),mark:r(mark),parts:parts.map(r),gem:r(el.querySelector(".diamond-watchdog-gem")),whiteSpace:getComputedStyle(mark).whiteSpace,display:getComputedStyle(mark).display};
   });
   assert.ok(g.button.right<=g.header.right+1&&(g.button.x>=g.identity.right-1||g.button.y>=g.identity.bottom-1)&&g.button.right<=width+1,JSON.stringify(g));
   assert.ok(Math.abs(g.gem.w-32)<1,JSON.stringify(g));assert.ok(g.identity.w>=65&&g.identity.h<=82,JSON.stringify(g));
   if(mode==="inline"){assert.equal(g.whiteSpace,"nowrap");assert.ok(Math.abs(g.parts[0].y-g.parts[1].y)<1.5&&g.parts[0].right<=g.parts[1].x+1&&g.parts[1].right<=g.button.right+1,JSON.stringify(g));}
   if(mode==="stacked")assert.ok(g.parts[0].bottom<=g.parts[1].y+1,JSON.stringify(g));
   if(mode==="icon")assert.equal(g.display,"none");
   console.log("Watchdog mode geometry",width,await button.getAttribute("id"),mode,JSON.stringify(g));
  }
  for(const mode of ["inline","stacked","icon"])await layoutMode(support,mode);
  await page.evaluate(()=>{document.querySelector("#diamondAssistantPanel").hidden=false;});
  await radial.waitFor({state:"visible"});
  for(const mode of ["inline","stacked","icon"])await layoutMode(radial,mode);
  await page.evaluate(()=>{document.querySelector("#diamondAssistantPanel").hidden=true;window.fixtureMonitor.setDisplayMode("stacked");});
  await support.click();const dialog=page.getByRole("dialog",{name:"Diamond Watchdog"});await dialog.waitFor({state:"visible"});
  assert.ok(await dialog.getByText("Recording off",{exact:false}).isVisible());assert.ok(await dialog.getByRole("button",{name:"Start diagnostics"}).isVisible());
  await dialog.getByRole("button",{name:"Start diagnostics"}).click();assert.ok(await dialog.getByText("Recording in this tab",{exact:false}).isVisible());
  await dialog.getByRole("button",{name:"Stop diagnostics"}).click();await dialog.getByRole("button",{name:"Review with Diamond"}).click();
  await dialog.waitFor({state:"hidden"});assert.match(await page.locator("#supportBotInput").inputValue(),/\[Watchdog report attached\]/);assert.equal(await page.evaluate(()=>window.fixtureSubmit),0);
  const report=await page.evaluate(()=>JSON.parse(window.DiamondLoungeWatchdog.consumeReviewedReport(document.querySelector("#supportBotInput").value)));assert.equal(report.schema,"diamond-watchdog-local-v1");assert.equal(await page.evaluate(()=>window.DiamondLoungeWatchdog.consumeReviewedReport(document.querySelector("#supportBotInput").value)),"");
  await page.evaluate(()=>{document.querySelector("#diamondAssistantPanel").hidden=false;});await radial.waitFor({state:"visible"});await radial.click();assert.ok(await page.locator("#diamondAssistantPanel").isHidden());await dialog.waitFor({state:"visible"});assert.equal(await page.locator(".diamond-watchdog-dialog").count(),1);await dialog.getByRole("button",{name:"Close Watchdog"}).click();
  await page.evaluate(()=>{window.fixtureAuth.currentUser={uid:"synthetic-guest",isAnonymous:true};window.fixtureAuthCallback(window.fixtureAuth.currentUser);});assert.ok(await support.isHidden());assert.ok(await support.isDisabled());
  console.log("Member-only upper-right Support Watchdog, original mark, explicit diagnostic consent and shared radial launcher verified",mobile?"mobile":"desktop",JSON.stringify(geometry));
  await page.close();
 }
}finally{await browser.close();}
