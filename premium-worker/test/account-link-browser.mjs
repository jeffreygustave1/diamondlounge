import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||"playwright");
const root=new URL("../../",import.meta.url);
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
try {
 for(const viewport of [{width:1366,height:768},{width:390,height:844}])for(const linked of [false,true]){
  const page=await browser.newPage({viewport});
  await page.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:"export function onAuthStateChanged(auth,fn){fn(auth.currentUser)};export const GoogleAuthProvider=class{},linkWithPopup=()=>{},EmailAuthProvider=class{},linkWithCredential=()=>{},RecaptchaVerifier=class{},linkWithPhoneNumber=()=>{},unlink=()=>{},reauthenticateWithPopup=()=>{},reauthenticateWithCredential=()=>{};"});
   if(url.hostname!=="diamond-lounge.pages.dev")return route.fulfill({body:"",contentType:"text/javascript"});
   if(url.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:`const user={uid:"existing",isAnonymous:false,email:"fixture@example.invalid",providerData:[{providerId:"google.com"}],reload:async()=>{},getIdTokenResult:async()=>({claims:${JSON.stringify(linked?{identityProvider:"diamond",diamondAccountVerified:true,diamondId:"fixture"}:{})}})};export const auth={currentUser:user};`});
   const file=new URL(url.pathname.slice(1),root);
   try{return route.fulfill({body:await readFile(file),contentType:url.pathname.endsWith(".css")?"text/css":url.pathname.endsWith(".js")?"text/javascript":"text/html"});}catch{return route.fulfill({status:404,body:""});}
  });
  await page.goto("https://diamond-lounge.pages.dev/account-linking.html");
  await page.getByText(linked?"This Lounge account is signed in with fixture@Diamond.com.":"Connecting an existing Lounge account to DIAMOND ID is not enabled yet.",{exact:false}).waitFor();
  assert.equal(await page.locator("#linkDiamond").isDisabled(),true);
  assert.equal((await page.locator("#providerList").textContent()).includes("DIAMOND ID"),linked);
  const result=await page.evaluate(()=>({width:document.documentElement.scrollWidth,view:innerWidth,border:getComputedStyle(document.querySelector(".method")).borderColor,button:getComputedStyle(document.querySelector(".dl-linked-methods-action")).backgroundColor}));
  assert.ok(result.width<=result.view+1,JSON.stringify(result));
  assert.match(result.border,/217, 190, 141/);
  assert.match(result.button,/217, 190, 141/);
  console.log("PASS account settings",viewport.width,linked?"linked":"unlinked",JSON.stringify(result));
  await page.close();
 }
}finally{await browser.close()}
