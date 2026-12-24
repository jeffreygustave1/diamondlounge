import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev";
let html,adapter,queue,canonical;
for(let i=0;i<30;i++){
 try{
  [html,adapter,queue,canonical]=await Promise.all([root+"/dashboard?watchdog="+Date.now(),root+"/watchdog-lounge-mount.mjs",root+"/watchdog-review.mjs","https://diamondchat.pages.dev/diamond-watchdog.js"].map(u=>fetch(u,{cache:"no-store"}).then(r=>r.text())));
  if(html.includes("watchdog.js?v=27")&&html.includes("loungeSupportWatchdog")&&html.includes("loungeAssistantWatchdog")&&adapter.includes("monitor.addLauncher")&&canonical.includes("defaultDisplayMode"))break;
 }catch{}
 if(i===29)throw Error("Wait for canonical Watchdog release");
 await new Promise(r=>setTimeout(r,4000));
}
const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<head>/i,'<head><base href="'+root+'/">');
const cssLinks=[...markup.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>new URL(m[1],root+"/")).filter(u=>u.origin===root||u.origin==="https://diamondchat.pages.dev");
const css=await Promise.all(cssLinks.map(u=>fetch(u).then(r=>r.text())));
const browser=await chromium.launch();
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile});
  // Use exact live template and canonical production component, fake local auth only.
  // No real member account, Firebase, backend diagnostics, media, or external send.
  await page.route("**/*",route=>route.request().resourceType()==="image"&&route.request().url().startsWith("https://diamondchat.pages.dev/")?route.continue():route.abort());
  await page.setContent(markup,{waitUntil:"load"});for(const source of css)await page.addStyleTag({content:source});
  await page.addScriptTag({content:canonical});
  await page.addScriptTag({content:queue.replaceAll("export ","")+"\nconst MARKER=WATCHDOG_MARKER;\n"+adapter.replace(/^import .*?;\n/m,"").replaceAll("export ","")+"\nwindow.mountFixtureWatchdog=mountLoungeWatchdog;"});
  await page.evaluate(()=>{
   document.querySelectorAll(".dashboard > main > section").forEach(x=>x.hidden=true);
   const support=document.querySelector("#supportBotView");support.hidden=false;document.body.classList.add("dm-mode");
   window.fixtureAuth={currentUser:{uid:"synthetic-guest",isAnonymous:true}};window.fixtureSubmit=0;document.querySelector("#supportBotForm").addEventListener("submit",e=>{e.preventDefault();window.fixtureSubmit++});
   window.openDiamondSupportConversation=()=>{support.hidden=false};window.closeDiamondAssistantForWatchdog=()=>{document.querySelector("#diamondAssistantPanel").hidden=true;return true;};
   window.fixtureMonitor=window.mountFixtureWatchdog({auth:window.fixtureAuth,subscribe:cb=>{window.fixtureAuthCallback=cb;cb(window.fixtureAuth.currentUser);}});
  });
  const support=page.locator("#loungeSupportWatchdog"),radial=page.locator("#loungeAssistantWatchdog");
  assert.ok(await support.isHidden());assert.ok(await radial.isHidden());assert.equal(await support.isDisabled(),true);
  await page.evaluate(()=>{window.fixtureAuth.currentUser={uid:"synthetic-member",isAnonymous:false};window.fixtureAuthCallback(window.fixtureAuth.currentUser);});
  await support.waitFor({state:"visible"});assert.ok(await support.evaluate(el=>el.classList.contains("dw-stacked")));assert.deepEqual(await support.locator(".dw-wordmark > span").allTextContents(),["DIAMOND","WATCHDOG"]);
  const viewportWidth=await page.evaluate(()=>visualViewport.width);const geometry=await support.evaluate(el=>{const header=el.closest("header").getBoundingClientRect(),r=el.getBoundingClientRect(),title=el.closest("header").querySelector(".chat-header-main").getBoundingClientRect();return {x:r.x,right:r.right,w:r.width,h:r.height,headerLeft:header.left,headerRight:header.right,headerBottom:header.bottom,buttonBottom:r.bottom,titleRight:title.right,src:el.querySelector("img")?.src};});
  assert.match(geometry.src,/diamond-watchdog\.gif/);assert.ok(geometry.w>=44&&geometry.w<=geometry.headerRight-geometry.headerLeft);assert.ok(geometry.right<=viewportWidth+1);assert.ok(geometry.right<=geometry.headerRight+1&&geometry.x>=geometry.titleRight-1,JSON.stringify(geometry));assert.ok(geometry.x>geometry.headerLeft+50);assert.ok(geometry.headerBottom-geometry.buttonBottom>=0&&geometry.headerBottom-geometry.buttonBottom<=16,JSON.stringify(geometry));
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
