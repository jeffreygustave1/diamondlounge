import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import vm from "node:vm";
const source=readFileSync(new URL("../watch-feature-youtube-v1.js",import.meta.url),"utf8");
const from=source.indexOf("  function validVideoId"),to=source.indexOf("  function renderYoutubeLauncher",from);
function simulation({guest=false,connected=true,writeFails=false}={}){
 const writes=[],removals=[],statuses=[],renders=[],activityData=new Map(),localActivityData=new Map(),remoteVideoData=new Map(),activityCards=new Map(),localActivityIds=new Set();
 const user={uid:"u1",displayName:"Member",isAnonymous:guest},auth={currentUser:user};
 const ctx={user,auth,voice:{connected,roomId:"room1"},db:{},activityData,localActivityData,remoteVideoData,activityCards,localActivityIds,activeVoiceUids:new Set(["u1"]),ownShared:false,ownVideoId:null,ownUrl:"",
 setDoc:async(path,data)=>{writes.push({path,data});if(writeFails)throw Error("denied")},deleteDoc:async path=>removals.push(path),doc:(_db,...parts)=>parts.join("/"),
 renderVoiceActivity:(id,data)=>{renders.push({id,data});if(!activityCards.has(id))activityCards.set(id,{uid:data.uid,tile:{remove(){}}})},currentStage:()=>({}),window:{},requestAnimationFrame:fn=>fn(),setTimeout:()=>0,hide(){},mountOwnTile(){},refreshWatchStage(){},disposeWatchTile:entry=>entry?.tile?.remove(),setStatus:msg=>statuses.push(msg),console:{error(){}},Date,URLSearchParams};
 vm.createContext(ctx);vm.runInContext(source.slice(from,to),ctx);return {...ctx,writes,removals,statuses,renders};
}
test("stable independent source/scope IDs; private never changes a shared room record",async()=>{
 const x=simulation(),video={videoId:"A1234567890",title:"Synthetic video metadata"};
 assert.equal(await x.deployActivityLink("video",true,video),true);assert.equal(await x.deployActivityLink("music",true),true);assert.equal(await x.deployActivityLink("video",false,video),true);assert.equal(await x.deployActivityLink("music",false),true);assert.equal(await x.deployActivityLink("shared-video",false,video),true);
 assert.deepEqual(x.writes.map(x=>x.path),["voiceRooms/room1/watch/state/activities/u1_video","voiceRooms/room1/watch/state/activities/u1_music"]);assert.equal(x.removals.length,0);
 assert.deepEqual([...x.activityCards.keys()].sort(),["u1_local_music","u1_local_shared-video","u1_local_video","u1_music","u1_video"]);
 assert.equal(await x.deployActivityLink("video",true),true);assert.equal(x.writes.length,2,"empty redeploy keeps selected link");assert.equal(x.activityData.get("u1_video").videoId,video.videoId);
 assert.equal(await x.removeActivity("u1_local_music",x.localActivityData.get("u1_local_music")),true);assert.equal(x.removals.length,0);assert.ok(x.activityData.has("u1_music"));
});
test("shared video pending placeholder remains private until link is selected",async()=>{
 const x=simulation();assert.equal(await x.deployActivityLink("shared-video",true),true);const pending=x.localActivityData.get("u1_shared-video");assert.equal(pending.localOnly,true);assert.equal(pending.pendingShare,true);assert.equal(x.writes.length,0);
 const node=x.activityCards.get("u1_shared-video");assert.equal(await x.deployActivityLink("shared-video",true,{videoId:"A1234567890",title:"Synthetic link"}),true);assert.equal(x.writes[0].path,"voiceRooms/room1/watch/state/videos/u1");assert.equal(x.writes[0].data.action,"pause");assert.equal(x.localActivityData.has("u1_shared-video"),false);assert.equal(x.activityCards.get("u1_shared-video"),node);
});
test("guest only personal scope; disconnected or mismatched session and failed write denied",async()=>{
 const g=simulation({guest:true});for(const sourceType of ["video","music","shared-video"]){assert.equal(await g.deployActivityLink(sourceType,true),false);assert.equal(await g.deployActivityLink(sourceType,false),true);}assert.equal(g.writes.length,0);assert.equal(g.removals.length,0);
 const d=simulation({connected:false});assert.equal(await d.deployActivityLink("video",false),false);const u=simulation();u.auth.currentUser={uid:"other"};assert.equal(await u.deployActivityLink("video",true),false);const f=simulation({writeFails:true});assert.equal(await f.deployActivityLink("music",true),false);assert.equal(f.activityCards.size,0);
});
test("official search/link URLs only; no external embeds, player API or stream requests",()=>{
 const x=simulation();assert.equal(x.youtubeOfficialUrl("A1234567890"),"https://www.youtube.com/watch?v=A1234567890");assert.equal(x.youtubeOfficialUrl("A1234567890","music"),"https://music.youtube.com/watch?v=A1234567890");assert.equal(x.youtubeOfficialUrl("https://example.com"),"https://www.youtube.com/");assert.equal(x.officialSearchUrl("test song","music"),"https://music.youtube.com/search?q=test+song");assert.equal(x.officialSearchUrl("test video"),"https://www.youtube.com/results?search_query=test+video");
 assert.doesNotMatch(source,/createElement\(["'](?:iframe|audio|video)["']\)|youtube\.com\/embed\/|iframe_api|new window\.YT|invidious\.\w/i);assert.match(source,/Link only, not synchronized playback/);
});
