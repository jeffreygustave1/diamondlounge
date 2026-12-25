import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||"playwright");
const root=new URL("../../",import.meta.url);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
const scenarios=[
 {name:"fresh Google goes straight to DIAMOND",provider:"google.com",server:"google",needs:false},
 {name:"stale browser says password, verified server says Google",provider:"password",server:"google",needs:true},
 {name:"genuine password-only account",provider:"password",server:"password",needs:true},
 {name:"founder original Google required, no password",provider:"password",server:"original-google-required",needs:true},
 {name:"wrong Google account denied",provider:"password",server:"google",needs:true,wrong:true}
];
try{
 for(const scene of scenarios){
  const page=await browser.newPage({viewport:scene.wrong?{width:1366,height:768}:{width:390,height:844}});const actions=[];
  await page.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:
    'export function onAuthStateChanged(auth,fn){window.fixtureAuthState=fn;fn(auth.currentUser)};export const GoogleAuthProvider=class{setCustomParameters(){}},linkWithPopup=()=>{},EmailAuthProvider={credential:(email,password)=>({email,password})},linkWithCredential=()=>{},RecaptchaVerifier=class{},linkWithPhoneNumber=()=>{},unlink=()=>{},reauthenticateWithPopup=async(user)=>{window.fixtureGoogleProof=(window.fixtureGoogleProof||0)+1;'+(scene.wrong?'throw Object.assign(Error("wrong"),{code:"auth/user-mismatch"});':'window.fixtureAuthState?.(user);')+'},reauthenticateWithCredential=async(user,credential)=>{if(credential.password!=="synthetic-test-only-password")throw Error("bad fixture");window.fixturePasswordProof=(window.fixturePasswordProof||0)+1;window.fixtureAuthState?.(user);};'});
   if(url.hostname==="diamondcloud.pages.dev")return route.fulfill({contentType:"text/html",body:"<h1>Continue with DIAMOND fixture</h1>"});
   if(url.hostname!=="diamond-lounge.pages.dev")return route.fulfill({body:"",contentType:"text/javascript"});
   if(url.pathname.startsWith("/api/diamond-identity/secure/")){
    const action=url.pathname.split("/").at(-1);actions.push(action);
    if(action==="readiness")return route.fulfill({json:{enabled:true,checkEnabled:true,linkEnabled:false,loginDefault:false}});
    assert.equal(route.request().headers().authorization,"Bearer signed-owner-fixture");
    if(action==="status")return route.fulfill({json:{enabled:true,linked:false,needsReauth:scene.needs,reauthMethod:scene.server}});
    if(action==="link-check-start")return route.fulfill({json:{authorizationUrl:"https://diamondcloud.pages.dev/identity/authorize?client_id=fixture"}});
    throw Error("Unexpected secure action "+action);
   }
   if(url.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:"const user={uid:'fixture-original-uid',isAnonymous:false,email:'fixture@example.invalid',providerData:[{providerId:"+JSON.stringify(scene.provider)+"}],reload:async()=>{},getIdToken:async()=> 'signed-owner-fixture',getIdTokenResult:async()=>({claims:{}})};export const auth={currentUser:user};"});
   try{return route.fulfill({body:await readFile(new URL(url.pathname.slice(1),root)),contentType:url.pathname.endsWith(".css")?"text/css":url.pathname.endsWith(".js")?"text/javascript":url.pathname.endsWith(".gif")?"image/gif":"text/html"});}catch{return route.fulfill({status:404,body:""});}
  });
  await page.goto("https://diamond-lounge.pages.dev/account-linking.html");
  await page.waitForFunction(()=>!document.getElementById("linkDiamond").disabled);
  assert.equal(await page.locator("#linkDiamond").innerText(),"Continue with DIAMOND");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator("#linkDiamond").click();
  if(!scene.needs){
   await page.getByText("Continue with DIAMOND fixture",{exact:true}).waitFor();
   assert.equal(actions.filter(a=>a==="link-check-start").length,1);
  }else{
   await page.getByText("Confirm your Lounge account",{exact:true}).waitFor();
   assert.ok(!actions.includes("link-check-start"));
   if(scene.server==="google"){
    assert.equal(await page.locator("#diamondReauthForm").isVisible(),false);
    const google=page.locator("#diamondReauthGoogle");assert.equal(await google.isVisible(),true);
    await google.click();
    if(scene.wrong){
     await page.getByText("That is not the Google account connected to this Lounge account.",{exact:false}).waitFor();assert.equal(await page.locator("#diamondReauthForm").isVisible(),false);assert.ok(!actions.includes("link-check-start"));
    }else{await page.getByText("Continue with DIAMOND fixture",{exact:true}).waitFor();assert.equal(actions.filter(a=>a==="link-check-start").length,1);}
   }else if(scene.server==="password"){
    assert.equal(await page.locator("#diamondReauthGoogle").isVisible(),false);
    await page.getByText("This Lounge account uses an email and password.",{exact:false}).waitFor();
    await page.locator("#diamondReauthPassword").fill("synthetic-test-only-password");await page.locator("#diamondReauthForm button").click();
    await page.getByText("Continue with DIAMOND fixture",{exact:true}).waitFor();assert.equal(actions.filter(a=>a==="link-check-start").length,1);
   }else{
    assert.equal(await page.locator("#diamondReauthForm").isVisible(),false);assert.equal(await page.locator("#diamondReauthGoogle").isVisible(),false);
    await page.getByText("Return to the original Google sign-in",{exact:false}).waitFor();
    assert.ok(!actions.includes("link-check-start"));
   }
  }
  assert.ok(!actions.some(a=>["link-start","link-complete","login-start","login-complete","link-confirm"].includes(a)));
  console.log("PASS "+scene.name+"; original UID, verified method, no duplicate or bind");
  await page.close();
 }
 for(const [error,copy] of [
  ["diamond_code_exchange_failed","Your Lounge account was verified, but DIAMOND Cloud could not finish the approval exchange."],
  ["link_challenge_expired","This Lounge verification request expired."],
  ["invalid_or_replayed_challenge","This verification request no longer matches this Lounge session or was already used."],
  ["invalid_callback","DIAMOND returned an incomplete sign-in response."]
 ]){
  const page=await browser.newPage({viewport:{width:390,height:844}});const calls=[];
  await page.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:"export function onAuthStateChanged(auth,fn){fn(auth.currentUser)};export const GoogleAuthProvider=class{},linkWithPopup=()=>{},EmailAuthProvider=class{},linkWithCredential=()=>{},RecaptchaVerifier=class{},linkWithPhoneNumber=()=>{},unlink=()=>{},reauthenticateWithPopup=()=>{},reauthenticateWithCredential=()=>{};"});
   if(url.hostname!=="diamond-lounge.pages.dev")return route.fulfill({body:"",contentType:"text/javascript"});
   if(url.pathname.startsWith("/api/diamond-identity/secure/")){
    const action=url.pathname.split("/").at(-1);calls.push(action);
    if(action==="readiness")return route.fulfill({json:{enabled:true,checkEnabled:true,linkEnabled:false,loginDefault:false}});
    assert.equal(route.request().headers().authorization,"Bearer signed-owner-fixture");assert.equal(action,"link-check-complete");
    return route.fulfill({status:401,json:{error}});
   }
   if(url.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:"const user={uid:'fixture-original-uid',isAnonymous:false,email:'fixture@example.invalid',providerData:[{providerId:'google.com'}],reload:async()=>{},getIdToken:async()=> 'signed-owner-fixture',getIdTokenResult:async()=>({claims:{}})};export const auth={currentUser:user};"});
   try{return route.fulfill({body:await readFile(new URL(url.pathname.slice(1),root)),contentType:url.pathname.endsWith(".css")?"text/css":url.pathname.endsWith(".js")?"text/javascript":url.pathname.endsWith(".gif")?"image/gif":"text/html"});}catch{return route.fulfill({status:404,body:""});}
  });
  await page.goto("https://diamond-lounge.pages.dev/account-linking.html?diamond_link_callback=1&code=synthetic&state="+"a".repeat(64));
  await page.getByText(copy,{exact:false}).waitFor();
  assert.equal(await page.locator("#diamondReauthCard").isVisible(),false);assert.equal(await page.locator("#linkDiamond").isDisabled(),false);assert.equal(new URL(page.url()).searchParams.has("code"),false);assert.deepEqual(calls,["readiness","link-check-complete"]);
  console.log("PASS distinct "+error+" message; no password or replay");
  await page.close();
 }
}finally{await browser.close();}
