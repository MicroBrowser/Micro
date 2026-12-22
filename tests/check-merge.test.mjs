import assert from "node:assert/strict";
import test from "node:test";
import {testedRun} from "../.github/scripts/check-merge.mjs";

const repo = "example/browser";
const tree = "a".repeat(40);
const head = "b".repeat(40);
const merge = "c".repeat(40);
const parents = ["d".repeat(40), head];

function lookup({run, candidateTree = tree, cache = true, engine = "success"} = {}) {
  return testedRun(repo, parents, tree, path => {
    switch (path) {
      case "actions/workflows/ci.yml/runs?event=pull_request&status=success&head_sha=" + head:
        return {workflow_runs:[{
          id: 7, head_sha:head, head_repository:{full_name:repo}, event:"pull_request",
          display_title:"PR #15 / " + merge, conclusion:"success", ...run,
        }]};
      case "git/commits/" + merge:
        return {tree:{sha:candidateTree}};
      case "actions/runs/7/jobs":
        return {jobs:[{name:"shell",conclusion:"success"},{name:"engine",conclusion:engine}]};
      case "actions/caches?ref=refs%2Fheads%2Fmain&key=micro-rust":
        return {total_count: Number(cache)};
      default:
        assert.fail("Unexpected GitHub request: " + path);
    }
  });
}

test("an identical successful PR with a warm main cache can reuse Windows checks",()=>{
  assert.equal(lookup(),7);
});

test("recheck direct pushes, different trees, cold caches and skipped jobs",()=>{
  assert.equal(testedRun(repo,[head],tree,()=>assert.fail()),undefined);
  for(const options of [{candidateTree:head},{cache:false},{engine:"skipped"},{engine:"failure"}])
    assert.equal(lookup(options),undefined);
});

test("a fork, unrelated run or missing merge SHA cannot authorize reuse",()=>{
  for(const run of [{head_repository:null},{head_repository:{full_name:"another/fork"}},
    {event:"push"},{head_sha:merge},{conclusion:"cancelled"},{display_title:"Old workflow"}])
    assert.equal(lookup({run}),undefined);
});
