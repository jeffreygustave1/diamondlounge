import test from "node:test";
import assert from "node:assert/strict";
import {LOUNGE_OWNER_UID} from "../src/diamond-link-owner.mjs";
import {secureLinkHandler} from "../src/diamond-link-bff.mjs";
import {cloudCodeVerifier,firebaseOwnerVerifier,CLOUD_URL,CLOUD_ISSUER} from "../src/diamond-link-verifiers.mjs";
const site="https://diamond-lounge.pages.dev",clock=1700000000000,now=()=>clock;
const firebase=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
const diamond=await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]);
const googleJwk={...await crypto.subtle.exportKey("jwk",firebase.publicKey),kid:"google",alg:"RS256"};
const diamondJwk={...await crypto.subtle.exportKey("jwk",diamond.publicKey),kid:"diamond",alg:"EdDSA"};
async function jwt(key,alg,kid,claims){const enc=x=>Buffer.from(JSON.stringify(x)).toString("base64url");const input=enc({alg,kid})+"."+enc(claims);const sig=await crypto.subtle.sign(alg==="RS256"?"RSASSA-PKCS1-v1_5":"Ed25519",key,new TextEncoder().encode(input));return input+"."+Buffer.from(sig).toString("base64url");}
const base={iat:clock/1000,exp:clock/1000+180};
const ftoken=(uid,extra={})=>jwt(firebase.privateKey,"RS256","google",{...base,sub:uid,iss:"https://securetoken.google.com/lounge-fixture",aud:"lounge-fixture",auth_time:clock/1000,firebase:{sign_in_provider:"google.com"},...extra});
function setup({linkEnabled=true,checkEnabled=false,loginDefault=true,providerInfos=[{providerId:"google.com",email:"jeffreygustave1@gmail.com"}]}={}){
 const codes=new Map(),records=new Map(),subjects=new Map(),uids=new Map();
 const minted=[];let revoked=false;
 const store={async createChallenge(k,v){records.set(k,v)},async consumeChallenge(k,u,t){const r=records.get(k);if(r?.uid!==u||r.expiresAt<=t)return;records.delete(k);return r},async linkedIdForUid(u){return uids.get(u)?.diamondId||""},async inspectBinding({subjectHash,uid}){const a=subjects.get(subjectHash),b=uids.get(uid);if(!a&&!b)return {linked:false};if(a===uid&&b?.subjectHash===subjectHash)return {linked:true};throw Error("diamond_link_collision")},async bindExclusive({subjectHash,uid,diamondId}){if((subjects.has(subjectHash)&&subjects.get(subjectHash)!==uid)||(uids.has(uid)&&uids.get(uid).subjectHash!==subjectHash))throw Error("diamond_link_collision");subjects.set(subjectHash,uid);uids.set(uid,{subjectHash,diamondId})},async resolveOrReserve({subjectHash,legacyUid,diamondId}){if(subjects.has(subjectHash))return subjects.get(subjectHash);await this.bindExclusive({subjectHash,uid:legacyUid,diamondId});return legacyUid}};
 const fetcher=async(url,opts)=>{
  if(url.startsWith("https://www.googleapis.com/service_accounts/"))return Response.json({keys:[googleJwk]});
  if(url.startsWith("https://identitytoolkit.googleapis.com/")){const token=JSON.parse(opts.body).idToken;return Response.json({users:[{localId:JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString()).sub,email:"jeffreygustave1@gmail.com",emailVerified:true,providerUserInfo:providerInfos,validSince:String(clock/1000+(revoked?1:-3600))}]});}
  if(url===CLOUD_URL+"/keys")return Response.json({keys:[diamondJwk]});
  if(url===CLOUD_URL+"/token"){const req=new URLSearchParams(opts.body),record=codes.get(req.get("code"));if(!record)return Response.json({}, {status:401});codes.delete(req.get("code"));
   const sha=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(req.get("code_verifier")))).toString("base64url");assert.equal(sha,record.challenge);assert.equal(req.get("redirect_uri"),record.redirect);
   const claims={...base,iss:CLOUD_ISSUER,aud:"verified-client",nonce:record.nonce,sub:record.sub,"https://diamondbot.pages.dev/claims/diamond_account_verified":true,...record.extra};
   return Response.json({access_token:record.sub,id_token:await jwt(diamond.privateKey,"EdDSA","diamond",claims)});
  }
  if(url===CLOUD_URL+"/userinfo"){const sub=opts.headers.Authorization.slice(7);return Response.json({sub,preferred_username:"member","https://diamondbot.pages.dev/claims/diamond_account_verified":true});}
  throw Error("unexpected network "+url);
 };
 const config={store,now,clientId:"verified-client",verifyFirebase:firebaseOwnerVerifier({project:"lounge-fixture",apiKey:"fixture",fetcher,now}),exchangeAndVerify:cloudCodeVerifier({fetcher,now}),verifyExistingUid:async()=>false,mint:async(uid,id)=>{minted.push({uid,sub:id.sub});return "signed-custom-fixture"}};let handle=secureLinkHandler({...config,linkEnabled,checkEnabled,loginDefault,directLinkEnabled:true});
 const request=async(action,body={},token="",cookie="")=>handle(new Request(site+"/api/diamond-identity/secure/"+action,{method:"POST",headers:{Origin:site,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)}),action);
 async function start(action,token,sub,extra={}){const r=await request(action,{},token);assert.equal(r.status,200);const url=new URL((await r.json()).authorizationUrl),p=url.searchParams;const code="code"+codes.size+Math.random();codes.set(code,{sub,extra,nonce:p.get("nonce"),challenge:p.get("code_challenge"),redirect:p.get("redirect_uri")});return {state:p.get("state"),code,cookie:r.headers.get("Set-Cookie")?.split(";")[0]};}
 return {request,start,minted,revoke:()=>{revoked=true},setGates:g=>{handle=secureLinkHandler({...config,...g});}};
}
test("signed two-identity link, nonce PKCE callback, later login preserves existing UID",async()=>{
 const f=setup(),owner=await ftoken("existing-google-uid"),other=await ftoken("other-google-uid");
 const link=await f.start("link-start",owner,"diamond-subject");
 assert.equal((await f.request("link-complete",link,other)).status,401);
 assert.equal((await f.request("link-complete",link,owner)).status,200);
 assert.equal((await f.request("link-complete",link,owner)).status,401);
 assert.deepEqual(await (await f.request("status",{},owner)).json(),{enabled:true,linked:true,diamondId:"member",needsReauth:false,reauthMethod:"google"});
 const login=await f.start("login-start","","diamond-subject");
 assert.equal((await f.request("login-complete",login,"","__Host-diamond-login="+"a".repeat(64))).status,401);
 assert.equal((await f.request("login-complete",login,"",login.cookie)).status,200);
 assert.deepEqual(f.minted,[{uid:"existing-google-uid",sub:"diamond-subject"}]);
 const conflict=await f.start("link-start",other,"diamond-subject");assert.equal((await f.request("link-complete",conflict,other)).status,409);
});
test("reject wrong audience, stale/revoked Firebase owner, and wrong signed DIAMOND nonce",async()=>{
 const f=setup(),owner=await ftoken("existing");
 assert.equal((await f.request("link-start",{},await ftoken("existing",{aud:"other-project"}))).status,401);
 assert.equal((await f.request("link-start",{},await ftoken("existing",{auth_time:clock/1000-301}))).status,401);
 const bad=await f.start("link-start",owner,"subject",{nonce:"wrong"});
 assert.equal((await f.request("link-complete",bad,owner)).status,401);
 const wrong=await f.start("link-start",owner,"subject",{aud:"unrelated-client"});
 assert.equal((await f.request("link-complete",wrong,owner)).status,401);
 f.revoke();assert.equal((await f.request("link-start",{},owner)).status,401);
});
test("an already authenticated DIAMOND identity cannot attach a different subject",async()=>{
 const f=setup(),owner=await ftoken("existing",{identityProvider:"diamond",diamondAccountVerified:true,diamondSub:"first-subject"});
 const link=await f.start("link-start",owner,"second-subject");
 assert.equal((await f.request("link-complete",link,owner)).status,409);
});

