import test from "node:test";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,deleteDoc,collection,getDocs} from "firebase/firestore";
const projectId="demo-diamond-link-registry";
const stores=["diamondLinkChallenges","diamondLinkSubjects","diamondLinkUids"];
test("actual Lounge Firestore rules never expose private registry to any client",async()=>{
 const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL("../firestore.rules",import.meta.url),"utf8")}});
 try{
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();for(const store of stores)await assertSucceeds(setDoc(doc(db,store,"synthetic"),{uid:"fixture",subjectHash:"synthetic"}));});
  const clients=[
   env.unauthenticatedContext(),
   env.authenticatedContext("fixture",{firebase:{sign_in_provider:"anonymous"}}),
   env.authenticatedContext("fixture",{firebase:{sign_in_provider:"password"}}),
   env.authenticatedContext("fixture",{firebase:{sign_in_provider:"custom"},identityProvider:"diamond",diamondAccountVerified:true,diamondSub:"synthetic"}),
   env.authenticatedContext("other",{firebase:{sign_in_provider:"google.com"}})
  ];
  for(const client of clients){const db=client.firestore();for(const store of stores){
   await assertFails(getDoc(doc(db,store,"synthetic")));
   await assertFails(getDocs(collection(db,store)));
   await assertFails(setDoc(doc(db,store,"new"),{uid:"fixture"}));
   await assertFails(setDoc(doc(db,store,"synthetic"),{uid:"other"}));
   await assertFails(deleteDoc(doc(db,store,"synthetic")));
  }}
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();for(const store of stores){await assertSucceeds(getDoc(doc(db,store,"synthetic")));await assertSucceeds(deleteDoc(doc(db,store,"synthetic")));}});
 }finally{await env.cleanup();}
});
