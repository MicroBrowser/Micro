import test from "node:test";
import assert from "node:assert/strict";
import {readNight,warmth} from "../src/browser/night.ts";
import {readFileSync} from "node:fs";
import vm from "node:vm";

test("night light is opt-in and validates persisted times and intensity",()=>{
  assert.equal(warmth(readNight(),new Date()),0);
  assert.deepEqual(readNight({start:"24:10",end:"00:60",strength:300}),{mode:"off",start:"21:00",end:"07:00",strength:35});
  assert.equal(warmth(readNight({mode:"on",strength:5}),new Date()),5);
});
test("local schedules include the start and exclude the end across midnight",()=>{
  const at=(hour,minute=0,n={})=>warmth(readNight({mode:"schedule",...n}),new Date(2026,0,2,hour,minute));
  assert.equal(at(20,59),0);assert.equal(at(21),16);assert.equal(at(6,59),16);assert.equal(at(7),0);
  assert.equal(at(12,0,{start:"08:00",end:"15:00"}),16);
  assert.equal(at(12,0,{start:"08:00",end:"08:00"}),0);
});
test("page tint never stacks and is removed when disabled",()=>{
  const source=readFileSync("src-tauri/src/engine/night.js","utf8");
  const nodes=new Set();
  const document={documentElement:{append:n=>nodes.add(n)},createElement:()=>({style:{},setAttribute(){},remove(){nodes.delete(this)}})};
  const run=v=>vm.runInNewContext(source.replaceAll("WARMTH",String(v)),{document});
  run(12);run(18);assert.equal(nodes.size,1);
  assert.match([...nodes][0].style.cssText,/pointer-events:none/);
  run(0);assert.equal(nodes.size,0);
});