test("older verified session may view own link status but cannot initiate a new link",async()=>{const f=setup(),owner=await ftoken("existing",{auth_time:clock/1000-301});assert.deepEqual(await (await f.request("status",{},owner)).json(),{enabled:true,linked:false,diamondId:"",needsReauth:true,reauthMethod:"google"});assert.equal((await f.request("link-start",{},owner)).status,401);});

test("check-only pilot verifies both accounts without binding or minting; explicit later confirmation reuses proof once",async()=>{const f=setup({linkEnabled:false,checkEnabled:true,loginDefault:false}),owner=await ftoken("existing-google-uid"),other=await ftoken("other-google-uid");const check=await f.start("link-check-start",owner,"diamond-subject");assert.equal((await f.request("login-start")).status,503);assert.equal((await f.request("link-complete",check,owner)).status,503);const result=await f.request("link-check-complete",check,owner);assert.equal(result.status,200);const verified=await result.json();assert.equal(verified.eligible,true);assert.equal(verified.verified,true);assert.match(verified.approval,/^[a-f0-9]{64}$/);assert.equal(f.minted.length,0);assert.equal((await(await f.request("status",{},owner)).json()).linked,false);assert.equal((await f.request("link-confirm",{approval:verified.approval},owner)).status,503);f.setGates({linkEnabled:true,checkEnabled:true,loginDefault:true});assert.equal((await f.request("link-confirm",{approval:verified.approval},other)).status,401);assert.equal((await f.request("link-confirm",{approval:verified.approval},owner)).status,200);assert.equal((await f.request("link-confirm",{approval:verified.approval},owner)).status,401);assert.equal((await(await f.request("status",{},owner)).json()).linked,true);const login=await f.start("login-start","","diamond-subject");assert.equal((await f.request("login-complete",login,"",login.cookie)).status,200);assert.deepEqual(f.minted,[{uid:"existing-google-uid",sub:"diamond-subject"}]);});

