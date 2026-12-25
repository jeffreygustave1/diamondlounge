import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||"playwright");
const root=new URL("../../",import.meta.url);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
try{
 for(const [entry,stale] of [["https://diamond-lounge.pages.dev/account-linking.html",false],["https://diamond-lounge.pages.dev/account-linking.html?diamond_link_pilot=1",false],["https://diamond-lounge.pages.dev/account-linking.html",true]]){
 const page=await browser.newPage({viewport:{width:390,height:844}});let bind=false,callbackAttempts=0;const actions=[];
 await page.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==="www.gstatic.com"&&u.pathname.endsWith("firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:"export function onAuthStateChanged(auth,fn){window.fixtureAuthState=fn;window.fixtureUser=auth.currentUser;fn(auth.currentUser)};export const GoogleAuthProvider=class{setCustomParameters(){}},linkWithPopup=()=>{},EmailAuthProvider=class{},linkWithCredential=()=>{},RecaptchaVerifier=class{},linkWithPhoneNumber=()=>{},unlink=()=>{},reauthenticateWithPopup=()=>{},reauthenticateWithCredential=()=>{};"});
  if(u.hostname==="diamondcloud.pages.dev")return route.fulfill({contentType:"text/html",body:'<script>location.href="https://diamond-lounge.pages.dev/account-linking.html?diamond_link_callback=1&code=code&state='+"s".repeat(64)+'";</script>'});
  if(u.hostname!=="diamond-lounge.pages.dev")return route.fulfill({body:"",contentType:"text/javascript"});
  if(u.pathname.startsWith("/api/diamond-identity/secure/")){
   const action=u.pathname.split("/").at(-1);actions.push(action);
   if(action==="readiness")return route.fulfill({json:{enabled:true,checkEnabled:true,linkEnabled:bind,loginDefault:bind}});
   assert.equal(route.request().headers().authorization,"Bearer signed-google-fixture");
   if(action==="status")return route.fulfill({json:{enabled:true,linked:false,needsReauth:false,reauthMethod:"google"}});
   if(action==="link-check-start")return route.fulfill({json:{authorizationUrl:"https://diamondcloud.pages.dev/identity/authorize?client_id=fixture"}});
   if(action==="link-check-complete"){callbackAttempts++;assert.equal(route.request().postDataJSON().code,"code");if(stale&&callbackAttempts===1)return route.fulfill({status:401,json:{error:"fresh_firebase_reauthentication_required"}});return route.fulfill({json:{verified:true,eligible:true,alreadyLinked:false,diamondId:"fixture",approval:"a".repeat(64)}});}
   if(action==="link-confirm"){assert.equal(bind,true);assert.equal(route.request().postDataJSON().approval,"a".repeat(64));return route.fulfill({json:{linked:true,diamondId:"fixture"}});}
   throw Error("Unexpected secure action "+action);
  }
  if(u.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:"const user={uid:'existing-google',isAnonymous:false,email:'fixture@example.invalid',providerData:[{providerId:'google.com'}],reload:async()=>{},getIdToken:async()=> 'signed-google-fixture',getIdTokenResult:async()=>({claims:{}})};export const auth={currentUser:user};"});
  try{return route.fulfill({body:await readFile(new URL(u.pathname.slice(1),root)),contentType:u.pathname.endsWith(".css")?"text/css":u.pathname.endsWith(".js")?"text/javascript":"text/html"});}catch{return route.fulfill({status:404,body:""});}
 });
 await page.goto(entry);
 await page.getByText("Connect your DIAMOND ID without changing your Lounge account or messages.",{exact:false}).waitFor();
 await page.locator("#linkDiamond").click();
 if(stale){await page.getByText("DIAMOND ID approved. Confirm your existing Lounge sign-in to finish this request.").waitFor();assert.equal(new URL(page.url()).searchParams.has("code"),false);assert.equal(await page.evaluate(()=>sessionStorage.length),0);await page.locator("#diamondReauthGoogle").click();}
 await page.getByText("Both accounts verified. No new Lounge account created.",{exact:false}).waitFor();
 assert.equal(await page.locator("#linkDiamond").isDisabled(),true);
 await page.evaluate(()=>window.fixtureAuthState(window.fixtureUser));
 await page.getByText("Both accounts verified. No new Lounge account created.",{exact:false}).waitFor();
 assert.equal(await page.locator("#linkDiamond").isDisabled(),true);
 assert.ok(!actions.includes("link-confirm"));
 bind=true;
 await page.waitForFunction(()=>!document.querySelector("#linkDiamond").disabled,{},{timeout:20000});
 await page.locator("#linkDiamond").click();
 await page.getByText("DIAMOND ID connected to this Lounge account: fixture@Diamond.com").waitFor();
 assert.equal(actions.filter(a=>a==="link-check-start").length,1);assert.equal(actions.filter(a=>a==="link-check-complete").length,stale?2:1);assert.equal(actions.filter(a=>a==="link-confirm").length,1);
 assert.ok(!actions.some(a=>["login-start","login-complete","link-start","link-complete"].includes(a)));
 console.log("PASS existing Google settings check-only "+entry+(stale?" with fresh Google callback retry":"")+" → one signed Cloud callback → explicit later Confirm link; no second OAuth or new account route");
 await page.close();
 }
 const signedOut=await browser.newPage({viewport:{width:390,height:844}});let apiCalls=0;
 await signedOut.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==="www.gstatic.com"&&u.pathname.endsWith("firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:"export function onAuthStateChanged(auth,fn){fn(null)};export const GoogleAuthProvider=class{},linkWithPopup=()=>{},EmailAuthProvider=class{},linkWithCredential=()=>{},RecaptchaVerifier=class{},linkWithPhoneNumber=()=>{},unlink=()=>{},reauthenticateWithPopup=()=>{},reauthenticateWithCredential=()=>{};"});
  if(u.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:"export const auth={currentUser:null};"});
  if(u.pathname.startsWith("/api/")){apiCalls++;throw Error("unexpected account request from signed-out callback");}
  try{return route.fulfill({body:await readFile(new URL(u.pathname.slice(1),root)),contentType:u.pathname.endsWith(".css")?"text/css":u.pathname.endsWith(".js")?"text/javascript":"text/html"});}catch{return route.fulfill({status:404,body:""});}
 });
 await signedOut.goto("https://diamond-lounge.pages.dev/account-linking.html?diamond_link_callback=1&code=synthetic&state="+ "a".repeat(64));
 await signedOut.getByText("This browser does not have your existing Lounge session.",{exact:false}).waitFor();
 assert.equal(new URL(signedOut.url()).pathname,"/account-linking.html");assert.equal(new URL(signedOut.url()).searchParams.has("code"),false);assert.equal(apiCalls,0);assert.equal(await signedOut.locator("#linkDiamond").isDisabled(),true);
 console.log("PASS signed-out callback explains original Google session and never redirects or creates an account");
 await signedOut.close();
}finally{await browser.close();}
