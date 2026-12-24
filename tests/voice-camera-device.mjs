import test from "node:test";
import assert from "node:assert/strict";
import {cameraConstraint,listCameras,replaceCameraSenders} from "../voice-camera-device.mjs";
test("real enumerated video cameras only; mobile facing choices; no camera capture",async()=>{
 let captured=0;const md={enumerateDevices:async()=>[{kind:"audioinput",deviceId:"mic"},{kind:"videoinput",deviceId:"a",label:"Face camera"},{kind:"videoinput",deviceId:"b",label:""},{kind:"videoinput",deviceId:"",label:""}],getUserMedia:()=>captured++};
 assert.deepEqual((await listCameras(md,false)).map(x=>x.label),["Default camera","Face camera","Camera 2"]);
 assert.deepEqual((await listCameras(md,true)).map(x=>x.label).slice(0,3),["Default camera","Front camera","Rear camera"]);
 assert.equal(captured,0);assert.deepEqual(cameraConstraint({facingMode:"environment"}),{facingMode:{exact:"environment"}});assert.deepEqual(cameraConstraint({deviceId:"a"}),{deviceId:{exact:"a"}});assert.equal(cameraConstraint({}),true);
});
test("replace camera senders only; scope kept and new peers included",async()=>{
 const old={id:"old"},next={id:"next"},stream={id:"stream"},oldStream={id:"oldStream"};
 const make=()=>({track:old,async replaceTrack(t){this.track=t},setStreams(s){this.stream=s}});
 const a=make(),b=make(),mic=make(),screen=make(); let reads=0;
 await replaceCameraSenders({senders:()=>++reads===1?[a]:[a,b],track:next,stream,previousTrack:old,previousStream:oldStream});
 assert.equal(a.track,next);assert.equal(b.track,next);assert.equal(a.stream,stream);assert.equal(mic.track,old);assert.equal(screen.track,old);
});
test("failed device sender replacement restores every successful sender",async()=>{
 const old={id:"old"},next={id:"next"},stream={id:"stream"},oldStream={id:"oldStream"};
 const good={track:old,async replaceTrack(t){this.track=t},setStreams(s){this.stream=s}};
 const bad={track:old,async replaceTrack(t){if(t===next)throw Error("Device failure");this.track=t}};
 await assert.rejects(replaceCameraSenders({senders:()=>[good,bad],track:next,stream,previousTrack:old,previousStream:oldStream}),/Device failure/);
 assert.equal(good.track,old);assert.equal(good.stream,oldStream);assert.equal(bad.track,old);
});
test("room departure aborts switching",async()=>{
 const sender={async replaceTrack(){assert.fail("No camera replacement after departure")}};
 await assert.rejects(replaceCameraSenders({senders:()=>[sender],track:{},valid:()=>false}),/room changed/);
});

import {readFileSync} from "node:fs";
function fixture(){
 const source=readFileSync("voice.js","utf8"),start=source.indexOf("let preferredCamera=null;"),end=source.indexOf("/* ==========================================\n   STOP SCREEN SHARING",start);
 const actual=source.slice(start,end);
 const build=new Function("cameraConstraint","replaceCameraSenders",`
 let cameraStream=null,roomId="fixture",localStream={id:"mic"},cameraOn=false,cameraButton=null;
 const tracks=[],requests=[],sender={track:null,async replaceTrack(t){this.track=t},setStreams(){}},screen={track:{id:"screen"}};
 const peers=new Map([["first",{videoSenders:{camera:sender,screen}}]]);
 let blocked=false;
 const navigator={mediaDevices:{getUserMedia:async constraints=>{requests.push(constraints);if(blocked)throw Error("Permission denied");const track={id:tracks.length,stopped:false,stop(){this.stopped=true},addEventListener(){}};tracks.push(track);return {getVideoTracks:()=>[track],getTracks:()=>[track]};}}};
 const syncLocalVoiceCameraPreview=()=>{},setPressed=()=>{},setButtonLabel=()=>{},publishVoiceUiState=()=>{},setStatus=()=>{},refreshPresenceFlags=async()=>{};
 `+actual+`
 return {toggleCamera,selectCamera,requests,tracks,sender,screen,get current(){return cameraStream?.getVideoTracks()[0]},get cameraOn(){return cameraOn},block(){blocked=true}};
 `);
 return build(cameraConstraint,replaceCameraSenders);
}
test("actual voice.js off-state choice never captures; explicit tap starts chosen camera; active switch updates camera only",async()=>{
 const f=fixture();await f.selectCamera({facingMode:"user"});assert.equal(f.requests.length,0);
 await f.toggleCamera();assert.equal(f.cameraOn,true);assert.deepEqual(f.requests[0],{audio:false,video:{facingMode:{exact:"user"}}});
 const old=f.current;await f.selectCamera({deviceId:"usb"});assert.deepEqual(f.requests[1],{audio:false,video:{deviceId:{exact:"usb"}}});assert.equal(old.stopped,true);assert.equal(f.sender.track,f.current);assert.equal(f.screen.track.id,"screen");
 const active=f.current;f.block();await assert.rejects(f.selectCamera({deviceId:"missing"}),/Permission denied/);assert.equal(f.current,active);assert.equal(active.stopped,false);assert.equal(f.sender.track,active);
 await f.toggleCamera();assert.equal(f.cameraOn,false);assert.equal(active.stopped,true);assert.equal(f.sender.track,null);
});
