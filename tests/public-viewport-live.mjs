import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev";
const browser=await chromium.launch();
try{
 for(const viewport of [{width:320,height:700},{width:390,height:844},{width:820,height:1180},{width:1024,height:768},{width:1366,height:768},{width:1920,height:1080},{width:2560,height:1440}]){
  const mobile=viewport.width<=900,context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile}),page=await context.newPage();
  for(const path of ["/","/login","/create-account"]){
   await page.goto(root+path+"?viewport="+Date.now(),{waitUntil:"domcontentloaded"});
   const geo=await page.evaluate(()=>({innerWidth,visualWidth:visualViewport?.width,scale:visualViewport?.scale,docWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,offenders:[...document.querySelectorAll("body *")].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden").map(el=>({name:el.id||String(el.className).slice(0,60)||el.tagName,rect:el.getBoundingClientRect()})).filter(x=>x.rect.right>visualViewport.width+1&&x.rect.width>5).slice(0,15).map(x=>({name:x.name,x:x.rect.x,w:x.rect.width,right:x.rect.right}))}));
   console.log("Public viewport",viewport.width,path,JSON.stringify(geo));assert.equal(geo.scale,1);assert.ok(geo.docWidth<=viewport.width+1&&geo.bodyWidth<=viewport.width+1,JSON.stringify(geo));
  }
  await context.close();
 }
}finally{await browser.close();}
