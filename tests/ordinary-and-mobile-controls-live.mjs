import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev";
let html,script,chrome,watch,composer;
for(let i=0;i<30;i++){
 try{
  [html,script,chrome,watch,composer]=await Promise.all([root+"/dashboard?controls="+Date.now(),root+"/script.js?v=349",root+"/mobile-voice-chrome.js",root+"/watch-feature-youtube-v1.js?layout=6","https://diamondchat.pages.dev/diamond-composer.js"].map(u=>fetch(u,{cache:"no-store"}).then(r=>r.text())));
  if(html.includes("script.js?v=348")&&html.includes("voice-dock-fix.css?v=28")&&html.includes("style.css?v=403")&&script.includes('variant:"host-actions"')&&watch.includes("data-dl-watch-empty-open")&&composer.includes("host-actions"))break;
 }catch{}
 if(i===29)throw Error("Live controls release not available");
 await new Promise(r=>setTimeout(r,4000));
}
const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
const cssLinks=[...markup.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>new URL(m[1],root+"/")).filter(u=>u.origin===root||u.origin==="https://diamondchat.pages.dev");
const css=await Promise.all(cssLinks.map(u=>fetch(u).then(r=>r.text())));
const marker=script.indexOf("DIAMOND LOUNGE — SITEWIDE GLASS COMPOSER"),begin=script.indexOf("(() => {",marker);
const end=script.indexOf("})();",script.indexOf("Diamond Lounge sitewide glass composers initialized.",begin))+5;
const ordinary=script.slice(begin,end);assert.ok(ordinary.includes('variant:"host-actions"'));
const layoutSource=script.slice(script.indexOf("const createdServerPanel ="),script.indexOf('window.addEventListener("resize", syncCreatedServerPanelLayout);')+"window.addEventListener(\"resize\", syncCreatedServerPanelLayout);".length);
const make=watch.slice(watch.indexOf("  function makeTile("),watch.indexOf("  function postYouTubeCommand("));
const sizing=watch.slice(watch.indexOf("  function applyResponsiveWatchTileSizing("),watch.indexOf("  function syncResponsiveWatchTileSizing("));
assert.ok(sizing.includes("actualPlayer"));
const browser=await chromium.launch();
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile});
  await page.route("**/*",route=>route.request().url()===root+"/control-fixture"?route.fulfill({contentType:"text/html",body:markup}):route.abort());
  await page.goto(root+"/control-fixture");for(const source of css)await page.addStyleTag({content:source});
  await page.addScriptTag({content:composer});await page.evaluate(()=>{window.currentUser={uid:"synthetic-member",isAnonymous:false};});await page.addScriptTag({content:ordinary});await page.evaluate(source=>{new Function("const serverView=document.querySelector(\'#serverView\');\n"+source+"\nwindow.fixtureSyncServerPanel=syncCreatedServerPanelLayout;")();},layoutSource);
  for(const [viewId,formId,inputId] of [["loungeView","messageForm","messageInput"],["serverView","createdServerMessageForm","createdServerMessageInput"],["dmConversationView","dmMessageForm","dmMessageInput"]]){
   await page.evaluate(({viewId})=>{document.querySelectorAll(".dashboard > main > section").forEach(x=>x.hidden=true);document.querySelector("#"+viewId).hidden=false;document.body.classList.toggle("dm-mode",viewId==="dmConversationView");window.fixtureSyncServerPanel?.();},{viewId});
   const form=page.locator("#"+formId),input=page.locator("#"+inputId),launcher=form.getByRole("button",{name:"Open message options"}),plus=form.getByRole("button",{name:"Add an attachment"});
   await launcher.waitFor({state:"visible"});assert.match(await launcher.locator("img").getAttribute("src"),/diamond-lounge\.pages\.dev\/diamond-favicon\.gif/);assert.ok((await launcher.boundingBox()).width>=40,"canonical animated options launcher must have a usable hit target");
   assert.equal(await form.locator(".dl-composer-gift,.dl-composer-gif,.dl-composer-sticker,.dl-composer-emoji").count(),0);
   const geometry=await form.evaluate(el=>{const r=x=>x.getBoundingClientRect();const p=r(el.querySelector(".dl-composer-left-add")),i=r(el.querySelector('input[type=text]')),d=r(el.querySelector(".diamond-composer-launcher"));return {plus:p.x,input:i.x,inputRight:i.right,diamond:d.x,diamondRight:d.right,viewport:document.documentElement.clientWidth};});
   assert.ok(geometry.plus<geometry.input&&geometry.inputRight<=geometry.diamond+2&&geometry.diamondRight<=geometry.viewport+1,JSON.stringify(geometry));
   await launcher.click();await form.getByRole("button",{name:"Emoji",exact:true}).click();const pop=page.getByRole("dialog",{name:"Emoji"});await pop.waitFor();await pop.getByRole("searchbox",{name:"Search emojis"}).fill("diamond gem");await pop.getByRole("button",{name:"diamond gem"}).click();assert.equal(await input.inputValue(),"💎");
   await launcher.click();await form.getByRole("button",{name:"Stickers",exact:true}).click();const sticker=page.getByRole("dialog",{name:"Sticker packs"});await sticker.waitFor();await sticker.getByRole("button",{name:"💎 Diamond"}).click();assert.match(await input.inputValue(),/\[\[dl-sticker\|/);
   await launcher.click();await form.getByRole("button",{name:"GIF",exact:true}).click();await page.getByRole("dialog",{name:"GIF picker"}).waitFor();await page.keyboard.press("Escape");
   await plus.click();assert.ok(await page.getByRole("button",{name:"File upload unavailable"}).isDisabled());await page.keyboard.press("Escape");
   await page.evaluate(()=>window.currentUser={uid:"synthetic-guest",isAnonymous:true});await launcher.click();assert.ok(await form.getByRole("button",{name:"Emoji",exact:true}).isDisabled());await launcher.click();await page.evaluate(()=>window.currentUser={uid:"synthetic-member",isAnonymous:false});
   console.log("Shared ordinary composer and genuine existing pickers verified",formId,mobile?"mobile":"desktop",JSON.stringify(geometry));
  }
  if(mobile){
   await page.evaluate(()=>{document.querySelectorAll(".dashboard > main > section").forEach(x=>x.hidden=true);document.querySelector("#loungeView").hidden=false;document.querySelector("#loungeView").classList.add("is-voice-call");document.body.classList.remove("dm-mode");const call=document.createElement("div");call.className="created-server-voice-call dl-mobile-voice-call";call.id="fixtureVoiceCall";const stage=document.createElement("div");stage.id="loungeVoiceStage";stage.className="created-server-voice-stage";const dock=document.createElement("div");dock.className="dl-mobile-voice-panel";dock.innerHTML='<button type="button">Mute</button>';const menu=document.createElement("div");menu.id="fixtureVoiceMenu";menu.hidden=true;document.body.append(menu);call.append(stage,dock);const host=document.querySelector("#loungeVoiceCallView");host.hidden=false;host.append(call);window.DiamondVoiceStageLayout={owns:()=>true,refresh:()=>{}};});
   await page.addScriptTag({content:chrome});
   await page.evaluate(()=>DiamondMobileVoiceChrome.mount(document.querySelector("#fixtureVoiceCall"),document.querySelector("#fixtureVoiceCall .dl-mobile-voice-panel"),document.querySelector("#fixtureVoiceMenu"),{idleMs:400}));
   const reveal=page.getByRole("button",{name:"Show voice controls"});await reveal.waitFor({state:"visible"});await reveal.tap();assert.ok(await reveal.isHidden());await page.locator(".dl-mobile-voice-panel button").focus();await page.waitForTimeout(650);assert.ok(await reveal.isHidden(),"focused control must remain visible");await page.locator(".dl-mobile-voice-panel button").evaluate(el=>el.blur());await reveal.waitFor({state:"visible"});await reveal.tap();await page.locator("#fixtureVoiceMenu").evaluate(el=>el.hidden=false);await page.waitForTimeout(650);assert.ok(await reveal.isHidden(),"open menu never auto-hides controls");await page.locator("#fixtureVoiceMenu").evaluate(el=>el.hidden=true);await reveal.waitFor({state:"visible"});console.log("Mobile reveal tap, inactivity, focus and menu behavior verified");
   await page.addScriptTag({content:make+"\n"+sizing+"\nwindow.fixtureShowCount=0;function show(){window.fixtureShowCount++}window.fixtureWatch={makeTile,applyResponsiveWatchTileSizing};"});
   await page.evaluate(()=>{const {tile,screen}=window.fixtureWatch.makeTile("Your Watch",true);tile.id="fixtureWatch";tile.style.cssText="width:165px!important;height:165px!important;display:flex!important;flex-direction:column!important";const player=document.createElement("div");player.className="dl-watch-player";player.innerHTML='<div class="dl-watch-empty"><span>◆</span><strong>YOUR WATCH LOUNGE</strong><small>Choose a video to get started</small></div>';screen.append(player);document.querySelector("#loungeVoiceStage").append(tile);window.fixtureWatch.applyResponsiveWatchTileSizing(tile);});
   const empty=page.locator("#fixtureWatch .dl-watch-empty");await empty.waitFor({state:"visible"});const box=await empty.evaluate(el=>{let r=el.getBoundingClientRect(),s=getComputedStyle(el);return {w:r.width,h:r.height,background:s.backgroundColor,opacity:s.opacity,visibility:s.visibility};});assert.ok(box.w>100&&box.h>40,JSON.stringify(box));assert.equal(box.background,"rgb(16, 17, 20)");assert.equal(box.opacity,"1");const frame=await page.locator("#fixtureWatch").evaluate(el=>{const s=getComputedStyle(el),scope=el.querySelector(".dl-watch-scope-note"),r=scope.getBoundingClientRect();return {padding:s.padding,border:s.borderTopWidth,scope:[r.width,r.height],aria:el.getAttribute("aria-describedby")};});assert.equal(frame.padding,"0px");assert.equal(frame.border,"0px");assert.ok(frame.scope[0]<=2&&frame.scope[1]<=2&&frame.aria);await empty.getByRole("button",{name:"Choose a video"}).tap();assert.equal(await page.evaluate(()=>window.fixtureShowCount),1);console.log("Mobile real Watch placeholder visible and actionable",JSON.stringify(box));
  }
  await page.close();
 }
}finally{await browser.close();}
