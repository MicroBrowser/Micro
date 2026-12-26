# Branches and releases

1. Fetch origin and inspect the working tree. Start feature and fix branches from current `origin/dev`. Preserve unrelated edits. Target `dev` for app PRs. Never push directly to either protected branch.
2. Run focused checks locally. Require green shell and engine checks before merging. Resolve review threads. Use a merge commit for promotions between long-lived branches.
3. A push to dev packages Micro Dev with isolated Windows registration and profiles. Download the unsigned Actions artifact for testing. Install subsequent dev builds manually. To test packaging before merging, include `[test installer]` in the dev PR title.
4. For shared workflow or agent instructions, promote only those commits to main via PR. If dev has unreleased app changes, branch from main and cherry-pick only the workflow commits. Bring main-only fixes back to dev via PR. Start emergency production fixes from main.
5. Only prepare a public release when requested. Review the complete dev-to-main diff, version, changelog and upgrade path. For a major release, dispatch Browser checks with benchmarks enabled against the candidate and inspect the results. Skip benchmarks on minor and patch releases unless explicitly requested. Keep functional tests, signature checks and installer verification.
6. After approval and passing checks, merge the release PR from dev into main. Follow [Windows releases](../docs/windows-release.md) on main for draft and publish. Keep signing keys in the main-only production environment. Verify the public manifest, checksum and download. Never publish a dev artifact as stable.
7. Return to dev for new work. The website has its own workflow and stays on main.
