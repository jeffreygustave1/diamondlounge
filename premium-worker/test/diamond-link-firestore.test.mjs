import test from "node:test";
import assert from "node:assert/strict";
import {createFirestoreLinkStore} from "../src/diamond-link-firestore.mjs";
function makeAdapter(){
 const docs=new Map();let seq=0;
 const fetcher=async(url,opts)=>{
  assert.equal(opts.headers.Authorization,"Bearer fixture");
  if(opts.method==="POST"){
   const writes=JSON.parse(opts.body).writes;
   for(const w of writes){const x=docs.get(w.update?.name??w.delete);
    if(w.currentDocument.exists===false&&x||w.currentDocument.updateTime&&x?.updateTime!==w.currentDocument.updateTime)return new Response("",{status:409});
   }
   for(const w of writes)if(w.update)docs.set(w.update.name,{...w.update,updateTime:String(++seq)});else docs.delete(w.delete);
   return Response.json({});
  }
  const doc=docs.get(new URL(url).pathname.slice(4));
  return doc?Response.json(doc):new Response("",{status:404});
 };
 return createFirestoreLinkStore({project:"fixture",token:async()=>"fixture",fetcher});
}
test("REST preconditions preserve exactly one bidirectional binding and resolve races",async()=>{
 const store=makeAdapter();
 await Promise.allSettled([store.bindExclusive({subjectHash:"a",uid:"first"}),store.bindExclusive({subjectHash:"a",uid:"second"})]);
 const winner=await store.resolveOrReserve({subjectHash:"a",legacyUid:"legacy"});
 assert.ok(["first","second"].includes(winner));
 await assert.rejects(store.bindExclusive({subjectHash:"b",uid:winner}),/collision/);
 assert.equal(await store.resolveOrReserve({subjectHash:"b",legacyUid:"legacy"}),"legacy");
});
test("REST challenge owner and exact updateTime prevent double consumption",async()=>{
 const store=makeAdapter();await store.createChallenge("a",{uid:"uid",nonce:"n",verifier:"v",expiresAt:1000});
 assert.equal(await store.consumeChallenge("a","other",10),undefined);
 const pair=await Promise.all([store.consumeChallenge("a","uid",10),store.consumeChallenge("a","uid",10)]);
 assert.equal(pair.filter(Boolean).length,1);
});
test("legacy bearer bridge only reserves deterministic UIDs and never resolves a mapped account",async()=>{
 const store=makeAdapter();
 assert.equal(await store.reserveLegacy({subjectHash:"a",legacyUid:"legacy-a"}),"legacy-a");
 await assert.rejects(store.bindExclusive({subjectHash:"a",uid:"existing"}),/collision/);
 await store.bindExclusive({subjectHash:"b",uid:"existing"});
 await assert.rejects(store.reserveLegacy({subjectHash:"b",legacyUid:"legacy-b"}),/collision/);
 assert.equal(await store.resolveOrReserve({subjectHash:"b",legacyUid:"legacy-b"}),"existing");
});
test("only the exact authenticated check owner can receive an expired challenge diagnosis",async()=>{
 const store=makeAdapter();
 await store.createChallenge("expired",{uid:"check:owner",nonce:"n",verifier:"v",expiresAt:1000});
 assert.equal(await store.consumeChallenge("expired","check:other",1001,{reportExpired:true}),undefined);
 assert.equal(await store.consumeChallenge("expired","check:owner",1001),undefined);
 await assert.rejects(store.consumeChallenge("expired","check:owner",1001,{reportExpired:true}),/link_challenge_expired/);
 await store.createChallenge("normal",{uid:"browser:owner",nonce:"n",verifier:"v",expiresAt:1000});
 assert.equal(await store.consumeChallenge("normal","browser:owner",1001,{reportExpired:true}),undefined);
});
