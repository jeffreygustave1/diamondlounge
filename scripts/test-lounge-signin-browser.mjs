import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {generateKeyPairSync,sign,createHash} from "node:crypto";
import {chromium} from "playwright";
import {onRequest} from "../functions/api/diamond-identity/firebase-token.js";
import worker from "../premium-worker/src/index.js";

const origin="https://diamond-lounge.pages.dev", issuer="https://diamondbot.pages.dev/api/auth", proxy=origin+"/api/diamond-identity/firebase-token", bridge="https://diamond-lounge-premium.jeffreygustave1.workers.dev/diamond-identity/firebase-token", cloud="https://diamondcloud.pages.dev";
const privateBridge="https://diamond-lounge-premium.jeffreygustave1.workers.dev/diamond-identity/firebase-token";
const client="2zX1FarFbtg1dn5mgru4acm0cFGOSXvn", redirect=origin+"/login.html?diamond_auth_callback=1", token="I".repeat(40), subject="synthetic-lounge-member", state="synthetic-state", nonce="synthetic-nonce";
const accountClaim=issuer.replace("/api/auth","")+"/claims/diamond_account_verified",deviceClaim=issuer.replace("/api/auth","")+"/claims/diamond_device_verified";
const {privateKey,publicKey}=generateKeyPairSync("ed25519");
const firebaseKeys=generateKeyPairSync("rsa",{modulusLength:2048});
const env={SITE_URL:origin,FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:"fixture@example.invalid",private_key:firebaseKeys.privateKey.export({type:"pkcs8",format:"pem"})})};
const claims={iss:issuer,aud:client,sub:subject,nonce,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+1800,[accountClaim]:true,[deviceClaim]:true,preferred_username:"FixtureMember"};
const profile={sub:subject,preferred_username:"FixtureMember",name:"Fixture Member",[accountClaim]:true,[deviceClaim]:true};
const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const unsigned=enc({alg:"EdDSA",kid:"synthetic-key"})+"."+enc(claims);
const idToken=unsigned+"."+sign(null,Buffer.from(unsigned),privateKey).toString("base64url");
const jwk={...publicKey.export({format:"jwk"}),kid:"synthetic-key",alg:"EdDSA"};
const current=readFileSync(new URL("../login.html",import.meta.url),"utf8");
const sdk=readFileSync(process.env.DIAMOND_CLOUD_SDK_FIXTURE,"utf8");
const firebaseUid="d_"+createHash("sha256").update("diamond-id:"+subject).digest("hex").slice(0,40);
const originalFetch=globalThis.fetch;
let serverCalls=[];
globalThis.fetch=async(input,init)=>{
 const url=input instanceof Request ? input.url : String(input);serverCalls.push(url);
 if(url===privateBridge) return worker.fetch(input,env);
 if(url===issuer+"/oauth2/userinfo") return new Headers(init.headers).get("Authorization")==="Bearer "+token?Response.json(profile):Response.json({error:"invalid_token"},{status:401});
 throw Error("unexpected fixture server call "+url);
};
const mockAuth=`
 export async function signInWithCustomToken(auth,t){
  const claim = JSON.parse(atob(t.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
  if(claim.uid!==${JSON.stringify(firebaseUid)} || claim.claims.diamondSub!==${JSON.stringify(subject)}||claim.claims.diamondAccountVerified!==true)throw Error("bad token");
  sessionStorage.setItem("fixture-firebase-uid",claim.uid);
  return {user:{uid:claim.uid,getIdTokenResult:async()=>({claims:claim.claims})}};
 }
 export async function updateProfile(){}; export async function signInWithEmailAndPassword(){};export async function sendPasswordResetEmail(){};export class GoogleAuthProvider{};export async function signInWithPopup(){};export class RecaptchaVerifier{};export async function signInWithPhoneNumber(){};export async function signInAnonymously(){};
`;
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
try{
 for(const modern of [false,true]){
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  let directAttempts=0,proxyAttempts=0;
  const html=modern?current:current.replace('data-firebase-bridge-url="/api/diamond-identity/firebase-token"','data-firebase-bridge-url="'+bridge+'"');
  await page.addInitScript(pending=>{if(location.search.includes("diamond_auth_callback"))sessionStorage.setItem("diamond.identity.pending.v1",JSON.stringify(pending));},{state,nonce,verifier:"v".repeat(43),redirectUri:redirect,returnUrl:origin+"/login",createdAt:Date.now()});
  await context.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url()),url=u.origin+u.pathname;
   const json=(value,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,OPTIONS"},body:JSON.stringify(value)});
   if(url===bridge){directAttempts++;return route.abort("failed")}
   if(url===proxy){
    proxyAttempts++;
    const response=await onRequest({request:new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postDataBuffer()}),env:{DIAMOND_PREMIUM_BRIDGE:{fetch:(...args)=>globalThis.fetch(...args)}}});
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
   }
   if(url===cloud+"/diamond-identity.js")return route.fulfill({status:200,contentType:"application/javascript",body:sdk});
   if(u.origin===cloud&&req.method()==="OPTIONS")return json({},204);
   if(url===cloud+"/identity/token")return json({access_token:token,id_token:idToken,expires_in:1800});
   if(url===cloud+"/identity/metadata")return json({issuer});
   if(url===cloud+"/identity/keys")return json({keys:[jwk]});
   if(url===cloud+"/identity/userinfo")return json(profile);
   if(u.origin===origin&&(u.pathname==="/login"||u.pathname==="/login.html"))return route.fulfill({status:200,contentType:"text/html",body:html});
   if(u.origin===origin&&u.pathname.startsWith("/dashboard"))return route.fulfill({status:200,contentType:"text/html",body:"<h1>Fixture signed in</h1>"});
   if(url===origin+"/firebase.js")return route.fulfill({status:200,contentType:"application/javascript",body:"export const auth={};export const db={};"});
   if(u.origin==="https://www.gstatic.com"&&u.pathname.endsWith("firebase-auth.js"))return route.fulfill({status:200,contentType:"application/javascript",body:mockAuth});
   if(u.origin==="https://www.gstatic.com"&&u.pathname.endsWith("firebase-firestore.js"))return route.fulfill({status:200,contentType:"application/javascript",body:"export function doc(){return {}};export async function getDoc(){return {exists:()=>true}};export async function setDoc(){};export function serverTimestamp(){return null}"});
   if(req.resourceType()==="script")return route.fulfill({status:200,contentType:"application/javascript",body:""});
   return route.fulfill({status:200,body:""});
  });
  await page.goto(origin+"/login?diamond_auth_callback=1&code=synthetic-code&state="+state);
  if(modern){
    await page.waitForURL("**/dashboard.html",{timeout:10000});
    assert.equal(await page.evaluate(()=>sessionStorage.getItem("fixture-firebase-uid")),firebaseUid);
    assert.equal(directAttempts,0);assert.equal(proxyAttempts,1);
  }else{
    await page.waitForFunction(()=>document.querySelector("#diamondIdStatus")?.textContent?.includes("Failed to fetch"),{},{timeout:10000});
    assert.ok(directAttempts>0);assert.equal(proxyAttempts,0);
  }
  await context.close();
 }
 assert.deepEqual(serverCalls,[privateBridge,issuer+"/oauth2/userinfo"]);
 console.log("PASS: actual Lounge page + actual Cloud SDK, simulated blocked workers.dev direct transport reproduces Failed to fetch; same-origin repair completes signed synthetic OAuth and actual Firebase custom-token exchange handler, preserves exact UID.");
}finally{await browser.close();globalThis.fetch=originalFetch}
