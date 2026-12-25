import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../../",import.meta.url);
const src=await readFile(new URL("lounge-account-link-settings.js",root),"utf8");
const {diamondMethodState}=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
test("verified account is shown, guest/unlinked is truthful",()=>{assert.equal(diamondMethodState("abc@Diamond.com").linked,true);assert.equal(diamondMethodState("").linked,false);assert.match(diamondMethodState("").description,/not enabled yet/);});
test("settings styles and route are scoped; new action starts disabled",async()=>{const [html,dash,css]=await Promise.all(["account-linking.html","dashboard.html","account-linking.css"].map(x=>readFile(new URL(x,root),"utf8")));assert.match(html,/id="linkDiamond" disabled/);assert.match(html,/class="dl-linked-methods-action" href="dashboard.html"/);assert.match(dash,/class="dl-linked-methods-action" href="account-linking.html"/);assert.doesNotMatch(html,/#7775/);assert.match(css,/focus-visible/);assert.match(css,/rgba\(217,190,141,\.045\)/);});