test("two eligible checks cannot race to merge different Lounge accounts",async()=>{const f=setup({linkEnabled:false,checkEnabled:true,loginDefault:false}),a=await ftoken("google-a"),b=await ftoken("google-b");const first=await f.start("link-check-start",a,"same-subject"),second=await f.start("link-check-start",b,"same-subject");const x=await(await f.request("link-check-complete",first,a)).json(),y=await(await f.request("link-check-complete",second,b)).json();assert.equal(x.eligible,true);assert.equal(y.eligible,true);f.setGates({linkEnabled:true,checkEnabled:true,loginDefault:true});assert.equal((await f.request("link-confirm",{approval:x.approval},a)).status,200);assert.equal((await f.request("link-confirm",{approval:y.approval},b)).status,409);assert.equal(f.minted.length,0);});

test("owner-only binding gate allows general checks but only original verified Google founder may confirm",async()=>{
 const f=setup({linkEnabled:false,checkEnabled:true,loginDefault:false}),owner=await ftoken(LOUNGE_OWNER_UID),other=await ftoken("another-google");
 const x=await f.start("link-check-start",owner,"founder-subject"),y=await f.start("link-check-start",other,"other-subject");
 const a=await(await f.request("link-check-complete",x,owner)).json(),b=await(await f.request("link-check-complete",y,other)).json();
 assert.equal(a.eligible,true);assert.equal(b.eligible,true);assert.equal(f.minted.length,0);
 f.setGates({linkEnabled:true,checkEnabled:true,loginDefault:true,bindOwnerOnly:true});
 assert.equal((await(await f.request("readiness")).json()).linkEnabled,false);
 assert.equal((await(await f.request("readiness",{},other)).json()).linkEnabled,false);
 assert.equal((await(await f.request("readiness",{},owner)).json()).linkEnabled,true);
 const denied=await f.request("link-confirm",{approval:b.approval},other);assert.equal(denied.status,403);
 assert.equal((await f.request("link-confirm",{approval:a.approval},await ftoken(LOUNGE_OWNER_UID,{firebase:{sign_in_provider:"password"}}))).status,401);
 assert.equal((await f.request("link-confirm",{approval:a.approval},owner)).status,200);
 assert.equal((await(await f.request("status",{},other)).json()).linked,false);
 const login=await f.start("login-start","","founder-subject");assert.equal((await f.request("login-complete",login,"",login.cookie)).status,200);assert.deepEqual(f.minted,[{uid:LOUNGE_OWNER_UID,sub:"founder-subject"}]);
});

