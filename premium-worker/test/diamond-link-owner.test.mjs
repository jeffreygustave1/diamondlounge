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
