import assert from "node:assert/strict";
import {chromium} from "playwright";
import {readFileSync} from "node:fs";
const root="https://diamond-lounge.pages.dev";
assert.match(readFileSync("script.js","utf8"),/await signOut\(auth\);\s*window\.location\.replace\("login\.html"\)/);
for(let i=0;i<35;i++){
 const text=await fetch(root+"/login.html?check="+Date.now()).then(r=>r.text()).catch(()=>"");
 if(text.includes("dl-login-document")&&text.includes("signInClose"))break;
 if(i===34)throw new Error("Sign-in release unavailable");
 await new Promise(resolve=>setTimeout(resolve,4000));
}
const browser=await chromium.launch({headless:true});
try{
 for(const mobile of [false,true]){
  const ctx=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1363,height:650}});
  const page=await ctx.newPage();
  for(const method of ["backdrop","escape","close"]){
   const response=await page.goto(root+"/login?redirect=%2Fdashboard&check="+Date.now()+"-"+method,{waitUntil:"domcontentloaded"});
   console.log("Loaded",page.url(),response?.status(),mobile?"mobile":"desktop",method);
   assert.ok(response?.ok(),"sign-in document did not load");
   await page.locator("#signInPanel").waitFor({state:"visible"});
   assert.ok(await page.locator("#guestButton").isVisible());
   const geometry=await page.evaluate(()=>({height:document.scrollingElement.scrollHeight,viewport:innerHeight,bodyOverflow:getComputedStyle(document.body).overflowY,rootOverflow:getComputedStyle(document.documentElement).overflowY,touch:getComputedStyle(document.documentElement).touchAction}));
   assert.ok(geometry.height>geometry.viewport,"sign-in must naturally overflow shorter viewport: "+JSON.stringify(geometry));
   assert.equal(geometry.rootOverflow,"auto");
   if(mobile){
    const cdp=await ctx.newCDPSession(page);const x=195;
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y:700}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:400}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await cdp.detach();
   }else{await page.mouse.move(650,400);await page.mouse.wheel(0,600);}
   await page.waitForFunction(()=>window.scrollY>0);
   assert.ok(await page.locator("#phoneButton").isVisible());
   if(method==="backdrop")await page.mouse.click(3,200);
   else if(method==="escape")await page.keyboard.press("Escape");
   else await page.locator("#signInClose").click();
   await page.waitForURL(url=>url.pathname==="/"&&url.hash==="#landingSignIn");
   assert.ok(await page.locator(".landing-hero").isVisible());assert.equal(await page.locator(".dashboard").count(),0);
   await page.waitForFunction(()=>document.activeElement?.id==="landingSignIn");
   assert.ok(await page.locator("#landingSignIn").isVisible());
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.mouse.move(195,400);await page.mouse.wheel(0,450);await page.waitForFunction(()=>window.scrollY>0);
   console.log(mobile?"mobile":"desktop",method,"login scroll, public home dismissal, focus and home scroll passed");
  }
  await ctx.close();
 }
}finally{await browser.close();}
