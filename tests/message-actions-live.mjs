import assert from "node:assert/strict";
import {chromium} from "playwright";
const root="https://diamond-lounge.pages.dev",core="https://diamond-support-ai.jeffreygustave1.workers.dev/diamondchat";
const formatPrompt="Hi Diamond! How are you? Can you please guide me to enable screen sharing?",formatReply="Hi! I'm doing well 😊\n\n## Screen sharing\n\n**Desktop:** Choose Share screen.\n\n- Select the tab or window.\n- Confirm the browser permission.\n\nThe literal code `**unchanged**` stays intact. [Lounge help](https://diamond-lounge.pages.dev/) and [unsafe](javascript:alert(1)).\n\n<img src=x onerror=\"window.__injected=true\">";
for(let i=0;i<35;i++){
 try{
  const [home,dash,shared]=await Promise.all([fetch(root+"/?actions="+Date.now()).then(r=>r.text()),fetch(root+"/dashboard?actions="+Date.now()).then(r=>r.text()),fetch("https://diamondchat.pages.dev/diamond-message-actions.js",{cache:"no-store"}).then(r=>r.text())]);
  if(home.includes("landing-support.js?v=21")&&dash.includes("assistant.js?v=42")&&dash.includes("supportbot.js?v=35")&&dash.includes("voice-dock-fix.css?v=28")&&home.includes("diamond-composer.js")&&home.includes("diamond-message-actions.js")&&dash.includes("diamond-message-actions.js")&&home.includes("diamond-message-renderer.js")&&dash.includes("diamond-message-renderer.js")&&shared.includes("editMode"))break;
 }catch{}
 if(i===34)throw Error("Timed out waiting for exact message action release");
 await new Promise(r=>setTimeout(r,4000));
}
// Live guide smoke is opt-in, to avoid accidental model requests while the
// deterministic route is being independently verified by the Core team.
if(process.env.VERIFY_REAL_LOUNGE_GUIDE==="1"){
// The reviewed screen-share guide is resolved by the canonical Core's trusted
// Lounge-host fast path (no model inference, no D1, no private user data).
const directHelp=await fetch(core,{method:"POST",headers:{"content-type":"application/json",origin:root},body:JSON.stringify({message:"can you please guide me to enable screen sharing?",history:[]})});
const guide=await directHelp.json();assert.ok(directHelp.ok,JSON.stringify(guide));assert.equal(guide.engine,"diamond-core");assert.match(guide.answer,/Share screen/i);assert.match(guide.answer,/Start screen sharing/i);assert.match(guide.answer,/End stream/i);console.log("Verified actual canonical Lounge screen-share help",guide.version);
}
const browser=await chromium.launch({headless:true});
async function create(mobile){
 const context=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1363,height:900}});
 await context.addInitScript(()=>{
   window.__copies=[];window.__shares=[];window.__micCalls=0;
   Object.defineProperty(window,"SpeechRecognition",{configurable:true,value:class{constructor(){window.__micCalls++;}start(){}stop(){}abort(){}}});
   Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.__copies.push(text);}}});
   Object.defineProperty(navigator,"share",{configurable:true,value:async payload=>{window.__shares.push(payload);}});
 });
 const page=await context.newPage(),requests=[];
 await page.route(core,async route=>{
   if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":root,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type"}});
   const payload=route.request().postDataJSON();requests.push(payload);
   if(payload.message==="Fail regeneration test")return route.fulfill({status:503,headers:{"access-control-allow-origin":root,"content-type":"application/json"},body:JSON.stringify({error:"Synthetic outage"})});
   await route.fulfill({status:200,headers:{"access-control-allow-origin":root,"content-type":"application/json"},body:JSON.stringify({assistant:"DiamondChat",engine:"diamond-core",version:"synthetic-test",answer:payload.message===formatPrompt?formatReply:"Diamond reply: "+payload.message})});
 });
 return {context,page,requests};
}
async function actionTest(page,requests,scope,input,conversation,submit){
 await page.waitForFunction(()=>!!window.DiamondMessageActions);
 const initial=requests.length;
 const form=page.locator(input).locator("xpath=ancestor::form");
 await page.waitForFunction(selector=>document.querySelector(selector)?.closest("form")?.dataset.diamondComposer==="canonical",input);
 assert.equal(await page.locator(input).evaluate(el=>el.tagName),"TEXTAREA");
 assert.equal(await form.locator('button[type="submit"]:visible').count(),0,"no local send arrow");
 const launcher=form.getByRole("button",{name:"Open Diamond options"});assert.ok(await launcher.isVisible());assert.match(await launcher.locator("img").getAttribute("src"),/diamondchat\.pages\.dev\/api\/brand-logo/);
 await launcher.click();const menu=form.getByRole("group",{name:"Diamond options"});assert.ok(await menu.isVisible());
 assert.equal(await menu.getByRole("button",{name:"Voice typing"}).count(),1);assert.equal(await menu.getByRole("button",{name:"Talk to Diamond"}).count(),1);
 assert.equal(await menu.getByText("Think deeper").count(),0);assert.equal(await menu.getByText("Share a selected tab").count(),0);
 page.once("dialog",dialog=>dialog.dismiss());await menu.getByRole("button",{name:"Voice typing"}).click();assert.equal(await page.evaluate(()=>window.__micCalls),0,"declining voice consent starts no microphone");
 await page.locator(input).click();assert.ok(await menu.isHidden(),"draft click closes options without dismissing host");
 await page.locator(input).fill("Test line");await page.locator(input).press("Shift+Enter");assert.ok((await page.locator(input).inputValue()).includes("\n"));assert.equal(requests.length,initial);
 await page.locator(input).fill("");
 console.log("Canonical shared composer, permissions, keyboard and menu verified",scope);
 const send=async text=>{await page.locator(input).fill(text);await page.locator(input).press("Enter");await page.waitForFunction(()=>document.querySelector(".diamond-user-message-actions"),{timeout:10000});await page.waitForFunction(({scope,text})=>document.querySelector(scope)?.textContent.includes("Diamond reply: "+text),{scope,text});};
 await send("First private test text");await send("Later private test text");
 const userRow=page.locator(scope+" .diamond-message-action-row").filter({hasText:"First private test text"}).filter({has:page.getByRole("group",{name:"Your message actions"})}).first();
 const actions=userRow.getByRole("group",{name:"Your message actions"});
 assert.equal(await actions.getByRole("button").count(),3);assert.equal(await actions.evaluate(el=>getComputedStyle(el).opacity),"0");
 const coarse=await page.evaluate(()=>matchMedia("(pointer:coarse)").matches);if(coarse)await userRow.tap();else await userRow.hover();
 await actions.waitFor({state:"visible"});console.log("Reveal diagnostics",scope,await userRow.evaluate(el=>({hover:el.matches(":hover"),class:el.className,media:matchMedia("(hover:hover) and (pointer:fine)").matches,opacity:getComputedStyle(el.querySelector(".diamond-user-message-actions")).opacity})));await page.waitForFunction(()=>[...document.querySelectorAll("[aria-label='Your message actions']")].some(el=>getComputedStyle(el).opacity==="1"),undefined,{timeout:3000});
 await actions.getByRole("button",{name:"Copy your message"}).click();
 await actions.getByRole("button",{name:"Share your message"}).click();
 assert.deepEqual(await page.evaluate(()=>window.__copies.slice(-1)),["First private test text"]);
 assert.deepEqual(await page.evaluate(()=>window.__shares.slice(-1)),[{text:"First private test text"}]);
 assert.equal(requests.length,initial+2,"copy/share do not call AI or send anything automatically");
 await actions.getByRole("button",{name:"Edit your message"}).click();
 const editor=page.getByRole("dialog",{name:"Edit your message"});await editor.waitFor();
 await editor.getByRole("textbox",{name:"Edited message"}).fill("Revised first test text");
 await editor.getByRole("button",{name:"Regenerate"}).click();
 await editor.waitFor({state:"hidden"});
 await page.waitForFunction(({scope})=>document.querySelector(scope)?.textContent.includes("Diamond reply: Revised first test text"),{scope});
 assert.equal(requests.length,initial+3);assert.equal(requests.at(-1).message,"Revised first test text");
 assert.ok(!JSON.stringify(requests.at(-1).history).includes("First private test text"));assert.ok(!JSON.stringify(requests.at(-1).history).includes("Later private test text"));
 assert.ok(!(await page.locator(scope).innerText()).includes("Later private test text"));
 assert.equal(await page.locator(scope).getByRole("group",{name:"Your message actions"}).count(),1);
 await page.getByRole("button",{name:"Previous conversation version"}).click();assert.ok((await page.locator(scope).innerText()).includes("Later private test text"));
 await page.getByRole("button",{name:"Next conversation version"}).click();assert.ok((await page.locator(scope).innerText()).includes("Revised first test text"));
 const revisedRow=page.locator(scope+" .diamond-message-action-row").filter({hasText:"Revised first test text"}).filter({has:page.getByRole("group",{name:"Your message actions"})}).first();if(coarse)await revisedRow.tap();else await revisedRow.hover();await revisedRow.getByRole("button",{name:"Edit your message"}).click();
 const failureEditor=page.getByRole("dialog",{name:"Edit your message"});await failureEditor.getByRole("textbox",{name:"Edited message"}).fill("Fail regeneration test");await failureEditor.getByRole("button",{name:"Regenerate"}).click();
 await failureEditor.getByText("Diamond could not regenerate. Your original conversation is unchanged.").waitFor();assert.ok((await page.locator(scope).innerText()).includes("Revised first test text"));assert.ok(!(await page.locator(scope).innerText()).includes("Fail regeneration test"));await failureEditor.getByRole("button",{name:"Cancel"}).click();
 const replyRow=page.locator(scope+" .diamond-message-action-row").filter({hasText:"Diamond reply: Revised first test text"}).filter({has:page.getByRole("group",{name:"Diamond reply actions"})}).first();if(coarse)await replyRow.tap();else await replyRow.hover();const replyActions=replyRow.getByRole("group",{name:"Diamond reply actions"});assert.equal(await replyActions.getByRole("button",{name:"Edit Diamond reply"}).count(),0);await replyActions.getByRole("button",{name:"Copy Diamond reply"}).click();assert.equal(await page.evaluate(()=>window.__copies.at(-1)),"Diamond reply: Revised first test text");await replyActions.getByRole("button",{name:"Retry Diamond reply"}).click();await page.waitForFunction(()=>[...document.querySelectorAll(".dl-conversation-versions")].some(el=>el.textContent.includes("Version 3 / 3")));assert.equal(requests.at(-1).message,"Revised first test text");console.log("Original conversation branch preserved, failure rolled back, role-aware reply Retry works",scope);
 const scroll=await page.locator(conversation).evaluate(el=>{
   const style=getComputedStyle(el),f=document.createElement("div");f.style.cssText="height:2000px!important;min-height:2000px!important;flex:0 0 2000px!important;display:block!important;";el.appendChild(f);let start=el.scrollTop;el.scrollTop=0;el.scrollTop=120;let after=el.scrollTop;const clientHeight=el.clientHeight,scrollHeight=el.scrollHeight;f.remove();el.scrollTop=start;
   return {width:style.scrollbarWidth,pseudo:getComputedStyle(el,"::-webkit-scrollbar").display,after,overflow:style.overflowY,clientHeight,scrollHeight};});
 assert.equal(scroll.width,"none");assert.equal(scroll.pseudo,"none");assert.ok(scroll.after>0,JSON.stringify(scroll));
 console.log("Verified controls, selected copy/share, edit+regenerate, scrolling",scope,JSON.stringify(scroll));
 await page.locator(input).fill(formatPrompt);await page.locator(input).press("Enter");
 await page.waitForFunction(({scope})=>!!window.DiamondMessageRenderer&&document.querySelector(scope)?.textContent.includes("Desktop:"),{scope});
 const formatted=page.locator(scope+" .diamond-message-action-row").filter({hasText:"Screen sharing"}).filter({has:page.getByRole("group",{name:"Diamond reply actions"})}).last();
 await formatted.waitFor();assert.equal(await formatted.locator("strong").filter({hasText:"Desktop:"}).count(),1);
 assert.equal(await formatted.locator("code").filter({hasText:"**unchanged**"}).count(),1);
 assert.equal(await formatted.locator("h1,h2,h3,h4,h5,h6").filter({hasText:"Screen sharing"}).count(),1);
 assert.equal(await formatted.locator("li").count(),2);
 assert.equal(await formatted.locator('a[href^="javascript:"]').count(),0);assert.equal(await formatted.locator("img[src=x]").count(),0);
 assert.equal(await page.evaluate(()=>window.__injected),undefined);assert.ok(!(await formatted.innerText()).includes("**Desktop:**"));
 assert.ok((await formatted.innerText()).includes("😊"));assert.ok((await formatted.innerText()).includes("**unchanged**"));
 if(coarse)await formatted.tap();else await formatted.hover();const formattedActions=formatted.getByRole("group",{name:"Diamond reply actions"});await formattedActions.getByRole("button",{name:"Copy Diamond reply"}).click();const plain=await page.evaluate(()=>window.__copies.at(-1));assert.ok(plain.includes("Desktop:")&&!plain.includes("**Desktop:**")&&plain.includes("**unchanged**"));await formattedActions.getByRole("button",{name:"Share Diamond reply"}).click();assert.equal((await page.evaluate(()=>window.__shares.at(-1))).text,plain);
 console.log("Canonical assistant rich-text renderer, safe links, literal code and plain copy/share verified",scope);

}
async function measureLogo(page,selector,slotSelector){
 const logo=page.locator(selector);await logo.waitFor({state:"visible"});await logo.evaluate(el=>el.decode());
 const data=await logo.evaluate((el,slotSelector)=>{const r=el.getBoundingClientRect(),slot=slotSelector?el.closest(slotSelector):el,p=slot.getBoundingClientRect(),style=getComputedStyle(el);const scale=Math.min(r.width/el.naturalWidth,r.height/el.naturalHeight);return {url:el.currentSrc,natural:[el.naturalWidth,el.naturalHeight],box:[r.width,r.height],slot:[p.width,p.height],art:[95*scale,59*scale],transform:style.transform,fit:style.objectFit};},slotSelector);
 assert.match(data.url,/diamond-favicon\.gif/);assert.deepEqual(data.natural,[107,107]);assert.equal(data.transform,"none");assert.equal(data.fit,"contain");
 const edge=Math.min(...data.slot);assert.ok(data.art[0]>=edge*.70&&data.art[0]<=edge*.95,JSON.stringify(data));
 console.log("Original Lounge optical fit",selector,JSON.stringify(data));
}
async function verifyToolLayout(page){const toolLabels=["User Studio","Voice Studio","AI Voice Shop","AI Settings","Try saying","AI indicator light shop"];const panel=page.locator("#diamondAssistantPanel"),toolPane=page.locator("#diamondAssistantToolPane"),launcher=panel.getByRole("button",{name:"Open Diamond options"});await launcher.waitFor();const attachmentLauncher=panel.getByRole("button",{name:"Add attachments"});assert.ok(await attachmentLauncher.isVisible());const left=await attachmentLauncher.boundingBox(),draft=await panel.locator("#diamondAssistantText").boundingBox(),right=await launcher.boundingBox();assert.ok(left.x+left.width<=draft.x+2&&draft.x+draft.width<=right.x+2,JSON.stringify({left,draft,right}));await attachmentLauncher.click();const attachmentOptions=panel.getByRole("group",{name:"Attachment options"});assert.ok(await attachmentOptions.isVisible());assert.equal(await attachmentOptions.getByRole("button").count(),2);assert.ok(await attachmentOptions.getByRole("button",{name:/Choose image or video/}).isDisabled(),"guest must not be granted media attachment access");await page.keyboard.press("Escape");assert.ok(await attachmentOptions.isHidden());assert.ok(await toolPane.isHidden());const geometry=await panel.evaluate(el=>{const f=el.querySelector("#diamondAssistantTextForm"),c=el.querySelector("#diamondAssistantConversation");return {panel:el.clientHeight,chat:c.clientHeight,background:getComputedStyle(f).backgroundColor};});assert.ok(geometry.chat>geometry.panel*0.55,JSON.stringify(geometry));assert.equal(geometry.background,"rgba(0, 0, 0, 0)");for(const label of toolLabels){await launcher.click();await panel.getByRole("button",{name:label,exact:true}).click();assert.ok(await toolPane.isVisible());assert.equal(await page.locator("#diamondAssistantToolTitle").textContent(),label);assert.equal(await toolPane.locator("[data-assistant-tool]:visible").count(),1);await toolPane.getByRole("button",{name:"Return to conversation"}).click();assert.ok(await toolPane.isHidden());}console.log("Canonical Lounge tools + transparent expanded conversation",await page.viewportSize(),geometry);}
async function verifyLogin(page){await page.goto(root+"/login?optical="+Date.now(),{waitUntil:"domcontentloaded"});assert.equal(await page.locator("#signInTitle").textContent(),"Welcome");await measureLogo(page,".auth-brand-gem");}
try{
 for(const mobile of [false,true]){
  const {context,page,requests}=await create(mobile);await page.goto(root+"/?messageactions="+Date.now(),{waitUntil:"domcontentloaded"});await page.locator("#landingSupportOpen").click();
  await actionTest(page,requests,"#landingSupportMessages","#landingSupportInput","#landingSupportMessages");await verifyLogin(page);await context.close();
 }
 const {context,page,requests}=await create(false);await page.goto(root+"/login?redirect=%2Fdashboard",{waitUntil:"domcontentloaded"});await page.locator("#guestButton").click();await page.waitForURL(/\/dashboard(?:\?|$)/);
 await measureLogo(page,"#mainServerButton img","#mainServerButton");await measureLogo(page,"#dmHomeButton img","#dmHomeButton");const dmShift=await page.locator("#dmHomeButton").evaluate(el=>{const r=el.getBoundingClientRect();return {margin:getComputedStyle(el).marginTop,width:r.width,height:r.height,railBottom:el.parentElement.getBoundingClientRect().bottom,bottom:r.bottom};});assert.equal(dmShift.margin,"6px");assert.ok(dmShift.width>=44&&dmShift.height>=44&&dmShift.bottom<=dmShift.railBottom+1,JSON.stringify(dmShift));console.log("DM diamond entire button lowered 6px",dmShift);await measureLogo(page,"#logoutButton img","#logoutButton");
 await page.locator("#mainServerButton").click();await measureLogo(page,"#defaultServerOpenButton img","#defaultServerOpenButton");await page.locator("#diamondAssistantButton").click();
 await verifyToolLayout(page);
 for(const viewport of [{width:1024,height:768},{width:820,height:1180},{width:390,height:844},{width:1920,height:1080},{width:2560,height:1440}]){await page.setViewportSize(viewport);await verifyToolLayout(page);}
 await page.setViewportSize({width:1363,height:900});
 await actionTest(page,requests,"#diamondAssistantConversation","#diamondAssistantText","#diamondAssistantConversation");
 await page.keyboard.press("Escape");await page.locator("#diamondAssistantPanel").waitFor({state:"hidden"});
 await page.locator("#dmHomeButton").click();await page.locator("#supportBotOpen").click();
 await actionTest(page,requests,"#supportBotChat","#supportBotInput","#supportBotChat");await context.close();
}finally{await browser.close();}
