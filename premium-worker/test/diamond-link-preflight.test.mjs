import test from "node:test";
import assert from "node:assert/strict";
import {probeLinkCredentials,REQUIRED_LINK_PERMISSIONS} from "../src/diamond-link-preflight.mjs";
test("read-only preflight checks three capability surfaces without accessing live member IDs",async()=>{
 const calls=[];const result=await probeLinkCredentials({project:"fixture",serviceProject:"fixture",token:async scope=>scope,fetcher:async(url,opts)=>{
  calls.push({url,opts});assert.equal(opts.redirect,"manual");
  if(url.includes("firestore.googleapis.com")){assert.match(url,/diamondLinkChallenges\/diamond-link-preflight-[a-f0-9]{48}$/);assert.equal(opts.method,undefined);return new Response("",{status:404});}
  if(url.includes("identitytoolkit.googleapis.com")){assert.match(JSON.parse(opts.body).localId[0],/^diamond-link-preflight-[a-f0-9]{48}$/);return Response.json({users:[]});}
  assert.match(url,/:testIamPermissions$/);assert.deepEqual(JSON.parse(opts.body).permissions,REQUIRED_LINK_PERMISSIONS);return Response.json({permissions:REQUIRED_LINK_PERMISSIONS});
 }});
 assert.deepEqual(result,{sameServiceProject:true,firestoreRead:true,firebaseAdminLookup:true,iamCapabilities:true,iamChecked:true,missingPermissions:[],diagnostics:{firestore:"http_404",firebaseAdmin:"http_200",iam:"http_200"}});assert.equal(calls.length,3);
});
test("preflight fails closed without same project, read access or verified permissions",async()=>{
 let calls=0;const wrong=await probeLinkCredentials({project:"fixture",serviceProject:"other",token:async()=>"",fetcher:async()=>{calls++;throw Error()}});
 assert.equal(wrong.sameServiceProject,false);assert.equal(calls,0);
 const denied=await probeLinkCredentials({project:"fixture",serviceProject:"fixture",token:async()=>"",fetcher:async()=>new Response("",{status:403})});
 assert.equal(denied.firestoreRead,false);assert.equal(denied.firebaseAdminLookup,false);assert.equal(denied.iamCapabilities,false);assert.equal(denied.iamChecked,false);assert.equal(denied.missingPermissions,null);assert.deepEqual(denied.diagnostics,{firestore:"http_403",firebaseAdmin:"http_403",iam:"http_403"});
});

test("token exchange failure is distinguished from provider IAM denial without raw response",async()=>{const error=Object.assign(new Error("private"),{probeStatus:"token_http_400:invalid_grant"});const x=await probeLinkCredentials({project:"fixture",serviceProject:"fixture",token:async()=>{throw error;},fetcher:async()=>{throw Error("must not fetch");}});assert.deepEqual(x.diagnostics,{firestore:"token_http_400:invalid_grant",firebaseAdmin:"token_http_400:invalid_grant",iam:"token_http_400:invalid_grant"});assert.equal(x.iamChecked,false);});

test("manual compatibility mode rejects every redirect without a second fetch",async()=>{let calls=0;const result=await probeLinkCredentials({project:"fixture",serviceProject:"fixture",token:async()=>"fixture",fetcher:async(url,opts)=>{calls++;assert.equal(opts.redirect,"manual");return new Response(null,{status:302,headers:{Location:"https://evil.invalid"}});}});assert.equal(calls,3);assert.deepEqual(result.diagnostics,{firestore:"redirect_rejected",firebaseAdmin:"redirect_rejected",iam:"redirect_rejected"});});
