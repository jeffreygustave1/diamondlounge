import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev",healthUrl="https://diamond-support-ai.jeffreygustave1.workers.dev/health";
for(let i=0;i<35;i++){
 try{
  const [html,health]=await Promise.all([fetch(root+"/dashboard?check="+Date.now()).then(r=>r.text()),fetch(healthUrl).then(r=>r.json())]);
  if(html.includes("assistant.js?v=32")&&health.build==="diamond-support-shared-core-v21-lounge-diamondchat-2026-12-24")break;
 }catch{}
 if(i===34)throw new Error("Timed out waiting for the exact Lounge & Worker release");
 await new Promise(resolve=>setTimeout(resolve,4000));
}
const browser=await chromium.launch({headless:true});
const swipe=async(page,selector,from,to)=>{
 await page.evaluate(({selector,from,to})=>{
  let target=document.querySelector(selector);
  if(!target)throw new Error("Swipe target missing: "+selector);
  const touch=x=>new Touch({identifier:1,target,clientX:x,clientY:120});
  target.dispatchEvent(new TouchEvent("touchstart",{bubbles:true,cancelable:true,touches:[touch(from)],targetTouches:[touch(from)],changedTouches:[touch(from)]}));
  target.dispatchEvent(new TouchEvent("touchmove",{bubbles:true,cancelable:true,touches:[touch(to)],targetTouches:[touch(to)],changedTouches:[touch(to)]}));
  target.dispatchEvent(new TouchEvent("touchend",{bubbles:true,cancelable:true,touches:[],targetTouches:[],changedTouches:[touch(to)]}));
 },{selector,from,to});
};
const state=page=>page.evaluate(()=>({nav:document.querySelector(".dashboard").classList.contains("mobile-nav-open"),scroll:[window.scrollX,window.scrollY],inert:document.querySelector(".dashboard").inert,locked:document.documentElement.classList.contains("dl-assistant-background-locked"),touch:getComputedStyle(document.documentElement).touchAction,focus:document.activeElement?.id}));
try {
 for(const mobile of [false,true]){
  const context=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1363,height:900}});
  const page=await context.newPage();
  await page.goto(root+"/login?redirect=%2Fdashboard",{waitUntil:"domcontentloaded"});
  await page.locator("#guestButton").waitFor({state:"visible",timeout:30000});
  await page.locator("#guestButton").click();
  await page.waitForURL(/\/dashboard(?:\?|$)/,{timeout:30000});
  await page.locator("#mainServerButton").waitFor({state:"attached",timeout:30000});
  if(mobile&&!(await state(page)).nav){
   await swipe(page,".dashboard",12,154);await page.waitForFunction(()=>document.querySelector(".dashboard").classList.contains("mobile-nav-open"),undefined,{timeout:5000});
  }
  await page.locator("#mainServerButton").click();
  await page.locator("#diamondAssistantButton").click();
  const panel=page.locator("#diamondAssistantPanel");await panel.waitFor({state:"visible"});
  await page.waitForFunction(()=>document.querySelector("#diamondAssistantClose img")?.naturalWidth>0);
  const logo=await page.locator("#diamondAssistantClose img").evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect(),s=getComputedStyle(el);return {url:el.currentSrc,fit:s.objectFit,filter:s.filter,transform:s.transform,w:r.width,h:r.height,pw:p.width,ph:p.height};});
  assert.match(logo.url,/diamondchat\.pages\.dev\/api\/brand-logo/);assert.equal(logo.fit,"contain");assert.equal(logo.transform,"none");assert.equal(logo.filter,"none");assert.ok(logo.w<=logo.pw+1&&logo.h<=logo.ph+1);
  const locked=await state(page);assert.equal(locked.inert,true);assert.equal(locked.locked,true);assert.equal(locked.touch,"auto");
  assert.ok(await panel.evaluate(el=>el.contains(document.activeElement)));
  // Check that the modal's scrolling surface is not disabled by the root lock.
  const scrolling=await panel.evaluate(el=>{
   const candidates=[el,...el.querySelectorAll("#diamondAssistantConversation,.dl-ai-assistant-tools-scroll")];
   const scrollable=candidates.find(x=>x.scrollHeight>x.clientHeight+2&&["auto","scroll"].includes(getComputedStyle(x).overflowY));
   if(!scrollable)return {available:false};
   const start=scrollable.scrollTop;scrollable.scrollTop=start+40;
   const changed=scrollable.scrollTop!==start;scrollable.scrollTop=start;
   return {available:true,changed};
  });
  if(scrolling.available)assert.equal(scrolling.changed,true,"modal scroll remains available");
  if(mobile){
   await swipe(page,"#diamondAssistantConversation",250,30);
   assert.equal((await state(page)).nav,locked.nav,"the open assistant must not swipe the background drawer");
   // Actual gestures on the assistant still reach its own controls.
   await page.locator("#diamondAssistantText").tap();
   assert.ok(await page.locator("#diamondAssistantText").evaluate(el=>document.activeElement===el));
  }else{
   const bounds=await panel.boundingBox(), viewport=page.viewportSize();
   const outside={x:viewport.width-35,y:Math.floor(viewport.height/2)};
   assert.ok(outside.x>bounds.x+bounds.width||outside.x<bounds.x||outside.y>bounds.y+bounds.height||outside.y<bounds.y);
   await page.mouse.click(outside.x,outside.y);
   assert.ok(await panel.isVisible(),"outside click should hit shield, not launcher");
   const resultPromise=page.waitForResponse(r=>r.url().includes("diamond-support-ai.jeffreygustave1.workers.dev/diamondchat")&&r.request().method()==="POST",{timeout:60000});
   await page.locator("#diamondAssistantText").fill("Reply with LOUNGE DIAMONDCHAT OK");
   await page.locator("#diamondAssistantText").press("Enter");
   const result=await resultPromise,data=await result.json();
   assert.ok(result.ok(),JSON.stringify(data));assert.equal(data.assistant,"DiamondChat");assert.equal(data.engine,"diamond-core");assert.ok(data.version&&data.answer);
   await page.waitForFunction(()=>document.querySelector("#diamondAssistantPanel")?.dataset.diamondchatEngine==="diamond-core");
   assert.ok(await panel.evaluate(el=>el.contains(document.activeElement)),"focus remains in dialog after sending");
  }
  await page.keyboard.press("Tab");assert.ok(await panel.evaluate(el=>el.contains(document.activeElement)),"Tab stays in dialog");
  await page.keyboard.press("Escape");await panel.waitFor({state:"hidden"});
  const closed=await state(page);assert.equal(closed.locked,false);assert.equal(closed.inert,false);assert.equal(closed.nav,locked.nav);assert.deepEqual(closed.scroll,locked.scroll);
  await page.locator("#mainServerButton").click();assert.ok(await page.locator("#defaultServerActionMenu").isVisible(),"background launcher works again");
  console.log(mobile?"Mobile touch/keyboard/modal check passed":"Desktop logo, canonical chat & modal check passed");
  await context.close();
 }
}finally{await browser.close();}
