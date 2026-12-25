import test from "node:test";
import assert from "node:assert/strict";
import {LOUNGE_OWNER_UID,verifiedOwnerLinkClaim} from "../src/diamond-link-owner.mjs";
const subjectHash="a".repeat(64);
const owner={localId:LOUNGE_OWNER_UID,email:"jeffreygustave1@gmail.com",emailVerified:true,providerUserInfo:[{providerId:"google.com",email:"jeffreygustave1@gmail.com"}]};
const inputs={uid:LOUNGE_OWNER_UID,subjectHash,lookupOwner:async()=>owner,inspectBinding:async()=>({linked:true})};
test("exact Google-owned UID and private bidirectional verified link mint a scoped owner claim",async()=>{
 assert.deepEqual(await verifiedOwnerLinkClaim(inputs),{diamondLoungeOwnerLink:subjectHash});
});
test("non-owner never receives owner claim even if similarly named",async()=>{
 assert.deepEqual(await verifiedOwnerLinkClaim({...inputs,uid:"other",lookupOwner:async()=>{throw Error("unexpected lookup")}}),{});
});
test("owner proof fails closed if Google provider changed, account disabled, email unverified, or link absent/wrong",async()=>{
 for(const o of [{...owner,providerUserInfo:[{providerId:"password"}]},{...owner,disabled:true},{...owner,emailVerified:false},{...owner,email:"different@example.invalid"},{...owner,localId:"other"},{...owner,providerUserInfo:[{providerId:"google.com",email:"different@example.invalid"}]}]){
  await assert.rejects(verifiedOwnerLinkClaim({...inputs,lookupOwner:async()=>o}),/owner link proof unavailable/);
 }
 await assert.rejects(verifiedOwnerLinkClaim({...inputs,inspectBinding:async()=>({linked:false})}),/owner link proof unavailable/);
 await assert.rejects(verifiedOwnerLinkClaim({...inputs,inspectBinding:async()=>{throw Error("collision")}}),/collision/);
 await assert.rejects(verifiedOwnerLinkClaim({...inputs,subjectHash:"invalid"}),/owner link proof unavailable/);
});
import {mintLinkedDiamondToken} from "../src/diamond-link-owner.mjs";
import {diamondSubjectHash} from "../src/diamond-link.mjs";
test("actual Firebase custom token signs exact linked owner UID and only reviewed owner claim",async()=>{
 const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 const der=Buffer.from(await crypto.subtle.exportKey("pkcs8",pair.privateKey)).toString("base64");
 const env={FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:"fixture@example.invalid",private_key:"-----BEGIN PRIVATE KEY-----\n"+der+"\n-----END PRIVATE KEY-----"})};
 const id={diamondId:"member",sub:"signed-subject",deviceVerified:true},link=await diamondSubjectHash(id.sub);
 const token=await mintLinkedDiamondToken(env,LOUNGE_OWNER_UID,id,{diamondLoungeOwnerLink:link,admin:true});
 const [h,p,s]=token.split(".");const claims=JSON.parse(Buffer.from(p,"base64url"));
 assert.equal(await crypto.subtle.verify("RSASSA-PKCS1-v1_5",pair.publicKey,Buffer.from(s,"base64url"),Buffer.from(h+"."+p)),true);
 assert.equal(claims.uid,LOUNGE_OWNER_UID);assert.equal(claims.claims.diamondLoungeOwnerLink,link);
 assert.equal(claims.claims.admin,undefined);assert.equal(claims.claims.diamondAccountVerified,true);
 await assert.rejects(mintLinkedDiamondToken(env,"other",id,{diamondLoungeOwnerLink:link}),/invalid owner claim/);
 await assert.rejects(mintLinkedDiamondToken(env,LOUNGE_OWNER_UID,id,{diamondLoungeOwnerLink:"a".repeat(64)}),/invalid owner claim/);
 const usual=JSON.parse(Buffer.from((await mintLinkedDiamondToken(env,"other",id)).split(".")[1],"base64url"));assert.equal(usual.uid,"other");assert.equal(usual.claims.diamondLoungeOwnerLink,undefined);
});
