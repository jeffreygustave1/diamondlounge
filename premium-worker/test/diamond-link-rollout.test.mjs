import test from "node:test";
import assert from "node:assert/strict";
import {productionSecureHandler} from "../src/diamond-link-bff.mjs";
const client="d11ad08b6574ac9636e6fbe66fad5ba7abe349db68ff3399b7464fcefa1f92bf";
const secret="fixture-operator-bridge-key";
const base={DIAMOND_SECURE_LINK_READY:"1",DIAMOND_SECURE_LINK_CLIENT_ID:client,DIAMOND_SECURE_LINK_BRIDGE_SECRET:secret,FIREBASE_PROJECT_ID:"fixture",FIREBASE_API_KEY:"fixture",DIAMOND_SECURE_LINK_RATE_LIMITER:{limit:async()=>({success:true})}};
const adapters={dbToken:async()=>"unused",verifyExistingUid:async()=>false,mint:async()=>"unused"};
function req(key=secret){return new Request("https://diamond-lounge.pages.dev/api/diamond-identity/secure/readiness",{method:"POST",headers:{Origin:"https://diamond-lounge.pages.dev","Content-Type":"application/json","X-Diamond-Link-Ingress":key},body:"{}"});}
test("readiness can enable pilot without switching legacy default or binding",async()=>{
 const handler=productionSecureHandler(base,adapters);assert.deepEqual(await (await handler(req(),"readiness")).json(),{enabled:true,linkEnabled:false,checkEnabled:false,loginDefault:false});
 assert.equal((await handler(req("bad"),"readiness")).status,403);
 const wrong=productionSecureHandler({...base,DIAMOND_SECURE_LINK_CLIENT_ID:"other"},adapters);assert.equal((await wrong(req(),"readiness")).status,503);
});
test("binding requires default secure login, legacy reservation and elapsed full hour",async()=>{
 const gate={...base,DIAMOND_SECURE_LINK_BIND_READY:"1",DIAMOND_SECURE_LINK_CHECK_READY:"1",DIAMOND_SECURE_LINK_REGISTRY_REQUIRED:"1",DIAMOND_SECURE_LOGIN_DEFAULT:"1",DIAMOND_SECURE_LINK_RESERVE_LEGACY:"1"};
 for(const e of [{...gate,DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE:new Date(Date.now()-300000).toISOString()},{...gate,DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE:new Date(Date.now()-3601000).toISOString(),DIAMOND_SECURE_LINK_RESERVE_LEGACY:"0"},{...gate,DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE:"not-date"}]){
  const handler=productionSecureHandler(e,adapters);assert.equal((await (await handler(req(),"readiness")).json()).linkEnabled,false);
 }
 const good=productionSecureHandler({...gate,DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE:new Date(Date.now()-3601000).toISOString()},adapters);
 assert.deepEqual(await (await good(req(),"readiness")).json(),{enabled:true,linkEnabled:false,checkEnabled:true,loginDefault:true});
 const general=productionSecureHandler({...gate,DIAMOND_SECURE_LINK_BIND_OWNER_ONLY:"0",DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE:new Date(Date.now()-3601000).toISOString()},adapters);assert.equal((await (await general(req(),"readiness")).json()).linkEnabled,true);
});

test("verification-only pilot requires drain but never enables binding or ordinary login",async()=>{const pilot={...base,DIAMOND_SECURE_LINK_CHECK_READY:"1",DIAMOND_SECURE_LINK_RESERVE_LEGACY:"1",DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE:new Date(Date.now()-3601000).toISOString()};const h=productionSecureHandler(pilot,adapters);assert.deepEqual(await (await h(req(),"readiness")).json(),{enabled:true,linkEnabled:false,checkEnabled:true,loginDefault:false});const early=productionSecureHandler({...pilot,DIAMOND_SECURE_LINK_LEGACY_RESERVED_SINCE:new Date(Date.now()-300000).toISOString()},adapters);assert.equal((await (await early(req(),"readiness")).json()).checkEnabled,false);});
