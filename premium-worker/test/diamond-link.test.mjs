import test from "node:test";
import assert from "node:assert/strict";
import {createLinkService,legacyDiamondUid} from "../src/diamond-link.mjs";
const now=()=>1700000000000;
function fixture(){
 const entries=new Map(),subjects=new Map(),uids=new Map();
 const store={
  async createChallenge(key,x){if(entries.has(key))throw Error("collision");entries.set(key,x)},
  async consumeChallenge(key,uid,time){const x=entries.get(key);if(x?.uid!==uid||x.expiresAt<=time)return;entries.delete(key);return x},
  async bindExclusive({subjectHash,uid}){if((subjects.has(subjectHash)&&subjects.get(subjectHash)!==uid)||(uids.has(uid)&&uids.get(uid)!==subjectHash))throw Error("collision");subjects.set(subjectHash,uid);uids.set(uid,subjectHash)},
  async resolveOrReserve({subjectHash,legacyUid}){if(subjects.has(subjectHash))return subjects.get(subjectHash);await this.bindExclusive({subjectHash,uid:legacyUid});return legacyUid}
 };
 let exists=false;
 const svc=createLinkService({store,now,issuer:"https://issuer.example",clientId:"lounge",redirectUri:"https://lounge.example/link",authorizationUrl:"https://issuer.example/auth",verifyFirebase:async t=>({uid:t,authTime:now(),anonymous:t==="guest"}),exchangeAndVerify:async x=>({sub:x.code,iss:x.issuer,aud:x.clientId,nonce:x.nonce,accountVerified:true,exp:now()/1000+60}),verifyExistingUid:async()=>exists});
 return {svc,setExists:x=>exists=x};
}
async function state(svc,uid){return new URL((await svc.start(uid)).authorizationUrl).searchParams.get("state")}
test("existing UID retained, callback single use, competing link rejected",async()=>{const {svc}=fixture();const s=await state(svc,"old");await assert.rejects(svc.complete({firebaseToken:"other",state:s,code:"subject"}));assert.deepEqual(await svc.complete({firebaseToken:"old",state:s,code:"subject"}),{linked:true});await assert.rejects(svc.complete({firebaseToken:"old",state:s,code:"subject"}));assert.equal(await svc.resolveAuthenticatedDiamond({sub:"subject",iss:"https://issuer.example",aud:"lounge",accountVerified:true,exp:now()/1000+10}),"old");await assert.rejects(svc.complete({firebaseToken:"other",state:await state(svc,"other"),code:"subject"}));});
test("legacy identities and guest sessions cannot merge",async()=>{const {svc,setExists}=fixture();setExists(true);await assert.rejects(svc.complete({firebaseToken:"old",state:await state(svc,"old"),code:"subject"}),/already_has/);await assert.rejects(svc.start("guest"),/reauthentication/);assert.match(await legacyDiamondUid("subject"),/^d_[a-f0-9]{40}$/);});
test("ordinary DIAMOND sign-in reserves legacy UID and blocks later merge",async()=>{const {svc}=fixture();assert.equal(await svc.resolveAuthenticatedDiamond({sub:"subject",iss:"https://issuer.example",aud:"lounge",accountVerified:true,exp:now()/1000+10}),await legacyDiamondUid("subject"));await assert.rejects(svc.complete({firebaseToken:"old",state:await state(svc,"old"),code:"subject"}));});
