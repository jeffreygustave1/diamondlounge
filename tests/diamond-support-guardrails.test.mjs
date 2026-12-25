import test from "node:test";
import { applyExactMatchEdits } from "../diamond-support-github-bridge.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const watchdog = read("../watchdog-lounge-mount.mjs");
const watchdogEntry = read("../watchdog.js");
const supportbot = read("../supportbot.js");
const worker = read("../diamond-support-worker.js");
const bridge = read("../diamond-support-github-bridge.js");
const autoMerge = read("../.github/workflows/diamond-support-safe-automerge.yml");

test("Watchdog uses the canonical DiamondChat collector and explicit member-reviewed report", () => {
  const dashboard=read("../dashboard.html");
  assert.match(dashboard,/src="https:\/\/diamondchat\.pages\.dev\/diamond-watchdog\.js"/);
  assert.match(watchdogEntry,/mountLoungeWatchdog\(\{auth,subscribe/);
  assert.match(watchdog,/host\.DiamondWatchdog\.mount/);
  assert.match(watchdog,/createReviewedReportQueue/);
  assert.match(watchdog,/eligible=\(\)=>!!memberUid&&activeUid\(\)===memberUid/);
  assert.match(watchdog,/isMember:eligible/);
  assert.match(watchdog,/hideWhenUnavailable:true/);
  assert.match(watchdog,/monitor\.addLauncher\(radialButton/);
  assert.match(supportbot,/consumeReviewedReport\?\.\(value\)/);
  assert.match(supportbot,/watchdog_report:watchdogReport/);
  assert.doesNotMatch(supportbot,/diamondBrowserErrors|\.getAIReport\?\./);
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

test("repair patch engine applies a unique exact match without mutating its source", async () => {
  const source = "function harmlessFixture() { return 1; }\n";
  const reads = [];
  const result = await applyExactMatchEdits([
    { path: "supportbot.js", find: "return 1", replace: "return 2" }
  ], async path => { reads.push(path); return source; });
  assert.equal(result.get("supportbot.js"), "function harmlessFixture() { return 2; }\n");
  assert.deepEqual(reads, ["supportbot.js"]);
  assert.equal(source, "function harmlessFixture() { return 1; }\n");
});

test("repair patch engine rejects missing, duplicate, and unapproved anchors", async () => {
  const read = async () => "alpha beta alpha";
  await assert.rejects(
    applyExactMatchEdits([{ path: "supportbot.js", find: "missing", replace: "x" }], read),
    /no longer matches/
  );
  await assert.rejects(
    applyExactMatchEdits([{ path: "supportbot.js", find: "alpha", replace: "x" }], read),
    /ambiguous/
  );
  await assert.rejects(
    applyExactMatchEdits([{ path: "index.html", find: "alpha", replace: "x" }], read),
    /Invalid exact-match edit/
  );
});

test("repair patch engine rejects excessive edits and oversized anchors before source reads", async () => {
  let reads = 0;
  const read = async () => { reads++; return "safe anchor"; };
  await assert.rejects(
    applyExactMatchEdits(Array.from({ length: 9 }, () => ({ path: "supportbot.js", find: "safe anchor", replace: "safe" })), read),
    /1–8/
  );
  await assert.rejects(
    applyExactMatchEdits([{ path: "supportbot.js", find: "a".repeat(16001), replace: "x" }], read),
    /Invalid exact-match edit/
  );
  assert.equal(reads, 0);
});


test("DIAMOND assistant and user replies use centralized role-aware actions", () => {
  assert.match(supportbot,/DiamondMessageActions\?\.attach\(stack,\{text,role:"assistant"/);
  assert.match(supportbot,/onRegenerate:actionOptions\.onRegenerate/);
  assert.match(supportbot,/branches\.fork\(row,\{history:priorHistory,sharedHistory:priorSharedHistory\},\(\)=>send\(value,\{regenerate:true\}\)\)/);
  assert.doesNotMatch(supportbot,/actionButton\("Edit"/);
  assert.match(read("../dashboard.html"),/diamondchat\.pages\.dev\/diamond-message-actions\.js/);
});

test("project audits retrieve relevant runtime and styling sources", () => {
  assert.match(supportbot, /inspect\|diagnose\|investigate/);
  assert.match(supportbot, /const auditRequest=/);
  assert.match(supportbot, /"watchdog\.js","firebase\.js","firestore\.rules","storage\.rules","media\.js","supportbot\.js"/);
  assert.match(supportbot, /slice\(0,auditRequest\?14:8\)/);
  assert.match(supportbot, /SAMPLED LINE-NUMBERED SOURCE/);
  assert.match(supportbot, /numberWindow\(0,sourceLines\.length\)/);
});

test("AI audit policy distinguishes inspected evidence from missing files and clean Watchdog sessions", () => {
  assert.match(worker, /REPOSITORY RETRIEVAL STATUS as the authoritative inventory/);
  assert.match(worker, /does not prove that the app has no bugs/);
  assert.match(worker, /CSS can establish styling.*cannot establish whether JavaScript event handlers/s);
  assert.match(worker, /CONFIRMED, POSSIBLE, and NOT VERIFIED/);
  assert.match(worker, /DIAGNOSTIC AUDIT OUTPUT CONTRACT/);
  assert.match(worker, /exact source line or line range/);
  assert.match(worker, /Event-listener counts alone do not prove/);
  assert.match(worker, /hardcoded owner UID or email.*not automatically a vulnerability/s);
  assert.match(worker, /messages\.slice\(-18\)/);
});


test("automatic repair merging is limited to same-repository repair PRs after all checks pass", () => {
  assert.match(autoMerge, /workflow_run:/);
  assert.match(autoMerge, /conclusion == 'success'/);
  assert.match(autoMerge, /diamond-support/);
  assert.match(autoMerge, /pr\.head\?\.repo\?\.id !== pr\.base\?\.repo\?\.id/);
  assert.match(autoMerge, /gh pr checks .*--watch/);
  assert.match(autoMerge, /--match-head-commit/);
  assert.match(autoMerge, /gh pr merge .*--squash/);
  assert.match(autoMerge, /if \[ ! -s \/tmp\/pr-number \]/);
});


test("AI Worker source advertises the audit-evidence build that will be deployed", () => {
  assert.match(worker, /diamond-support-shared-core-v24-canonical-support-2026-12-25/);
});
