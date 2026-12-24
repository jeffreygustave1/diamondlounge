import test from "node:test";
import assert from "node:assert/strict";
import {WATCHDOG_MARKER,createReviewedReportQueue} from "../watchdog-review.mjs";
const report=JSON.stringify({schema:"diamond-watchdog-local-v1",recent_events:[{type:"javascript-error"}]});
test("report can only be consumed once from explicitly marked support draft",()=>{
 let uid="a";const q=createReviewedReportQueue({getUid:()=>uid});
 assert.equal(q.consume(WATCHDOG_MARKER),"");
 assert.equal(q.prepare(report),true);
 assert.equal(q.consume("ordinary support request"),"");
 assert.equal(q.consume(WATCHDOG_MARKER),"");
 assert.equal(q.prepare(report),true);
 assert.equal(JSON.parse(q.consume(WATCHDOG_MARKER)).recent_events[0].type,"javascript-error");
 assert.equal(q.consume(WATCHDOG_MARKER),"");
});
test("guest, account switching, expiration, and clearing deny diagnostic transfer",()=>{
 let uid="",now=0;const q=createReviewedReportQueue({getUid:()=>uid,now:()=>now});
 assert.equal(q.prepare(report),false);uid="a";q.prepare(report);uid="b";
 assert.equal(q.consume(WATCHDOG_MARKER),"");q.prepare(report);now=10*60*1000+1;
 assert.equal(q.consume(WATCHDOG_MARKER),"");q.prepare(report);q.clear();assert.equal(q.consume(WATCHDOG_MARKER),"");
});
test("bounded report remains valid JSON, and unrelated/invalid inputs are rejected",()=>{
 const q=createReviewedReportQueue({getUid:()=>"a"});
 assert.equal(q.prepare("not JSON"),false);
 assert.equal(q.prepare(JSON.stringify({schema:"unknown",recent_events:[]})),false);
 const events=Array.from({length:80},(_,i)=>({type:"http-failure",status:503,time:new Date(0).toISOString(),duration_ms:12345,resource:"script",outcome:"response-error",index:i}));
 assert.equal(q.prepare(JSON.stringify({schema:"diamond-watchdog-local-v1",recent_events:events,event_count:80})),true);
 const str=q.consume(WATCHDOG_MARKER);assert.ok(str.length<=5900);
 const parsed=JSON.parse(str);assert.equal(parsed.recent_events.at(-1).index,79);
 assert.equal(parsed.included_event_count,parsed.recent_events.length);assert.equal(parsed.event_count,80);
});
