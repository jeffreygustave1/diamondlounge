// Run only with disposable FIRESTORE_EMULATOR_HOST; no real Firebase records.
import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {createFirestoreLinkStore} from "../premium-worker/src/diamond-link-firestore.mjs";
test("actual Firestore REST wire challenge creation, owner-bound atomic consumption and expiry",async()=>{
 const host=process.env.FIRESTORE_EMULATOR_HOST;
 assert.match(host||"",/^(?:127\.0\.0\.1|localhost):\d+$/);
 const store=createFirestoreLinkStore({project:"demo-diamond-link-wire",token:async()=>"owner",fetcher:(url,opts)=>fetch("http://"+host+new URL(url).pathname,opts)});
 const id=()=>randomBytes(24).toString("hex"),t=Date.now();
 const record={uid:"check:synthetic-owner",nonce:"fixture-nonce",verifier:"fixture-verifier",expiresAt:t+600000};
 const key=id();await store.createChallenge(key,record);
 assert.equal(await store.consumeChallenge(key,"check:wrong-owner",t,{reportExpired:true}),undefined);
 const results=await Promise.all([store.consumeChallenge(key,record.uid,t,{reportExpired:true}),store.consumeChallenge(key,record.uid,t,{reportExpired:true})]);
 assert.equal(results.filter(Boolean).length,1);assert.deepEqual(results.find(Boolean),record);
 assert.equal(await store.consumeChallenge(key,record.uid,t,{reportExpired:true}),undefined);
 const expired=id();await store.createChallenge(expired,{...record,expiresAt:t-1});
 assert.equal(await store.consumeChallenge(expired,"check:wrong-owner",t,{reportExpired:true}),undefined);
 await assert.rejects(store.consumeChallenge(expired,record.uid,t,{reportExpired:true}),/link_challenge_expired/);
});
