import {chromium} from "playwright";
import assert from "node:assert/strict";
const origin="https://diamond-lounge.pages.dev";
const canonical="https://diamondchat.pages.dev/diamond-appearance.js?v=20261224.1";
let dashboard,index,login,theme,helper,controls;
for(let i=0;i<30;i++){
 try{[dashboard,index,login,theme,helper,controls]=await Promise.all([origin+"/dashboard?appearance="+Date.now(),origin+"/?appearance="+Date.now(),origin+"/login.html?appearance="+Date.now(),origin+"/lounge-appearance.css?v=1",canonical,origin+"/lounge-appearance-controls.js?v=1"].map(async u=>{const r=await fetch(u,{cache:"no-store"});if(!r.ok)throw Error("Waiting for deploy");return r.text()}));if(dashboard.includes("diamond-lounge-theme")&&index.includes("data-lounge-appearance")&&theme.includes("lounge-white-ink")&&helper.includes("DiamondAppearance"))break;}catch{}
 if(i===29)throw Error("Live appearance release unavailable");await new Promise(r=>setTimeout(r,4000));
}
const browser=await chromium.launch();
try{
 for(const [width,height] of [[390,844],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height},colorScheme:"light"});
  const sources={dashboard,index,login};
  const markup=Object.fromEntries(Object.entries(sources).map(([key,value])=>[key,value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"")]));
  const css=Object.fromEntries(await Promise.all(Object.entries(markup).map(async ([key,value])=>[key,await Promise.all([...value.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)].map(m=>new URL(m[1],origin+"/")).filter(u=>u.origin===origin||u.origin==="https://diamondchat.pages.dev").map(u=>fetch(u).then(r=>r.text()))) ])));
  await page.route("**/*",route=>{const url=route.request().url();const key=Object.keys(markup).find(k=>url===origin+"/theme-"+k);return key?route.fulfill({contentType:"text/html",body:markup[key]}):route.abort()});
  async function load(key){await page.goto(origin+"/theme-"+key);for(const source of css[key])await page.addStyleTag({content:source});await page.evaluate(source=>{const s=document.createElement("script");s.dataset.diamondAppearanceKey="diamond-lounge-theme";s.textContent=source;document.head.append(s);},helper);await page.addScriptTag({content:controls});}
  await load("dashboard");assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),"dark");
  await page.locator("#profileModal").evaluate(el=>el.hidden=false);const select=page.locator("#profileModal [data-lounge-appearance]");
  assert.equal(await select.inputValue(),"dark");await select.selectOption("light");assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),"light");
  const panel=await page.locator("#profileModal .server-modal").evaluate(el=>({background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color}));
  assert.match(panel.background,/255, 253, 249/);assert.match(panel.color,/36, 30, 22/);
  await load("index");assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),"light");assert.equal(await page.locator("[data-lounge-appearance]").inputValue(),"light");
  await page.locator("[data-lounge-appearance]").selectOption("auto");assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),"light");
  await page.emulateMedia({colorScheme:"dark"});await page.waitForFunction(()=>document.documentElement.dataset.theme==="dark");
  await page.emulateMedia({colorScheme:"light"});await page.waitForFunction(()=>document.documentElement.dataset.theme==="light");
  await load("login");assert.equal(await page.evaluate(()=>document.documentElement.dataset.appearance),"auto");assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),"light");
  await load("dashboard");await page.locator("#profileModal").evaluate(el=>el.hidden=false);await page.locator("#profileModal [data-lounge-appearance]").selectOption("dark");assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),"dark");
  console.log("Appearance verified default Dark, explicit White persists, Automatic follows OS, Dark selection",width,panel);await page.close();
 }
}finally{await browser.close();}
