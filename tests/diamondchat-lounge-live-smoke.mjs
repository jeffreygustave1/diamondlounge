import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev",healthUrl="https://diamond-support-ai.jeffreygustave1.workers.dev/health";
for(let i=0;i<35;i++){
 try{
  const [html,health,fit,home]=await Promise.all([fetch(root+"/dashboard?check="+Date.now()).then(r=>r.text()),fetch(healthUrl).then(r=>r.json()),fetch("https://diamondchat.pages.dev/diamond-gif-fit.css?v=20261224.5",{cache:"no-store"}).then(r=>r.text()),fetch(root+"/?release="+Date.now()).then(r=>r.text())]);
  if(home.includes("landing-support.js?v=18")&&home.includes("brand.css?v=19")&&html.includes("supportbot.js?v=32")&&html.includes("assistant.js?v=37")&&health.build==="diamond-support-shared-core-v23-diamond-identity-2026-12-24"&&fit.includes("--diamondchat-logo-fit-diameter:"))break;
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
// Use the generated all-frame alpha bounds rather than the transparent GIF
// canvas rectangle. The asset remains byte-for-byte original.
const opticalMeasure=locator=>locator.evaluate(el=>{
 const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect(),s=getComputedStyle(el),slot=getComputedStyle(el.parentElement);
 const prop=name=>Number(getComputedStyle(document.documentElement).getPropertyValue("--diamondchat-logo-"+name));
 const scale=Math.min(r.width/el.naturalWidth,r.height/el.naturalHeight);
 const matrix=new DOMMatrixReadOnly(s.transform);
 return {url:el.currentSrc,fit:s.objectFit,filter:s.filter,scale:[matrix.a,matrix.b,matrix.c,matrix.d],overflow:slot.overflowX,
  image:[r.width,r.height],slot:[p.width,p.height],source:[el.naturalWidth,el.naturalHeight],
  content:[(prop("alpha-right")-prop("alpha-left"))*scale,(prop("alpha-bottom")-prop("alpha-top"))*scale],
  radialDiameter:2*prop("alpha-radius")*scale,centerOffset:Math.hypot(r.x+r.width/2-p.x-p.width/2,r.y+r.height/2-p.y-p.height/2)};
});
const verifyOptical=(logo,label)=>{
 assert.match(logo.url,/diamondchat\.pages\.dev\/(api\/brand-logo|diamondchat-original\.gif)/);
 assert.equal(logo.fit,"contain");assert.equal(logo.filter,"none");assert.deepEqual(logo.scale,[1,0,0,1]);
 assert.equal(logo.overflow,"hidden");
 assert.ok(logo.content[0]>Math.min(...logo.slot)*.75,label+" visible art should fill the slot: "+JSON.stringify(logo));
 assert.ok(logo.radialDiameter<=Math.min(...logo.slot)*.97,label+" all-frame radial envelope must stay safely in slot");
 assert.ok(logo.centerOffset<=2,label+" image remains centered");
 console.log(label,JSON.stringify(logo));
};

try {
 const publicCtx=await browser.newContext({viewport:{width:1363,height:900}});
 const publicPage=await publicCtx.newPage();
 await publicPage.goto(root+"/?check="+Date.now(),{waitUntil:"domcontentloaded"});
 await publicPage.locator("#landingSupportOpen").click();
 assert.equal(await publicPage.locator("#landingSupportTitle").textContent(),"Diamond");
 assert.equal(await publicPage.locator("#landingSupportOpen").innerText(),"Diamond Support");
 const brand=await publicPage.evaluate(()=>{const img=document.querySelector(".brand-lockup > img"),a=img.getBoundingClientRect(),word=document.querySelector(".brand-lockup > span").getBoundingClientRect(),sup=document.querySelector("#landingSupportOpen").getBoundingClientRect();return {logo:[a.width,a.height],title:[word.x,word.y,word.bottom],support:[sup.x,sup.y,sup.bottom],transform:getComputedStyle(img).transform};});
 assert.deepEqual(brand.logo,[40,40]);assert.equal(brand.transform,"none");assert.ok(brand.support[1]>=brand.title[2]);console.log("Desktop brand stack",JSON.stringify(brand));
 assert.match(await publicPage.locator(".landing-support-identity [data-diamondchat-logo-slot] img").getAttribute("src"),/diamondchat\.pages\.dev\/api\/brand-logo/);
 console.log('Public homepage canonical identity verified (live model response tested separately)');
 await publicPage.mouse.click(1100,600);
 assert.ok(await publicPage.locator("#landingSupportBackdrop").isHidden(),"outside desktop click dismisses");
 assert.equal(await publicPage.evaluate(()=>document.activeElement.id),"landingSupportOpen");
 await publicCtx.close();
 const mobilePublic=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const mobileHome=await mobilePublic.newPage();await mobileHome.goto(root+"/?zoomcheck="+Date.now(),{waitUntil:"domcontentloaded"});
 const before=await mobileHome.evaluate(()=>({scale:visualViewport.scale,width:visualViewport.width,scroll:scrollY}));
 await mobileHome.locator("#landingSupportOpen").tap();
 const opened=await mobileHome.evaluate(()=>({scale:visualViewport.scale,width:visualViewport.width,scroll:scrollY,font:parseFloat(getComputedStyle(document.querySelector("#landingSupportInput")).fontSize),transform:getComputedStyle(document.querySelector("#landingSupportPanel")).transform,focus:document.activeElement.id}));
 assert.equal(opened.scale,before.scale);assert.equal(opened.width,before.width);assert.equal(opened.scroll,before.scroll);assert.ok(opened.font>=16);assert.equal(opened.transform,"none");assert.equal(opened.focus,"landingSupportPanel");
 await mobileHome.locator("#landingSupportInput").tap();assert.equal(await mobileHome.evaluate(()=>visualViewport.scale),before.scale);
 console.log("Mobile close geometry",JSON.stringify(await mobileHome.evaluate(()=>{const b=document.querySelector("#landingSupportClose"),p=document.querySelector("#landingSupportPanel"),r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {button:[r.x,r.y,r.width,r.height],panel:JSON.stringify(p.getBoundingClientRect()),hit:document.elementFromPoint(x,y)?.outerHTML.slice(0,300),style:[getComputedStyle(b).pointerEvents,getComputedStyle(b).zIndex,getComputedStyle(b).visibility],viewport:[innerWidth,innerHeight,visualViewport.width,visualViewport.height,visualViewport.scale,visualViewport.offsetTop],scroll:[scrollX,scrollY]};})));
 await mobileHome.locator("#landingSupportClose").tap({timeout:5000});assert.ok(await mobileHome.locator("#landingSupportBackdrop").isHidden());
 await mobileHome.locator("#landingSupportOpen").tap();await mobileHome.touchscreen.tap(380,800);assert.ok(await mobileHome.locator("#landingSupportBackdrop").isHidden(),"outside mobile tap dismisses");
 console.log("Mobile public Diamond Support opens without focus zoom or scroll displacement and dismisses outside",JSON.stringify(opened));await mobilePublic.close();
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
  await page.waitForFunction(()=>document.querySelector("#diamondAssistantButton img")?.naturalWidth>0);
  const radial=await page.locator("#diamondAssistantButton img").evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect(),s=getComputedStyle(el);return {w:r.width,h:r.height,pw:p.width,ph:p.height,fit:s.objectFit,transform:s.transform};});
  assert.equal(radial.transform,"none");assert.equal(radial.fit,"contain");assert.ok(radial.w<=radial.pw+1&&radial.h<=radial.ph+1,"accepted radial stays unchanged");
  await page.locator("#diamondAssistantButton").click();
  const panel=page.locator("#diamondAssistantPanel");await panel.waitFor({state:"visible"});
  await page.waitForFunction(()=>document.querySelector("#diamondAssistantClose img")?.naturalWidth>0);
  const logo=await opticalMeasure(page.locator("#diamondAssistantClose img"));
  verifyOptical(logo,mobile?"Mobile Lounge header":"Desktop Lounge header");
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
   assert.ok(await panel.isHidden(),"outside click should dismiss, rather than activate underlying control");
   await page.locator("#mainServerButton").click();
   if(!await page.locator("#diamondAssistantButton").isVisible()) await page.locator("#mainServerButton").click();
   await page.locator("#diamondAssistantButton").click();await panel.waitFor({state:"visible"});
   assert.ok(await panel.evaluate(el=>el.contains(document.activeElement)),"focus remains in dialog after sending");
  }
  await page.keyboard.press("Tab");assert.ok(await panel.evaluate(el=>el.contains(document.activeElement)),"Tab stays in dialog");
  await page.keyboard.press("Escape");await panel.waitFor({state:"hidden"});
  const closed=await state(page);assert.equal(closed.locked,false);assert.equal(closed.inert,false);assert.equal(closed.nav,locked.nav);assert.deepEqual(closed.scroll,locked.scroll);
  await page.locator("#mainServerButton").click();assert.ok(await page.locator("#defaultServerActionMenu").isVisible(),"background launcher works again");
  if(!mobile){
   await page.locator("#mainServerButton").click();
   await page.locator("#dmHomeButton").click();
   await page.locator("#supportBotOpen").click();
   assert.equal(await page.locator("#supportBotTitle").textContent(),"Diamond");
   assert.equal(await page.locator("#supportBotOpen").innerText(),"Diamond Support");
   assert.match(await page.locator("#supportBotView .support-bot-header [data-diamondchat-logo-slot] img").getAttribute("src"),/diamondchat\.pages\.dev\/api\/brand-logo/);
   const dmResponse=page.waitForResponse(r=>r.url().endsWith("/diamondchat")&&r.request().method()==="POST",{timeout:60000});
   await page.locator("#supportBotInput").fill("What is your personal assistant name? Reply in one short sentence.");
   await page.locator("#supportBotInput").press("Enter");
   const dr=await dmResponse,dd=await dr.json();assert.ok(dr.ok(),JSON.stringify(dd));assert.equal(dd.assistant,"DiamondChat");assert.equal(dd.engine,"diamond-core");assert.ok(dd.version&&dd.answer);assert.match(dd.answer,/\bDiamond\b/i);
   await page.waitForFunction(()=>document.querySelector("#supportBotView")?.dataset.diamondchatEngine==="diamond-core");
   console.log("Guest DM DiamondChat canonical response verified",dd.version);
  }
  console.log(mobile?"Mobile touch/keyboard/modal check passed":"Desktop logo, canonical chat & modal check passed");
  await context.close();
 }
 // Also check the original DiamondChat workspace on both representative
 // viewports, using the same centrally generated rules.
 for(const mobile of [false,true]){
  const context=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1363,height:900}});
  const page=await context.newPage();
  await page.goto("https://diamondchat.pages.dev/",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>[...document.querySelectorAll(".gem img,#send img")].some(el=>el.naturalWidth>0&&el.getBoundingClientRect().width>0));
  const logos=page.locator(".gem img:visible,#send img:visible");
  for(let i=0;i<await logos.count();i++){
   const logo=logos.nth(i);
   await logo.evaluate(el=>el.decode().catch(()=>{}));
   verifyOptical(await opticalMeasure(logo), (mobile?"Mobile":"Desktop")+" DiamondChat slot "+i);
  }
  await context.close();
 }
 // DiamondSite's own tab mark must keep its independent asset and fit.
 const site=await browser.newContext({viewport:{width:1363,height:900}});
 const page=await site.newPage();
 await page.goto("https://diamondsite.pages.dev/",{waitUntil:"domcontentloaded"});
 await page.locator("#aiLaunch").click();
 await page.waitForFunction(()=>document.querySelector("#siteDiamondOptions .diamond-composer-launcher img")?.naturalWidth>0);
 verifyOptical(await opticalMeasure(page.locator("#siteDiamondOptions .diamond-composer-launcher img")),"DiamondSite shared composer");
 const mark=await page.locator(".browser-brand img").evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return {url:el.currentSrc,w:r.width,h:r.height,pw:p.width,ph:p.height,fit:getComputedStyle(el).objectFit,transform:getComputedStyle(el).transform};});
 assert.match(mark.url,/diamondsite-tab\.gif/);assert.equal(mark.fit,"contain");assert.equal(mark.transform,"none");assert.ok(mark.w<=mark.pw+1&&mark.h<=mark.ph+1);
 console.log("DiamondSite independent browser mark unchanged",JSON.stringify(mark));
 await site.close();
}finally{await browser.close();}
