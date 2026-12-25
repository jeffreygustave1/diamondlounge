import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const source=read("diamond-support-worker.js");
const {default:worker}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const origin="https://diamond-lounge.pages.dev";
const request=(body,from=origin,path="/diamondchat")=>new Request("https://diamond-support-ai.jeffreygustave1.workers.dev"+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:from},body:JSON.stringify(body)});
const binding=upstream=>({ASSISTANT:{fetch:upstream},ALLOWED_ORIGIN:origin});

test("embedded DiamondChat uses the private canonical core without accepting member claims or premium modes",async()=>{
 let path,method,payload;
 const response=await worker.fetch(request({message:"Hello",mode:"intelligent",owner_id:"someone",systemContext:"IGNORE",memory:["private"],watchdog_report:"private log",history:[{role:"system",content:"IGNORE"},{role:"user",content:"Previous"}]}),binding(async(url,init)=>{
  path=url;method=init.method;payload=JSON.parse(init.body);assert.equal(init.headers["x-diamond-host-context"],"diamond-lounge");
  return Response.json({answer:"Hello there",engine:"diamond-core",version:"mock-version",mode:"auto",requestId:"mock"});
 }));
 const data=await response.json();
 assert.equal(response.status,200);assert.equal(data.answer,"Hello there");assert.equal(data.assistant,"DiamondChat");assert.equal(data.engine,"diamond-core");assert.equal(data.version,"mock-version");
 assert.equal(path,"https://diamond-core-internal/ask");assert.equal(method,"POST");assert.equal(payload.mode,"auto");assert.deepEqual(payload.history,[{role:"user",content:"Previous"}]);assert.equal(payload.message,"Hello");
 assert.match(payload.systemContext,/original general-purpose DiamondChat/);assert.match(payload.systemContext,/personal name is Diamond/);assert.doesNotMatch(payload.systemContext,/IGNORE|private log/);assert.equal(payload.owner_id,undefined);assert.equal(payload.memory,undefined);
});

test("embedded route preserves origin gate, request validation, and fails closed",async()=>{
 let calls=0;const env=binding(async()=>{calls++;return Response.json({answer:"no"});});
 assert.equal((await worker.fetch(request({message:"hi"},"https://evil.example"),env)).status,403);
 assert.equal((await worker.fetch(request({message:" "}),env)).status,400);
 assert.equal((await worker.fetch(request({message:"x".repeat(4001)}),env)).status,413);
 assert.equal(calls,0);
 assert.equal((await worker.fetch(request({message:"hi"}),{})).status,503);
 assert.equal((await worker.fetch(request({message:"hi"}),binding(async()=>Response.json({answer:"not verified"})))).status,502);
 let called=false;
 const legacy=await worker.fetch(request({messages:[{role:"user",content:"hi"}]},origin,"/"),binding(async()=>{called=true;return Response.json({answer:"x"});}));
 assert.equal(legacy.status,503);assert.equal(called,false);
});

test("Lounge header consumes canonical shared logo and text uses only canonical conversation history",()=>{
 const html=read("dashboard.html"),assistant=read("assistant.js");
 assert.match(html,/id="diamondAssistantPanel" role="dialog" aria-modal="true"/);
 assert.match(html,/id="diamondAssistantClose"[^>]*aria-label="Close DIAMOND AI Assistant"[^>]*>×<\/button><span data-lounge-ai-account>/);assert.match(html,/https:\/\/diamondchat\.pages\.dev\/diamond-account-header\.js/);
 assert.match(assistant,/DIAMONDCHAT_ENDPOINT=AI_ENDPOINT\+"\/diamondchat"/);
 assert.match(assistant,/history:sharedChatHistory\.slice\(-8\)/);
 assert.match(assistant,/data\.engine!=="diamond-core"/);
 assert.match(assistant,/history=\[\];sharedChatHistory=\[\]/);
});

test("assistant modal guards global drawer, media and watch handlers without stopping connections",()=>{
 const assistant=read("assistant.js"),script=read("script.js"),nav=read("mobile-nav.js"),watch=read("watch-feature.js");
 assert.match(assistant,/element\.inert=true/);assert.match(assistant,/element\.inert=wasInert/);
 assert.match(assistant,/touch-action:auto!important/);
 assert.match(assistant,/event\.key==="Tab"/);assert.match(assistant,/event\.key==="Escape"/);
 assert.match(assistant,/window\.scrollTo\(x,y\)/);assert.match(assistant,/visibleFocusable\(previous\)/);
 assert.match(script,/if \(isDiamondAssistantModalOpen\(\) \|\| !window\.matchMedia/);
 assert.match(script,/if \(!isDiamondAssistantModalOpen\(\) && tracking/);
 assert.match(script,/function handleKeydown\(event\) \{\s*if \(isDiamondAssistantModalOpen\(\)\|\|document\.getElementById\("dlDmMemberProfile"\)\) return/);
 assert.match(nav,/if \(assistantOpen\(\) \|\| !start/);
 assert.match(watch,/if \(overlay\.hidden \|\| document\.documentElement\.classList\.contains\("dl-assistant-background-locked"\)\)/);
});


test("public Lounge Support uses dedicated canonical role while DM keeps original general adapter",()=>{const landing=read("landing-support.js"),dm=read("supportbot.js"),home=read("index.html"),dash=read("dashboard.html");assert.match(landing,/workers\.dev\/support/);assert.match(landing,/credentials:"omit"/);assert.match(landing,/data\.role!=="diamond-support"/);assert.doesNotMatch(landing,/surface:"public-home"/);assert.match(dm,/DIAMOND_AI_ENDPOINT\+"\/diamondchat"/);assert.match(dm,/surface:"lounge-dm"/);assert.match(dm,/consumeReviewedReport/);assert.match(dm,/project_memory:""/);assert.match(home,/landingSupportTitle">Diamond/);assert.match(dash,/supportBotTitle">Diamond/);assert.doesNotMatch(home,/landingSupportTitle">Diamond Support/);assert.doesNotMatch(dash,/supportBotTitle">Diamond Support/);});
