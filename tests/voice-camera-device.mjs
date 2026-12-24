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
