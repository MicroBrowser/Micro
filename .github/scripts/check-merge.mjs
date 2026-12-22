import {execFileSync} from "node:child_process";
import {appendFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

// A PR's head alone cannot prove what was tested against its base branch.
export function testedRun(repo, parents, tree, api) {
  if (parents.length !== 2 || !/^[0-9a-f]{40}$/.test(tree)) return;
  const head = parents[1];
  const {workflow_runs: runs} = api(
    "actions/workflows/ci.yml/runs?event=pull_request&status=success&head_sha=" + head
  );
  for (const run of runs.slice(0, 5)) {
    if (run.head_repository?.full_name !== repo || run.head_sha !== head ||
        run.event !== "pull_request" || run.conclusion !== "success") continue;
    const sha = /^PR #\d+ \/ ([0-9a-f]{40})$/.exec(run.display_title)?.[1];
    if (!sha || api("git/commits/" + sha).tree.sha !== tree) continue;

    // Check actual jobs as a skipped job can still give the workflow a green status.
    const {jobs} = api("actions/runs/" + run.id + "/jobs");
    if (!["shell", "engine"].every(name =>
      jobs.some(job => job.name === name && job.conclusion === "success"))) continue;

    // A PR cache cannot seed main. Rebuild when the shared cache is cold.
    const caches = api("actions/caches?ref=refs%2Fheads%2Fmain&key=micro-rust");
    if (caches.total_count > 0) return run.id;
  }
}

function checkMerge() {
  const repo = process.env.GITHUB_REPOSITORY;
  const git = (...args) => execFileSync("git", args, {encoding:"utf8"}).trim();
  const parents = git("show", "-s", "--format=%P", "HEAD").split(" ");
  if (parents.length !== 2) return;
  if (git("diff", "--name-only", parents[0], "HEAD", "--",
    ".github/", "src-tauri/Cargo.lock", "src-tauri/Cargo.toml", "pnpm-lock.yaml", "package.json")) return;

  return testedRun(repo, parents, git("rev-parse", "HEAD^{tree}"), path =>
    JSON.parse(execFileSync("gh", ["api", "repos/" + repo + "/" + path], {
      encoding:"utf8", timeout:10000, maxBuffer:4*1024*1024,
    })));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const id = checkMerge();
    if (id) {
      console.log("Reusing successful Windows checks from Actions run " + id);
      appendFileSync(process.env.GITHUB_OUTPUT, "reuse=true\n");
    } else console.log("Running Windows checks.");
  } catch {
    console.log("Could not verify a matching PR and cache. Running Windows checks.");
  }
}
