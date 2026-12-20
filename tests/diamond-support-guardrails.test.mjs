import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const watchdog = read("../watchdog.js");
const supportbot = read("../supportbot.js");
const worker = read("../diamond-support-worker.js");
const bridge = read("../diamond-support-github-bridge.js");

test("Watchdog preserves safe same-origin source paths for diagnostics", () => {
  assert.match(watchdog, /parsed\.origin===location\.origin\?parsed\.pathname/);
  assert.match(watchdog, /"file","filename"/);
  assert.match(watchdog, /\["url","src","href","requestUrl","resourceUrl","file","filename"\]/);
});

test("source tracing rejects external, ambiguous, and out-of-range mappings", () => {
  assert.match(supportbot, /parsed\.origin!==location\.origin/);
  assert.match(supportbot, /matches\.length!==1/);
  assert.match(supportbot, /traceLine>lines\.length/);
  assert.match(supportbot, /ERROR-LOCATION SOURCE EXCERPT/);
});

test("repair context references remain bounded and explicitly heuristic", () => {
  assert.match(supportbot, /full\.length<=500000/);
  assert.match(supportbot, /refs\.length>=10/);
  assert.match(supportbot, /static identifier\/callback references \(heuristic, not a complete call graph\)/);
  assert.match(supportbot, /REPAIR CONTEXT CROSS-REFERENCES/);
});

test("AI instructions require source verification before trusting reference matches", () => {
  assert.match(worker, /Repair-context cross-reference rules:/);
  assert.match(worker, /static heuristic only/);
  assert.match(worker, /do not propose a repair based only on a reference hit/i);
  assert.match(worker, /request that specific file or retrieve it/);
});

test("repair UI accepts only bounded exact-match edits on approved paths", () => {
  assert.match(supportbot, /if\(!edits\|\|edits\.length<1\|\|edits\.length>8\)return false/);
  assert.match(supportbot, /DIAMOND_REPAIR_PATHS\.has\(e\.path\)/);
  assert.match(supportbot, /typeof e\.find!=="string"/);
  assert.match(supportbot, /typeof e\.replace!=="string"/);
});

test("repair bridge rejects full-file payloads and limits edit count", () => {
  assert.match(bridge, /!Array\.isArray\(d\.edits\)\|\|"files" in d/);
  assert.match(bridge, /d\.edits\.length<1\|\|d\.edits\.length>MAX_EDITS/);
  assert.match(bridge, /if\(typeof path!=="string"\|\|!ALLOWED\.has\(path\)/);
});

test("repair bridge requires each exact-match anchor to occur exactly once", () => {
  assert.match(bridge, /const first=current\.indexOf\(find\)/);
  assert.match(bridge, /if\(first<0\)/);
  assert.match(bridge, /current\.indexOf\(find,first\+find\.length\)>=0/);
});

test("repair bridge pins source reads to the branch base commit", () => {
  assert.match(bridge, /ref=\"\+base\.object\.sha/);
  assert.match(bridge, /refs\/heads\/\"\+branch,sha:base\.object\.sha/);
});
