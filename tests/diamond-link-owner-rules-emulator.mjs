import test from "node:test";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,deleteDoc,serverTimestamp} from "firebase/firestore";
const projectId="demo-diamond-link-owner";
const uid="NlOxj6tdInP9SMKcYIUtz1MeZ2z2",hash="a".repeat(64);
const google={email:"jeffreygustave1@gmail.com",email_verified:true,firebase:{sign_in_provider:"google.com"}};
const custom={firebase:{sign_in_provider:"custom"},identityProvider:"diamond",diamondAccountVerified:true,diamondLoungeOwnerLink:hash};
test("existing Google owner remains unchanged, DIAMOND custom owner requires exact private forward/reverse link, all other claims denied",async()=>{
 const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL("../firestore.rules",import.meta.url),"utf8")}});
 try{
  const write=(ctx,actor=uid)=>setDoc(doc(ctx.firestore(),"diamondAiMemory","project"),{summary:"synthetic",updatedAt:serverTimestamp(),updatedBy:actor,schemaVersion:1});
  const g=env.authenticatedContext(uid,google);
  await assertSucceeds(write(g)); // original owner works with no registry
  const c=env.authenticatedContext(uid,custom);
  await assertFails(write(c));
  await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await setDoc(doc(db,"diamondLinkUids",uid),{subjectHash:hash});});
  await assertFails(write(c)); // incomplete index cannot grant role
  await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await setDoc(doc(db,"diamondLinkSubjects",hash),{uid:"wrong"});});
  await assertFails(write(c)); // mismatched forward link denied
  await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await setDoc(doc(db,"diamondLinkSubjects",hash),{uid,diamondId:"fixture"});});
  await assertSucceeds(write(c));
  await assertFails(getDoc(doc(c.firestore(),"diamondLinkUids",uid)));
  await assertFails(getDoc(doc(c.firestore(),"diamondLinkSubjects",hash)));
  await assertFails(setDoc(doc(c.firestore(),"diamondLinkSubjects",hash),{uid:"wrong"}));
  for(const claims of [{...custom,diamondLoungeOwnerLink:"b".repeat(64)},{...custom,diamondAccountVerified:false},{...custom,identityProvider:"other"},{...custom,firebase:{sign_in_provider:"password"}},{firebase:{sign_in_provider:"custom"}},{...google,email_verified:false}]){
   await assertFails(write(env.authenticatedContext(uid,claims)));
  }
  await assertFails(write(env.authenticatedContext("different-uid",{...custom}),"different-uid"));
  await env.withSecurityRulesDisabled(async ctx=>{await deleteDoc(doc(ctx.firestore(),"diamondLinkUids",uid));});
  await assertFails(write(c)); // revocation immediately removes owner privilege
  await assertSucceeds(write(g)); // Google owner remains unchanged
 }finally{await env.cleanup();}
});
