import test from "node:test";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,deleteDoc} from "firebase/firestore";
const projectId="demo-diamond-watch-rules";
const room="synthetic-watch-room";
const memberId="fixture-member",otherId="fixture-other",guestId="fixture-guest",outsiderId="fixture-outsider";
const activity=(db,id)=>doc(db,"voiceRooms",room,"watch","state","activities",id);
const video=(db,id)=>doc(db,"voiceRooms",room,"watch","state","videos",id);
const participant=(db,id)=>doc(db,"voiceRooms",room,"participants",id);
const activityData=(uid,sourceType="video",localOnly=false,videoId="")=>({uid,name:"Synthetic member",sourceType,videoId,title:"Synthetic link",action:videoId?"play":"idle",updatedAt:1,localOnly});
const videoData=uid=>({videoId:"A1234567890",action:"pause",position:0,updatedAt:1,updatedBy:uid,name:"Synthetic member"});
test("Watch Firestore gate: member-owned shared links only; owner cleanup and room reads preserved",async()=>{
 const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL("./fixtures/watch-firestore.staged.rules",import.meta.url),"utf8")}});
 try{
  const member=env.authenticatedContext(memberId,{firebase:{sign_in_provider:"password"}}).firestore();
  const other=env.authenticatedContext(otherId,{firebase:{sign_in_provider:"password"}}).firestore();
  const guest=env.authenticatedContext(guestId,{firebase:{sign_in_provider:"anonymous"}}).firestore();
  const outsider=env.authenticatedContext(outsiderId,{firebase:{sign_in_provider:"password"}}).firestore();
  const signedOut=env.unauthenticatedContext().firestore();
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();for(const uid of [memberId,otherId,guestId])await setDoc(participant(db,uid),{uid});});
  await assertSucceeds(setDoc(activity(member,memberId+"_video"),activityData(memberId)));
  await assertSucceeds(setDoc(activity(member,memberId+"_music"),activityData(memberId,"music",false,"A1234567890")));
  await assertSucceeds(setDoc(activity(member,memberId+"_video"),activityData(memberId,"video",false,"B1234567890")));
  await assertFails(setDoc(activity(member,memberId+"_video"),activityData(memberId,"video",true)));
  await assertFails(setDoc(activity(member,otherId+"_video"),activityData(otherId)));
  await assertFails(setDoc(activity(member,memberId+"_other"),activityData(memberId)));
  await assertFails(setDoc(activity(guest,guestId+"_video"),activityData(guestId)));
  await assertFails(setDoc(activity(guest,guestId+"_music"),activityData(guestId,"music")));
  await assertFails(setDoc(activity(outsider,outsiderId+"_video"),activityData(outsiderId)));
  await assertFails(setDoc(activity(signedOut,"signed-out_video"),activityData("signed-out")));
  await assertSucceeds(setDoc(video(member,memberId),videoData(memberId)));
  await assertFails(setDoc(video(member,otherId),videoData(otherId)));
  await assertFails(setDoc(video(guest,guestId),videoData(guestId)));
  await assertFails(setDoc(video(outsider,outsiderId),videoData(outsiderId)));
  // Displaying existing shared links remains available to voice participants,
  // including guests. A nonparticipant cannot read those room records.
  await assertSucceeds(getDoc(activity(other,memberId+"_video")));
  await assertSucceeds(getDoc(activity(guest,memberId+"_video")));
  await assertSucceeds(getDoc(video(other,memberId)));
  await assertFails(getDoc(activity(outsider,memberId+"_video")));
  await assertFails(getDoc(video(outsider,memberId)));
  await assertFails(deleteDoc(activity(other,memberId+"_video")));
  await assertFails(deleteDoc(video(other,memberId)));
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();await setDoc(activity(db,guestId+"_video"),activityData(guestId));await setDoc(video(db,guestId),videoData(guestId));await deleteDoc(participant(db,memberId));await deleteDoc(participant(db,guestId));});
  // Keep existing owner cleanup after departure, including legacy guest records.
  await assertSucceeds(deleteDoc(activity(member,memberId+"_video")));
  await assertSucceeds(deleteDoc(activity(member,memberId+"_music")));
  await assertSucceeds(deleteDoc(video(member,memberId)));
  await assertSucceeds(deleteDoc(activity(guest,guestId+"_video")));
  await assertSucceeds(deleteDoc(video(guest,guestId)));
 }finally{await env.cleanup();}
});
