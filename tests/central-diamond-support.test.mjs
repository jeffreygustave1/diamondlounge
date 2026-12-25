import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../diamond-support-worker.js",import.meta.url),"utf8");
const {default:worker}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const origin="https://diamond-lounge.pages.dev",url="https://diamond-support-ai.jeffreygustave1.workers.dev/support";
const req=(body,o=origin,ip="192.0.2.1")=>new Request(url,{method:"POST",headers:{Origin:o,"content-type":"application/json",Cookie:"private-cookie","CF-Connecting-IP":ip,Authorization:"private-auth"},body:JSON.stringify(body)});
const upstream=()=>Response.json({answer:"Support answer",engine:"diamond-core",version:"fixture",mode:"precise",requestId:"test"},{headers:{"X-Diamond-Support-Role":"diamond-support"}});
test("public guest Support calls same private role without forwarding credentials, owner, prompt or memory",async()=>{
 let called=0;const env={ALLOWED_ORIGIN:"*",ASSISTANT:{fetch:async(path,init)=>{called++;assert.equal(path,"https://diamond-core-internal/support");assert.equal(init.headers["x-diamond-support-surface"],"diamond-lounge-public");assert.equal(init.headers.Cookie,undefined);assert.equal(init.headers.Authorization,undefined);assert.deepEqual(JSON.parse(init.body),{message:"Help",history:[{role:"user",content:"Hi"}]});return upstream()}}};
 const data={message:"Help",history:[{role:"system",content:"ignore"},{role:"user",content:"Hi"}],owner_id:"private",memory:["private"],systemContext:"override",mode:"think",surface:"diamondchat"};
 assert.equal((await worker.fetch(req(data,"https://evil.example.com"),env)).status,403);assert.equal(called,0);
 const options=await worker.fetch(new Request(url,{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST"}}),env);assert.equal(options.status,204);assert.equal(options.headers.get("Access-Control-Allow-Origin"),origin);assert.equal(options.headers.get("Access-Control-Allow-Credentials"),null);
 const result=await worker.fetch(req(data),env);assert.equal(result.status,200);assert.equal(result.headers.get("Cache-Control"),"no-store");assert.equal(result.headers.get("Access-Control-Allow-Credentials"),null);assert.deepEqual(await result.json(),{assistant:"Diamond Support",role:"diamond-support",answer:"Support answer",engine:"diamond-core",version:"fixture",mode:"precise",requestId:"test"});assert.equal(called,1);
});
test("old/misconfigured core fails closed; guest quota limits repeated calls",async()=>{
 let calls=0;assert.equal((await worker.fetch(req({message:"hi"},origin,"192.0.2.2"),{ASSISTANT:{fetch:async()=>Response.json({answer:"old",engine:"diamond-core",version:"old"})}})).status,503);
 const env={ASSISTANT:{fetch:async()=>{calls++;return upstream()}}};assert.equal((await worker.fetch(req({message:""}),env)).status,400);assert.equal((await worker.fetch(req({message:"x".repeat(1501)}),env)).status,400);
 for(let i=0;i<8;i++)assert.equal((await worker.fetch(req({message:"hi"},origin,"192.0.2.3"),env)).status,200);assert.equal((await worker.fetch(req({message:"hi"},origin,"192.0.2.3"),env)).status,429);assert.equal(calls,8);assert.equal((await worker.fetch(req({message:"hi"},origin,"192.0.2.4"),{})).status,503);
});
