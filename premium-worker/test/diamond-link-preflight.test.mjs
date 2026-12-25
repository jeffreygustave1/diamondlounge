import test from "node:test";
import assert from "node:assert/strict";
import {probeLinkCredentials,REQUIRED_LINK_PERMISSIONS} from "../src/diamond-link-preflight.mjs";
test("read-only preflight checks three capability surfaces without accessing live member IDs",async()=>{
 const calls=[];const result=await probeLinkCredentials({project:"fixture",serviceProject:"fixture",token:async scope=>scope,fetcher:async(url,opts)=>{
  calls.push({url,opts});assert.equal(opts.redirect,"error");
  if(url.includes("firestore.googleapis.com")){assert.match(url,/diamondLinkChallenges\/diamond-link-preflight-[a-f0-9]{48}$/);assert.equal(opts.method,undefined);return new Response("",{status:404});}
  if(url.includes("identitytoolkit.googleapis.com")){assert.match(JSON.parse(opts.body).localId[0],/^diamond-link-preflight-[a-f0-9]{48}$/);return Response.json({users:[]});}
  assert.match(url,/:testIamPermissions$/);assert.deepEqual(JSON.parse(opts.body).permissions,REQUIRED_LINK_PERMISSIONS);return Response.json({permissions:REQUIRED_LINK_PERMISSIONS});
 }});
 assert.deepEqual(result,{sameServiceProject:true,firestoreRead:true,firebaseAdminLookup:true,iamCapabilities:true,missingPermissions:[]});assert.equal(calls.length,3);
});
test("preflight fails closed without same project, read access or verified permissions",async()=>{
 let calls=0;const wrong=await probeLinkCredentials({project:"fixture",serviceProject:"other",token:async()=>"",fetcher:async()=>{calls++;throw Error()}});
 assert.equal(wrong.sameServiceProject,false);assert.equal(calls,0);
 const denied=await probeLinkCredentials({project:"fixture",serviceProject:"fixture",token:async()=>"",fetcher:async()=>new Response("",{status:403})});
 assert.equal(denied.firestoreRead,false);assert.equal(denied.firebaseAdminLookup,false);assert.equal(denied.iamCapabilities,false);
});