test("a signed still-valid but stale Google session can reauthenticate and retry the exact pending callback before exchange",async()=>{
 const f=setup({linkEnabled:false,checkEnabled:true,loginDefault:false}),owner=await ftoken("existing"),stale=await ftoken("existing",{auth_time:clock/1000-301});
 const callback=await f.start("link-check-start",owner,"subject");
 const first=await f.request("link-check-complete",callback,stale);
 assert.equal(first.status,401);assert.equal((await first.json()).error,"fresh_firebase_reauthentication_required");
 const fresh=await f.request("link-check-complete",callback,owner);
 assert.equal(fresh.status,200);assert.equal((await fresh.json()).eligible,true);assert.equal(f.minted.length,0);
 const replay=await f.request("link-check-complete",callback,owner);
 assert.equal(replay.status,401);assert.equal((await replay.json()).error,"invalid_or_replayed_challenge");
});
test("a failed or uncertain Cloud token exchange is distinct from Google proof and cannot replay the challenge",async()=>{
 const f=setup({linkEnabled:false,checkEnabled:true,loginDefault:false}),owner=await ftoken("existing");
 const callback=await f.start("link-check-start",owner,"subject");
 const first=await f.request("link-check-complete",{...callback,code:"nonexistent-code"},owner);
 assert.equal(first.status,401);assert.equal((await first.json()).error,"diamond_code_exchange_failed");
 const replay=await f.request("link-check-complete",callback,owner);assert.equal(replay.status,401);
 assert.equal((await replay.json()).error,"invalid_or_replayed_challenge");assert.equal(f.minted.length,0);
});

test("verified lookup prefers attached Google even for a password-authenticated session",async()=>{
 const f=setup(),owner=await ftoken("ordinary",{firebase:{sign_in_provider:"password"},auth_time:clock/1000-301});
 const r=await(await f.request("status",{},owner)).json();assert.equal(r.reauthMethod,"google");assert.equal(r.needsReauth,true);
 const founder=await ftoken(LOUNGE_OWNER_UID,{firebase:{sign_in_provider:"password"}});
 const g=await(await f.request("status",{},founder)).json();assert.equal(g.reauthMethod,"google");assert.equal(g.needsReauth,true);assert.equal((await f.request("link-start",{},founder)).status,401);
});
test("genuine password-only verified lookup is identified; missing founder Google never offers password",async()=>{
 const f=setup({providerInfos:[{providerId:"password"}]}),ordinary=await ftoken("ordinary",{firebase:{sign_in_provider:"password"},auth_time:clock/1000-301});
 const p=await(await f.request("status",{},ordinary)).json();assert.equal(p.reauthMethod,"password");assert.equal(p.needsReauth,true);
 const founder=await ftoken(LOUNGE_OWNER_UID,{firebase:{sign_in_provider:"password"}});
 const g=await(await f.request("status",{},founder)).json();assert.equal(g.reauthMethod,"original-google-required");assert.equal(g.needsReauth,true);assert.equal((await f.request("link-start",{},founder)).status,401);
});
