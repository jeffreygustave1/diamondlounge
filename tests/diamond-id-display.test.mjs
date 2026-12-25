import test from "node:test";
import assert from "node:assert/strict";
import {verifiedDiamondIdLabel,readOwnDiamondIdLabel,renderDiamondIdLabel} from "../diamond-id-display.js";
const claims={diamondId:"Test.Member",identityProvider:"diamond",diamondAccountVerified:true};
test("verified short claim is rendered with exact capital-D suffix, never mutated",()=>{
 Object.freeze(claims);
 assert.equal(verifiedDiamondIdLabel(claims),"Test.Member@Diamond.com");
 assert.equal(claims.diamondId,"Test.Member");
 assert.equal(verifiedDiamondIdLabel(claims,{formatId:id=>id+"@Diamond.com"}),"Test.Member@Diamond.com");
 assert.equal(verifiedDiamondIdLabel(claims,{formatId:()=>"malicious@example.org"}),"Test.Member@Diamond.com");
});
test("ordinary Firebase members, guests and malformed claims never receive fabricated DIAMOND labels",()=>{
 for(const bad of [{},{...claims,diamondAccountVerified:false},{...claims,identityProvider:"google"},{...claims,diamondId:"@name"},{...claims,diamondId:"ordinary@example.org"},{...claims,diamondId:"a".repeat(33)}]) assert.equal(verifiedDiamondIdLabel(bad),"");
});
test("reads cached signed-in account claim without force-refresh, never reads guest tokens",async()=>{
 let reads=0;
 const user={uid:"test",isAnonymous:false,getIdTokenResult:async(...args)=>{assert.equal(args.length,0);reads++;return{claims};}};
 const auth={currentUser:user};
 assert.equal(await readOwnDiamondIdLabel(user,auth),"Test.Member@Diamond.com");
 assert.equal(reads,1);
 user.isAnonymous=true;
 assert.equal(await readOwnDiamondIdLabel(user,auth),"");
 assert.equal(reads,1);
});
test("sign-out or switch while waiting suppresses stale account label",async()=>{
 let finish;
 const user={uid:"test",isAnonymous:false,getIdTokenResult:()=>new Promise(r=>finish=r)};
 const auth={currentUser:user};
 const reading=readOwnDiamondIdLabel(user,auth);
 auth.currentUser=null;finish({claims});
 assert.equal(await reading,"");
});
test("labels use text content and hidden state, including 32-character ids",()=>{
 const el={};
 renderDiamondIdLabel(el,verifiedDiamondIdLabel({...claims,diamondId:"A".repeat(32)}));
 assert.equal(el.textContent,"A".repeat(32)+"@Diamond.com");assert.equal(el.hidden,false);
 renderDiamondIdLabel(el,"");assert.equal(el.textContent,"");assert.equal(el.hidden,true);
});
