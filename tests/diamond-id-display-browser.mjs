import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const files=await Promise.all(["dashboard.html","account-linking.html","style.css","script.js","diamond-id-display.js"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
const [dashboard,account,css,script,moduleSource]=files;
const start=script.indexOf("let ownDiamondIdLabel =");
const end=script.indexOf("onAuthStateChanged(auth, async (user) => {",start);
assert.ok(start>=0&&end>start);
const fixtureScript=moduleSource.replaceAll("export ","")+"\nlet auth={currentUser:null};function closeDmMemberProfile(){document.getElementById(\"dlDmMemberProfile\")?.remove();}\n"+script.slice(start,end)+"\nwindow.setFixtureUser=(user)=>{auth.currentUser=user;refreshOwnDiamondIdDisplay(user);};";
const browser=await chromium.launch();
try {
 for (const width of [320,390,1366,1920]) {
  const page=await browser.newPage({viewport:{width,height:840},isMobile:width<=390,hasTouch:width<=390});
  await page.route("**/*",r=>r.abort());
  const html=dashboard.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link\b[^>]*>/gi,"");
  await page.setContent(html);await page.addStyleTag({content:css});await page.addScriptTag({content:fixtureScript});
  await page.evaluate(()=>{document.querySelector("#profileModal").hidden=false;});
  const own=page.locator("#profileDiamondId");
  assert.ok(await own.isHidden());
  await page.evaluate(()=>window.setFixtureUser({uid:"guest",isAnonymous:true,getIdTokenResult:()=>{throw Error("guest read");}}));assert.ok(await own.isHidden());
  await page.evaluate(()=>window.setFixtureUser({uid:"ordinary",isAnonymous:false,getIdTokenResult:async()=>({claims:{email:"member@example.org"}})}));assert.ok(await own.isHidden());
  await page.evaluate(()=>window.setFixtureUser({uid:"member",isAnonymous:false,getIdTokenResult:async()=>({claims:{diamondId:"A".repeat(32),identityProvider:"diamond",diamondAccountVerified:true}})}));
  await own.waitFor({state:"visible"});assert.equal(await own.textContent(),"A".repeat(32)+"@Diamond.com");
  const fit=await own.evaluate(el=>({box:el.getBoundingClientRect().width,scroll:el.scrollWidth,viewport:innerWidth,right:el.getBoundingClientRect().right}));
  assert.ok(fit.scroll<=Math.ceil(fit.box)+1&&fit.right<=fit.viewport+1,JSON.stringify(fit));
  await page.evaluate(()=>{const card=document.createElement("div");card.id="dlDmMemberProfile";card.innerHTML="<p data-own-diamond-id>old@Diamond.com</p>";document.body.append(card);window.setFixtureUser(null);});assert.ok(await own.isHidden());assert.equal(await page.locator("#dlDmMemberProfile").count(),0);
  await page.close();
 }
 assert.ok(account.includes('id="accountDiamondId"')&&account.includes("readOwnDiamondIdLabel(u,auth)"));
 console.log("Verified actual Lounge profile markup, claim renderer and responsive long ID at 320/390/1366/1920; synthetic guest and ordinary account hidden.");
}finally{await browser.close();}
