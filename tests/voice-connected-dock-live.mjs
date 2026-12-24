import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
// Run exact existing microphone handler with synthetic media tracks only.
const voice=readFileSync("voice.js","utf8"),muteSource=voice.slice(voice.indexOf("function toggleMute()"),voice.indexOf("function toggleDeafen()"));
const make=new Function(muteSource+'\nlet muted=false, mic={enabled:true}, screen={enabled:true}, localStream={getAudioTracks:()=>[mic]}, muteButton={}, selectedChannel="fixture";const setButtonLabel=()=>{},setPressed=()=>{},setStatus=()=>{},refreshPresenceFlags=async()=>{};return{toggleMute,mic,screen,disconnect:()=>localStream=null};');
const audio=make();audio.toggleMute();assert.equal(audio.mic.enabled,false);assert.equal(audio.screen.enabled,true);audio.toggleMute();assert.equal(audio.mic.enabled,true);audio.disconnect();audio.toggleMute();assert.equal(audio.mic.enabled,true);
const origin="https://diamond-lounge.pages.dev";
let html,script;
for(let attempt=0;attempt<30;attempt++){
 try{[html,script]=await Promise.all([origin+"/dashboard?mute="+Date.now(),origin+"/script.js?v=354"].map(u=>fetch(u,{cache:"no-store"}).then(r=>r.text())));if(html.includes("script.js?v=354")&&html.includes("voice-dock-fix.css?v=34")&&script.includes("dl-settings-activities-launch"))break;}catch{}
 if(attempt===29)throw Error("Live release not available");await new Promise(r=>setTimeout(r,4000));
}
const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
const css=await Promise.all([...markup.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>new URL(m[1],origin+"/")).filter(u=>u.origin===origin||u.origin==="https://diamondchat.pages.dev").map(u=>fetch(u).then(r=>r.text())));
const placement=script.slice(script.indexOf("function placeProfileCardInVisibleSidebar("),script.indexOf("function returnToActiveVoiceChat("));
const update=script.slice(script.indexOf("function updateCreatedServerVoiceUI("),script.indexOf('window.addEventListener("diamond-voice-state"'));
const dialog=script.slice(script.indexOf("function serverFeatureDialog("),script.indexOf("async function serverInviteDialog("));
const settings=script.slice(script.indexOf("function openCreatedServerVoiceSettings("),script.indexOf("function closePrimaryVoiceCallView("));
const clickStart=script.indexOf('const mainVoiceConnectionPanel = document.getElementById("mainVoiceConnectionPanel");');
const click=script.slice(clickStart,script.indexOf("function makeCreatedServerVoiceButton",clickStart));
const delegateStart=script.indexOf('document.addEventListener("click", event => {\n    const button = event.target.closest("[data-voice-action]");');
const delegate=script.slice(delegateStart,script.indexOf("\n});",delegateStart)+4);
const browser=await chromium.launch();
try {
 for(const [width,height] of [[320,740],[390,844],[820,1180],[1366,768],[1920,1080]]){
  const mobile=width<=900;const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  await page.route("**/*",route=>route.request().url()===origin+"/mute-fixture"?route.fulfill({contentType:"text/html",body:markup}):route.abort());
  await page.goto(origin+"/mute-fixture");for(const source of css)await page.addStyleTag({content:source});
  await page.evaluate(({update,dialog,settings,click,delegate,mobile,placement})=>{new Function(`
   let activeCreatedServerId=null,activeCreatedServerVoiceChannel=null,primaryVoiceChannelName="Dance",serverViewName=null;
   if(${mobile})document.querySelector(".dashboard").classList.add("mobile-nav-open");
   window.calls=[];window.voiceState={connected:true,muted:false,serverName:"VIP-LOUNGE",selectedChannel:"Dance",outputVolume:.5};
   window.diamondVoiceControls={getState:()=>voiceState,toggleMute:()=>{voiceState.muted=!voiceState.muted;calls.push("mute");updateCreatedServerVoiceUI(voiceState)},getAudioDevices:async()=>{calls.push("list");return{inputs:[{deviceId:"mic1",label:"Microphone 1"},{deviceId:"mic2",label:"Microphone 2"}],outputs:[{deviceId:"out",label:"Headphones"}],supportsOutputSelection:true,supportsOutputPermissionPicker:true}},selectMicrophoneDevice:id=>calls.push("mic:"+id),selectSpeakerDevice:id=>calls.push("speaker:"+id),requestSpeakerDeviceAccess:async()=>{calls.push("permission");return true;},setOutputVolume:value=>calls.push("volume:"+value),toggleScreen:()=>calls.push("screen"),toggleCamera:()=>calls.push("camera"),toggleDeafen:()=>calls.push("deafen"),toggleRaiseHand:()=>calls.push("hand"),showSpeakerOutputHelp:()=>calls.push("help")};
   window.addEventListener("diamond-open-social-apps",()=>calls.push("social"));
   `+placement+update+dialog+settings+click+delegate+`
   window.fixtureUpdate=updateCreatedServerVoiceUI;window.fixtureSettings=openCreatedServerVoiceSettings;
   placeProfileCardInVisibleSidebar();updateCreatedServerVoiceUI(voiceState);
  `)();},{update,dialog,settings,click,delegate,mobile,placement});
  const panel=page.locator("#mainVoiceConnectionPanel");await panel.waitFor({state:"visible"});
  const row=panel.locator(".created-server-voice-quick-actions");
  const mute=row.getByRole("button",{name:"Mute microphone",exact:true});
  assert.equal(await row.getByRole("button").count(),5);
  const geometry=await row.evaluate(el=>{const r=el.getBoundingClientRect(),buttons=[...el.querySelectorAll("button")].map(b=>b.getBoundingClientRect());return {rowWidth:r.width,widths:buttons.map(b=>b.width),fits:buttons.every(b=>b.x>=r.x-.5&&b.right<=r.right+.5&&b.width>=32),rightGap:r.right-buttons.at(-1).right};});
  assert.ok(geometry.fits&&geometry.rightGap<3&&geometry.rowWidth>=200&&Math.max(...geometry.widths)-Math.min(...geometry.widths)<2,JSON.stringify(geometry));
  if(mobile)await mute.tap();else await mute.click();
  assert.equal(await row.getByRole("button",{name:"Unmute microphone",exact:true}).getAttribute("aria-pressed"),"true");
  assert.equal(await row.locator(".dl-mic-muted-slash").evaluate(e=>getComputedStyle(e).display),"block");
  await row.getByRole("button",{name:"Unmute microphone",exact:true}).press("Enter");
  assert.equal(await mute.getAttribute("aria-pressed"),"false");
  await row.getByRole("button",{name:"Settings",exact:true}).click();
  const settingsDialog=page.locator("#serverFeatureDialog");
  await settingsDialog.getByRole("button",{name:"Refresh devices"}).waitFor();
  await page.locator("#dlVoiceMicrophoneDevice").selectOption("mic2");
  await page.locator("#dlVoiceSpeakerDevice").selectOption("out");
  await settingsDialog.getByRole("button",{name:"Allow speaker device access"}).click();
  await settingsDialog.getByRole("button",{name:"Refresh devices"}).click();
  await settingsDialog.locator("input[type=range]").evaluate(el=>{el.value="25";el.dispatchEvent(new Event("input"));});
  const bounds=await settingsDialog.locator(".created-server-feature-modal").evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,scroll:getComputedStyle(el).overflowY};});
  assert.ok(bounds.width<=width&&bounds.height<=height&&bounds.scroll==="auto",JSON.stringify(bounds));
  await settingsDialog.getByRole("button",{name:/Social Apps/}).click();await settingsDialog.waitFor({state:"detached"});
  await row.getByRole("button",{name:"Settings",exact:true}).click();await settingsDialog.getByRole("button",{name:/Voice Activities/}).click();
  assert.equal(await settingsDialog.getAttribute("data-dialog-type"),"voice-activities");
  await settingsDialog.getByRole("button",{name:/Microphone Mute or unmute/}).click();await settingsDialog.waitFor({state:"detached"});
  const calls=await page.evaluate(()=>calls);
  for(const action of ["mute","mic:mic2","speaker:out","permission","volume:0.25","social"])assert.ok(calls.includes(action),JSON.stringify(calls));
  await page.evaluate(()=>{voiceState.connected=false;fixtureUpdate(voiceState)});assert.ok(await panel.isHidden());assert.ok(await row.locator('[data-voice-action="mute"]').isDisabled());
  console.log("Verified connected dock, mute toggle, settings and activities",width,JSON.stringify(geometry),JSON.stringify(calls));
  await page.close();
 }
} finally {await browser.close();}
