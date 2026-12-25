import assert from "node:assert/strict";
import {generateKeyPairSync,createHash,verify} from "node:crypto";
import {onRequest} from "../functions/api/diamond-identity/firebase-token.js";
import worker from "../premium-worker/src/index.js";

const origin = "https://diamond-lounge.pages.dev";
const upstream = "https://diamond-lounge-premium.jeffreygustave1.workers.dev/diamond-identity/firebase-token";
const canonical = "https://diamondbot.pages.dev/api/auth/oauth2/userinfo";
const token = "I".repeat(40), sub="isolated-lounge-fixture";
const {privateKey,publicKey} = generateKeyPairSync("rsa",{modulusLength:2048});
const env = {SITE_URL:origin,FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:"fixture@example.invalid",private_key:privateKey.export({type:"pkcs8",format:"pem"})})};
const accountClaim="https://diamondbot.pages.dev/claims/diamond_account_verified",deviceClaim="https://diamondbot.pages.dev/claims/diamond_device_verified";
let profile={sub,preferred_username:"FixtureMember",[accountClaim]:true,[deviceClaim]:true};
let mode="normal",calls=[];
const saved=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
  calls.push(input instanceof Request ? input.url : String(input));
  if(input instanceof Request && input.url===upstream){
    assert.equal(input.redirect,"manual");
    assert.equal(input.headers.get("Origin"),origin);
    assert.equal(input.headers.get("Cookie"),null);
    assert.equal(input.headers.get("Authorization"),null);
    if(mode==="network") throw new TypeError("Failed to fetch");
    if(mode==="unsafe") return Response.json({accountVerified:false,diamondId:"FixtureMember",customToken:"malformed"});
    return worker.fetch(input,env);
  }
  if(String(input)===canonical){
    assert.equal(init.redirect,"manual");
    return init.headers.Authorization==="Bearer "+token?Response.json(profile):Response.json({error:"invalid_token"},{status:401});
  }
  throw Error("unexpected network");
};
const bindingEnv={DIAMOND_PREMIUM_BRIDGE:{fetch:(...args)=>globalThis.fetch(...args)}};
const run=request=>onRequest({request,env:bindingEnv});
const req=(body={accessToken:token},headers={},url=origin+"/api/diamond-identity/firebase-token")=>new Request(url,{method:"POST",headers:{Origin:origin,"Content-Type":"application/json",Cookie:"fixture=never-forward",...headers},body:JSON.stringify(body)});
try{
 let r=await run(req({accessToken:token,untrusted:"never-forward"}));
 assert.equal(r.status,200);assert.equal(r.headers.get("Cache-Control"),"no-store");
 const out=await r.json();assert.equal(out.accountVerified,true);assert.deepEqual(calls,[upstream,canonical]);
 const [h,p,s]=out.customToken.split(".");const result=JSON.parse(Buffer.from(p,"base64url").toString());assert.equal(result.uid,"d_"+createHash("sha256").update("diamond-id:"+sub).digest("hex").slice(0,40));assert.equal(result.claims.diamondSub,sub);assert.equal(result.claims.diamondAccountVerified,true);assert.equal(verify("RSA-SHA256",Buffer.from(h+"."+p),publicKey,Buffer.from(s,"base64url")),true);
 calls=[];r=await run(req({accessToken:token},{Origin:"https://bad.example"}));assert.equal(r.status,403);assert.deepEqual(calls,[]);
 r=await run(req({accessToken:"bad"}));assert.equal(r.status,400);assert.deepEqual(calls,[]);
 r=await run(req({accessToken:token,x:"x".repeat(1100)}));assert.equal(r.status,400);assert.deepEqual(calls,[]);
 r=await run(req({accessToken:token},{},"https://not-lounge.example/api/diamond-identity/firebase-token"));assert.equal(r.status,403);assert.deepEqual(calls,[]);
 r=await run(new Request(origin+"/api/diamond-identity/firebase-token"));assert.equal(r.status,405);assert.deepEqual(calls,[]);
 r=await run(req({accessToken:"X".repeat(40)}));assert.equal(r.status,401);assert.equal((await r.json()).customToken,undefined);
 profile={sub,preferred_username:"FixtureMember",[accountClaim]:false,[deviceClaim]:false};
 r=await run(req());assert.equal(r.status,200);assert.equal((await r.json()).customToken,undefined);
 mode="unsafe";r=await run(req());assert.equal(r.status,401);assert.equal((await r.json()).customToken,undefined);
 calls=[];r=await onRequest({request:req(),env:{}});assert.equal(r.status,503);assert.deepEqual(calls,[]);
 mode="network";r=await run(req());assert.equal(r.status,503);assert.match((await r.json()).error,/temporarily unavailable/);
 console.log("PASS: same-origin Lounge bridge, actual verified Worker JWT, stable subject/UID, membership denial, payload/Origin bounds, no cookie or auth forwarding, safe outage response.");
}finally{globalThis.fetch=saved}
